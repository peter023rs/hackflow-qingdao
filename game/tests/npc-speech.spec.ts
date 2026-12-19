import { expect, test, type Page } from '@playwright/test'
import { existsSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const endpoint = '**/mission/venue'
const fixture = fileURLToPath(new URL('../public/elevenlabs/en-welcome.mp3', import.meta.url))
declare global {
  interface Window {
    heard: string[]
    currentVoice?: HTMLMediaElement
  }
}

// Observe active media without stubbing the browser's decoder or play promise.
test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    const state = window
    state.heard = []
    const original = HTMLMediaElement.prototype.play
    HTMLMediaElement.prototype.play = function () {
      if (state.currentVoice !== this) {
        state.currentVoice = this
        this.addEventListener('playing', () => {
          state.heard.push(new URL(this.currentSrc).pathname)
        })
      }
      return original.call(this)
    }
  })
})

const heard = (page: Page) => page.evaluate(() => window.heard)
const playing = (page: Page) =>
  page.evaluate(() => {
    const audio = window.currentVoice
    return !!audio && !audio.muted && !audio.paused && audio.currentTime > 0
  })

test('a visitor speaks a server-approved reply and mute prevents further speech requests', async ({
  page,
}) => {
  const requested: string[] = []
  await page.route('**/mission/venue-speech/*', (route) => {
    requested.push(new URL(route.request().url()).pathname)
    return route.fulfill({ path: fixture, contentType: 'audio/mpeg' })
  })
  await page.route(endpoint, (route) => {
    const data = route.request().postDataJSON()
    const question = data.event === 'question'
    if (question) expect(data).not.toHaveProperty('recorded')
    return route.fulfill({
      json: {
        local: true,
        gesture: 'talk',
        line: question ? 'I am a visitor.' : 'Welcome!',
        speech: question ? 'answer' : 'hello',
      },
    })
  })
  await page.goto('/venue.html')
  await page.locator('#live').click()
  await page.locator('#talk').click()
  await expect.poll(() => playing(page)).toBe(true)
  await expect.poll(() => heard(page)).toContain('/mission/venue-speech/hello')
  await page.locator('#sound').click()
  await expect.poll(() => playing(page)).toBe(false)
  await page.locator('#question').fill('Who are you?')
  await page.locator('#send').click()
  await expect(page.locator('#dialogue')).toContainText('I am a visitor.')
  expect(requested).not.toContain('/mission/venue-speech/answer')
  await page.locator('#sound').click()
  await page.locator('#question').fill('And who are you again?')
  await page.locator('#send').click()
  await expect.poll(() => heard(page)).toContain('/mission/venue-speech/answer')
  await page.locator('#goodbye').click()
  await expect.poll(() => playing(page)).toBe(false)
})

test('a late team audio response cannot interrupt the next speaker', async ({ page }) => {
  let release!: () => void
  const blocked = new Promise<void>((resolve) => {
    release = resolve
  })
  await page.route(endpoint, (route) => {
    const question = route.request().postDataJSON().event === 'question'
    return route.fulfill({
      json: {
        local: true,
        gesture: 'nod',
        next_speaker: 'near',
        line: question ? 'Here is my answer.' : 'Welcome!',
        speech: question ? 'next' : 'delayed',
      },
    })
  })
  await page.route('**/mission/venue-speech/*', async (route) => {
    if (route.request().url().endsWith('/delayed')) await blocked
    await route.fulfill({ path: fixture, contentType: 'audio/mpeg' })
  })
  await page.goto('/venue.html')
  await page.locator('#live').click()
  const pending = page.waitForRequest('**/mission/venue-speech/delayed')
  await page.locator('#assist').click()
  await pending
  await page.locator('#question').fill('What happened?')
  await page.locator('#send').click()
  await expect.poll(() => heard(page)).toContain('/mission/venue-speech/next')
  release()
  await expect.poll(() => playing(page)).toBe(true)
  await page.locator('#assist').click()
  await expect.poll(() => playing(page)).toBe(false)
  expect(await heard(page)).not.toContain('/mission/venue-speech/delayed')
})

