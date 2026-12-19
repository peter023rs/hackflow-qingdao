import { expect, test, type Page } from '@playwright/test'
import lines from '../src/venue/lines.json' with { type: 'json' }
import team from '../src/venue/team.json' with { type: 'json' }

async function open(page: Page) {
  const problems: string[] = []
  page.on('pageerror', (error) => problems.push(error.message))
  page.on('console', (entry) => {
    if (entry.type() === 'error') problems.push(entry.text())
  })
  page.on('request', (request) => {
    const url = new URL(request.url())
    if (url.origin !== 'http://127.0.0.1:8767' || request.method() !== 'GET')
      problems.push(request.url())
  })
  await page.goto('/venue.html')
  await page.locator('#loading').waitFor({ state: 'detached', timeout: 15000 })
  return problems
}

async function expectDemo(page: Page) {
  await expect(page).toHaveURL(/\/\?from=venue$/, { timeout: 15000 })
  await expect(page.locator('.services [data-page=writing]')).toBeVisible({ timeout: 10000 })
  await expect(page.locator('.services [data-page=literature]')).toBeVisible()
  await expect(page.locator('canvas')).toHaveCount(0)
  await expect(page.locator('[data-action=start]')).toHaveCount(0)
}

test('the five voices share one timeline, even when recordings are absent', async ({ page }) => {
  const problems = await open(page)
  await page.getByRole('button', { name: 'Play intro' }).click()
  await page.keyboard.press('Space')
  const slider = page.getByRole('slider')
  await expect(page.locator('#pause')).toHaveAccessibleName(/Resume/)
  expect(Object.keys(team).sort()).toEqual(Object.keys(lines).sort())
  for (const cue of Object.values(lines)) {
    await slider.fill(String(cue.at + 0.25))
    await expect(page.locator('#speech')).toHaveText(cue.en)
  }
  await page.getByRole('button', { name: '中文' }).click()
  await expect(page.locator('#speech')).toHaveText(lines.far.zh)
  await page.keyboard.press('m')
  await expect(page.locator('#sound')).toHaveAccessibleName(/打开声音/)
  await page.keyboard.press('h')
  await expect(page.locator('header')).toBeHidden()
  await expect(slider).toBeHidden()
  await page.keyboard.press('h')
  await slider.fill('18.6')
  await expect(page.locator('#speech')).toBeEmpty()
  await page.keyboard.press('Space')
  await expectDemo(page)
  await page.locator('.services [data-page=writing]').click()
  await expect(page.locator('[data-action=scan]')).toContainText('使用 Spark 扫描')
  expect(await page.evaluate(() => localStorage.getItem('vault-sound'))).toBe('off')
  expect(problems).toEqual([])
})

test('walk to the LocalMind table, sit down and open the laptop', async ({ page }) => {
  const problems = await open(page)
  await page.getByRole('button', { name: 'Walk in' }).click()
  await expect(page.locator('#sit')).toBeHidden()
  await page.keyboard.press('e')
  await expect(page.locator('#manual')).toBeVisible()
  await page.keyboard.down('w')
  try {
    await expect(page.locator('#sit')).toBeVisible({ timeout: 15000 })
  } finally {
    await page.keyboard.up('w')
  }
  await page.keyboard.press('e')
  await expect(page.locator('#speech')).toHaveText(lines.near.en)
  await expect(page.locator('#speech')).toHaveText(lines.window.en, { timeout: 7500 })
  await expect(page.locator('#speech')).toHaveText(lines.far.en, { timeout: 7500 })
  await expectDemo(page)
  expect(problems).toEqual([])
})

test('changing floor bounce relights a paused frame and restores it', async ({ page }) => {
  const problems = await open(page)
  await page.locator('#play').click()
  await page.keyboard.press('Space')
  await page.locator('#timeline').fill('7.5')
  const light = page.locator('#light')
  const region = { x: 140, y: 240, width: 1000, height: 310 }
  const shot = () => page.screenshot({ clip: region })
  const before = await shot()
  await page.keyboard.press('g')
  await expect(light).toHaveAttribute('aria-pressed', 'false')
  const off = await shot()
  expect(before.equals(off)).toBe(false)
  await light.click()
  await expect(light).toHaveAttribute('aria-pressed', 'true')
  expect(before.equals(await shot())).toBe(true)
  expect(problems).toEqual([])
})

test.describe('phone rehearsal', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true })
  test('a presenter on touch can start, pause and finish without a keyboard', async ({ page }) => {
    const problems = await open(page)
    await page.locator('#walk').tap()
    await expect(page.locator('#stick')).toBeVisible()
    await page.locator('#assist').tap()
    await page.locator('#venue').tap()
    await expect(page.locator('#pause')).toHaveAccessibleName(/Resume/)
    await page.locator('#skip').tap()
    await expectDemo(page)
    await page.locator('.services [data-page=literature]').tap()
    await expect(page.locator('[data-action=audit]')).toBeVisible()
    expect(await page.evaluate(() => document.body.scrollWidth)).toBe(390)
    expect(problems).toEqual([])
  })
})

test('the final LocalMind turn opens the research workspace after the last caption', async ({
  page,
}) => {
  test.setTimeout(95000)
  const topics: string[] = []
  await page.route('**/mission/venue', (route) => {
    const event = route.request().postDataJSON().event
    topics.push(event)
    return route.fulfill({ json: { local: true, gesture: 'nod', line: event, next_speaker: 'near' } })
  })
  await page.goto('/venue.html')
  await page.locator('#live').click()
  await page.locator('#assist').click()
  await expect(page.locator('#dialogue')).toContainText('pitch', { timeout: 75000 })
  await expect(page.locator('#conversation')).toBeVisible()
  await expectDemo(page)
  expect(topics).toEqual(['arrival', 'draft', 'challenge', 'check', 'revise', 'limits', 'pitch'])
})

test('ending a visitor conversation launches the demo without transferring chat text', async ({
  page,
}) => {
  await page.route('**/mission/venue', (route) => route.fulfill({ json: { local: false } }))
  await page.goto('/venue.html')
  await page.locator('#live').click()
  await page.keyboard.press('t')
  await page.locator('#question').fill('This stays in the venue')
  await page.getByRole('button', { name: 'End chat & start demo' }).click()
  await expectDemo(page)
  expect(await page.locator('body').innerText()).not.toContain('This stays in the venue')
})
