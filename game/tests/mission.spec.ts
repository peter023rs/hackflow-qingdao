import { test, expect, type Page } from '@playwright/test'

const button = (page: Page, action: string) => page.locator('[data-action="' + action + '"]')
const select = (page: Page, id: string) =>
  page.getByRole('button', { name: new RegExp('^' + id) }).click()
async function enter(page: Page) {
  await button(page, 'interact').click()
  await expect(button(page, 'interact')).toContainText('Access')
  await page.keyboard.press('e')
}
async function choose(page: Page) {
  await select(page, 'Maya Chen')
  await select(page, 'RV-481')
  await select(page, 'Cedar Clinic')
  await select(page, '8 March')
  await button(page, 'prepare').click()
  await expect(button(page, 'simulate')).toBeVisible()
}

test('a player earns both clearances using the recorded, offline mission', async ({ page }) => {
  const failures: string[] = []
  page.on('pageerror', (e) => failures.push(e.message))
  page.on('request', (req) => {
    const url = new URL(req.url())
    if (url.pathname.startsWith('/mission/cloud') || url.hostname !== '127.0.0.1')
      failures.push(req.url())
  })
  await page.goto('/')
  await button(page, 'start').click()
  await expect(button(page, 'interact')).toBeVisible()
  await page.keyboard.press('p')
  await button(page, 'mode').click()
  await page.keyboard.press('p')
  await enter(page)
  await button(page, 'scan').click()
  await expect(page.locator('.tag')).toContainText('Recorded')
  await button(page, 'prepare').click()
  await expect(page.getByRole('alert')).toContainText('identifier')
  await choose(page)
  await expect(button(page, 'cloud-preview')).toHaveCount(0)
  const masked = page.locator('.sheet').last()
  await expect(masked).toContainText('RV_PERSON')
  await expect(masked).not.toContainText('Maya Chen')
  await button(page, 'simulate').click()
  await button(page, 'restore').click()
  await expect(page.locator('main h2')).toContainText('restored')
  await expect(page.locator('.sheet').last()).toContainText('She reported less fatigue')
  await button(page, 'leave').click()
  await enter(page)
  await button(page, 'audit').click()
  await button(page, 'correct').click()
  await expect(page.getByRole('alert')).toContainText('conflicts')
  await button(page, 'keep').click()
  await expect(page.locator('blockquote')).toContainText('13%')
  await button(page, 'keep').click()
  await expect(page.getByRole('alert')).toContainText('conflicts')
  await button(page, 'correct').click()
  await expect(page.locator('main h2')).toContainText('Evidence verified')
  await button(page, 'leave').click()
  await enter(page)
  await expect(page.locator('main h2')).toHaveText('Publication cleared')
  await button(page, 'copy').click()
  const copy = page.getByRole('dialog')
  await expect(copy).toContainText('Maya Chen')
  await expect(copy).toContainText('13% (Lin, 2025).')
  await expect(copy).not.toContainText('30%')
  await page.keyboard.press('Escape')
  await button(page, 'restart').click()
  await expect(button(page, 'start')).toBeVisible()
  expect(failures).toEqual([])
})

test('presenter can switch languages and recover an unavailable service', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/')
  await button(page, 'lang').click()
  await expect(button(page, 'start')).toContainText('开始任务')
  await page.keyboard.press('p')
  await page.keyboard.press('2')
  await page.route('**/mission/audit', (route) => {
    if (route.request().postDataJSON().replay) return route.continue()
    return route.fulfill({ status: 503, body: '{}' })
  })
  await button(page, 'audit').click()
  await expect(page.getByRole('alert')).toContainText('未收到结果')
  await button(page, 'replay').click()
  await expect(page.locator('blockquote')).toContainText('80')
  await expect(page.locator('.tag')).toContainText('录制')
  await button(page, 'leave').click()
  await expect(button(page, 'interact')).toContainText('隐私保护')
  await page.keyboard.press('p')
  await page.keyboard.press('r')
  await expect(button(page, 'start')).toBeVisible()
  expect(await page.evaluate(() => document.body.scrollWidth)).toBe(390)
})

test('reviewing a prompt does not send it, explicit approval sends only the preview', async ({
  page,
}) => {
  let sent = 0
  await page.route('**/mission/scan', (route) =>
    route.fulfill({ json: { matches: [{ kind: 'PERSON', text: 'Maya Chen' }] } }),
  )
  await page.route('**/mission/cloud-preview', (route) => {
    const data = route.request().postDataJSON()
    return route.fulfill({
      json: { ...data, provider: 'Mock editor', model: 'test', ticket: 'one', prompt: data.masked },
    })
  })
  await page.route('**/mission/cloud-cancel', (route) => route.fulfill({ json: { cancelled: true } }))
  await page.route('**/mission/cloud-send', (route) => {
    const data = route.request().postDataJSON()
    expect(data.approved).toBe(true)
    expect(data.masked).not.toContain('Maya Chen')
    sent++
    return route.fulfill({ json: { edit: data.masked } })
  })
  await page.goto('/')
  await page.keyboard.press('p')
  await page.keyboard.press('1')
  await button(page, 'scan').click()
  await choose(page)
  await button(page, 'cloud-preview').click()
  await expect(button(page, 'cloud-send')).toBeDisabled()
  await button(page, 'cancel').click()
  expect(sent).toBe(0)
  await button(page, 'cloud-preview').click()
  await page.getByRole('checkbox').check()
  await button(page, 'cloud-send').click()
  await button(page, 'restore').click()
  await expect(page.locator('main h2')).toContainText('restored')
  expect(sent).toBe(1)
})
