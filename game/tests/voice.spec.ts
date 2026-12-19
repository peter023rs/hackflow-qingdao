import { expect, test } from '@playwright/test'
import lines from '../src/dialogue.json' with { type: 'json' }
import announcements from '../src/announcements.json' with { type: 'json' }

test('every English and Mandarin narration cue decodes from the game server', async ({ page }) => {
  await page.goto('/')
  const failures = await page.evaluate(
    async (names) => {
      const decoder = new OfflineAudioContext(1, 1, 44100)
      const broken = []
      for (const name of names) {
        try {
          const response = await fetch('/elevenlabs/' + name)
          if (!response.ok) throw new Error('Missing file')
          const audio = await decoder.decodeAudioData(await response.arrayBuffer())
          if (audio.duration < 1 || !audio.getChannelData(0).some((v) => Math.abs(v) > 0.05))
            broken.push(name)
        } catch {
          broken.push(name)
        }
      }
      return broken
    },
    ['en', 'zh'].flatMap((lang) => [
      ...Object.keys(lines).flatMap((cue) => [
        lang + '-' + cue + '.mp3',
        'alternate/' + lang + '-' + cue + '.mp3',
      ]),
      ...Object.keys(announcements).map((cue) => 'vault/' + lang + '-' + cue + '.mp3'),
    ]),
  )
  expect(failures).toEqual([])
})

test('language, voice preference and recovery work during actual narration', async ({ page }) => {
  const played: string[] = []
  await page.exposeFunction('recordVoice', (path: string) => played.push(path))
  await page.addInitScript(() => {
    const play = HTMLMediaElement.prototype.play
    HTMLMediaElement.prototype.play = function () {
      this.addEventListener(
        'playing',
        () => {
          const probe = window as Window & { recordVoice?: (path: string) => void }
          probe.recordVoice?.(new URL(this.currentSrc).pathname)
        },
        { once: true },
      )
      return play.call(this)
    }
  })
  const settings = page.locator('[data-action="settings"]')
  const narrator = page.locator('#narrator')
  await page.goto('/')
  await page.locator('[data-action="start"]').click()
  await expect.poll(() => played.at(-1)).toBe('/elevenlabs/en-welcome.mp3')
  await page.locator('[data-action="lang"]').click()
  await expect.poll(() => played.at(-1)).toBe('/elevenlabs/zh-welcome.mp3')
  await expect(page.locator('#caption')).toContainText(lines.welcome.zh)
  await settings.click()
  await expect(narrator).toHaveValue('elevenlabs')
  await narrator.selectOption('alternate')
  await expect.poll(() => played.at(-1)).toBe('/elevenlabs/alternate/zh-welcome.mp3')
  await page.locator('#settings [data-action="lang"]').click()
  await expect.poll(() => played.at(-1)).toBe('/elevenlabs/alternate/en-welcome.mp3')
  await expect(narrator.locator('option:checked')).toContainText('Sloane')
  await page.locator('#settings [data-action="lang"]').click()
  await expect.poll(() => played.at(-1)).toBe('/elevenlabs/alternate/zh-welcome.mp3')
  await narrator.selectOption('kokoro')
  await expect.poll(() => played.at(-1)).toBe('/aria/zh-welcome.mp3')
  await page.reload()
  await settings.click()
  await expect(narrator).toHaveValue('kokoro')
  await page.route('**/elevenlabs/zh-welcome.mp3', (route) => route.fulfill({ status: 404, body: '' }))
  played.length = 0
  await narrator.selectOption('elevenlabs')
  await expect(narrator.locator('option:checked')).toContainText('Serena')
  await expect.poll(() => played.at(-1)).toBe('/aria/zh-welcome.mp3')
})

test('the vault waits for the guide, follows language changes and has a separate off switch', async ({
  page,
}) => {
  const cues: string[] = []
  page.on('request', (req) => {
    const path = new URL(req.url()).pathname
    if (path.startsWith('/elevenlabs/vault/')) cues.push(path)
  })
  await page.goto('/')
  const action = (id: string) => page.locator('[data-action="' + id + '"]')
  await expect(action('start')).toBeVisible()
  await page.keyboard.press('p')
  await action('mode').click()
  await page.keyboard.press('1')
  await action('scan').click()
  await expect(action('prepare')).toBeVisible()
  const caption = page.locator('#caption')
  await expect(caption).toContainText(lines.privacy.en)
  await expect(caption).toContainText(announcements.scan.en, { timeout: 8500 })
  await expect(caption.locator('b')).toHaveText('VAULT')
  await action('lang').click()
  await expect(caption).toContainText(announcements.scan.zh)
  await expect.poll(() => cues).toContain('/elevenlabs/vault/zh-scan.mp3')
  await action('settings').click()
  await action('intercom').click()
  await expect(caption).toBeEmpty()
  await page.reload()
  await action('settings').click()
  await expect(action('intercom')).toHaveText('关闭')
  await expect(page.locator('#settings [data-action="sound"]')).toHaveText('开启')
})