for (const language of ['en', 'zh'] as const) {
  test(language + ' visitor and team audio follows the available local recordings', async ({ page }) => {
    const turns: { visitor?: string; language: string; recorded?: boolean }[] = []
    const liveRequests: string[] = []
    page.on('request', (request) => {
      const path = new URL(request.url()).pathname
      if (path.startsWith('/mission/venue-speech/')) liveRequests.push(path)
    })
    await page.route(endpoint, (route) => {
      const turn = route.request().postDataJSON()
      turns.push(turn)
      return route.fulfill({ json: { local: false, recorded: turn.recorded } })
    })
    await page.goto('/venue.html')
    if (language === 'zh') await page.locator('#language').click()
    await page.locator('#live').click()
    await page.locator('#talk').click()
    async function checkTake(index: number, cue: string) {
      const file = language + '-' + cue
      const bundled = ['voices', 'cast'].some((dir) =>
        existsSync(new URL('../src/venue/' + dir + '/' + file + '.mp3', import.meta.url)),
      )
      await expect(page.locator('#connection')).toHaveAttribute(
        'data-source',
        bundled ? 'recorded' : 'fallback',
      )
      if (bundled) {
        expect(turns[index].recorded).toBe(true)
        await expect.poll(() => heard(page)).toContainEqual(expect.stringContaining(file))
        await expect.poll(() => playing(page)).toBe(true)
      } else {
        expect(turns[index]).not.toHaveProperty('recorded')
        expect(await playing(page)).toBe(false)
        await expect(page.locator('#dialogue span')).not.toBeEmpty()
      }
    }
    await expect.poll(() => turns.length).toBe(1)
    expect(turns[0]).toMatchObject({ language, visitor: expect.any(String) })
    await checkTake(0, 'hello-' + turns[0].visitor)
    await page.locator('#goodbye').click()
    await expect.poll(() => playing(page)).toBe(false)
    await page.locator('#assist').click()
    await expect.poll(() => turns.length).toBe(2)
    expect(turns[1]).toMatchObject({ language, speaker: 'aisle' })
    await checkTake(1, 'team-0')
    await expect(page.locator('#dialogue')).toContainText(
      language === 'zh' ? '给你留了个座儿' : 'We saved you a seat',
    )
    expect(liveRequests).toEqual([])
  })
}

test('all 48 ElevenLabs cues decode and the intro takes fit their slots', async ({ page }) => {
  const [{ default: visitors }, { default: lines }, { default: team }] = await Promise.all([
    import('../src/venue/visitors.json', { with: { type: 'json' } }),
    import('../src/venue/lines.json', { with: { type: 'json' } }),
    import('../src/venue/teams.json', { with: { type: 'json' } }),
  ])
  const cues = [
    ...Object.keys(lines),
    ...Object.keys(visitors).map((id) => 'hello-' + id),
    ...team.lines.map((_, i) => 'team-' + i),
  ]
  const durations = await page.evaluate(
    async (files) => {
      const context = new AudioContext()
      try {
        return await Promise.all(
          files.map(async ([name, data]) => {
            const audio = await context.decodeAudioData(
              Uint8Array.from(atob(data), (c) => c.charCodeAt(0)).buffer,
            )
            return { name, duration: audio.duration }
          }),
        )
      } finally {
        await context.close()
      }
    },
    ['en', 'zh'].flatMap((lang) =>
      cues.map((cue) => [
        cue,
        readFileSync(
          new URL('../src/venue/cast/' + lang + '-' + cue + '.mp3', import.meta.url),
          'base64',
        ),
      ]),
    ),
  )
  expect(durations.length).toBe(48)
  for (const { name, duration } of durations) {
    expect(duration, name).toBeGreaterThan(0.35)
    if (Object.hasOwn(lines, name)) expect(duration, name).toBeLessThanOrEqual(2.8)
  }
})

for (const lang of ['en', 'zh']) {
  test(
    'intro plays the five ' + lang + ' recordings in order and survives a pause',
    async ({ page }) => {
      await page.goto('/venue.html')
      await expect(page.locator('#loading')).toHaveCount(0)
      if (lang === 'zh') await page.locator('#language').click()
      await page.locator('#play').click()
      await expect.poll(() => playing(page)).toBe(true)
      await page.keyboard.press('Space')
      await expect.poll(() => playing(page)).toBe(false)
      await page.keyboard.press('Space')
      await expect
        .poll(() => heard(page), { timeout: 21000 })
        .toContainEqual(expect.stringContaining(lang + '-far-'))
      const files = (await heard(page)).map((url) => url.split('/').pop()!.split('-')[1])
      expect([...new Set(files)]).toEqual(['player', 'aisle', 'near', 'window', 'far'])
    },
  )
}
