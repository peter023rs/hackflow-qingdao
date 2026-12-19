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
  await expect(page.locator('[data-action=start]')).toBeVisible()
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

test('quitting the game returns to the aisle and cancelling keeps the current selection', async ({
  page,
}) => {
  await page.goto('/?station=privacy')
  await page.route('**/mission/scan', (route) => route.fulfill({ json: { matches: [] } }))
  await button(page, 'scan').click()
  await select(page, 'Maya Chen')
  const selected = page.getByRole('button', { name: /^Maya Chen/ })
  await expect(selected).toHaveAttribute('aria-pressed', 'true')
  await page.getByRole('button', { name: 'Quit game' }).click()
  const dialog = page.getByRole('dialog')
  await expect(dialog.getByRole('button', { name: 'Keep playing' })).toBeFocused()
  await page.keyboard.press('Escape')
  await expect(dialog).toBeHidden()
  await expect(selected).toHaveAttribute('aria-pressed', 'true')
  await button(page, 'settings').click()
  await dialog.getByRole('button', { name: 'Quit game' }).click()
  await dialog.getByRole('button', { name: 'Return to venue' }).click()
  await expect(page.locator('#assist')).toContainText('Join LocalMind', { timeout: 15000 })
  await expect(page.locator('body')).toHaveAttribute('data-mode', 'live')
  await expect(page.locator('#conversation')).toBeHidden()
  await page.locator('#demo').click()
  await page.locator('.services [data-page=writing]').click()
  await expect(button(page, 'scan')).toBeVisible()
  await expect(selected).toHaveCount(0)
})

test('a mobile presenter can quit in Mandarin', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/?station=privacy')
  await button(page, 'lang').click()
  await page.getByRole('button', { name: '退出游戏' }).click()
  await page.getByRole('button', { name: '继续游戏' }).click()
  await expect(button(page, 'scan')).toBeVisible()
  await page.keyboard.press('p')
  const dialog = page.getByRole('dialog')
  await dialog.getByRole('button', { name: '退出游戏' }).click()
  await dialog.getByRole('button', { name: '返回会场' }).click()
  await expect(page.locator('#assist')).toContainText('加入 LocalMind', { timeout: 15000 })
})

test('quitting revokes an unused preview without sending the edit', async ({ page }) => {
  let sent = false
  await page.route('**/mission/scan', (route) => route.fulfill({ json: { matches: [] } }))
  await page.route('**/mission/cloud-preview', (route) =>
    route.fulfill({
      json: {
        ticket: 'quit-preview',
        provider: 'Demo',
        model: 'Mock',
        prompt: route.request().postDataJSON().masked,
      },
    }),
  )
  await page.route('**/mission/cloud-cancel', (route) => route.fulfill({ json: { cancelled: true } }))
  await page.route('**/mission/cloud-send', (route) => {
    sent = true
    return route.abort()
  })
  await page.goto('/?station=privacy')
  await button(page, 'scan').click()
  await choose(page)
  await button(page, 'cloud-preview').click()
  await expect(button(page, 'cloud-send')).toBeDisabled()
  await button(page, 'quit').click()
  const cancelled = page.waitForRequest('**/mission/cloud-cancel')
  await button(page, 'return-venue').click()
  expect((await cancelled).postDataJSON()).toMatchObject({ ticket: 'quit-preview' })
  await expect(page.locator('#assist')).toContainText('LocalMind', { timeout: 15000 })
  expect(sent).toBe(false)
})

test('the laptop supports either service first, with a single revised draft', async ({ page }) => {
  const requests: string[] = []
  await page.route('**/mission/*', (route) => {
    const path = new URL(route.request().url()).pathname
    requests.push(path)
    if (['/mission/scan', '/mission/audit'].includes(path) && !route.request().postDataJSON().replay)
      return route.fulfill({ status: 503, body: '{}' })
    return route.continue()
  })
  await page.goto('/?from=venue')
  await page.getByRole('textbox').fill('fatigue')
  await page.keyboard.press('Enter')
  await expect(page.locator('main mark').first()).toHaveText(/fatigue/i)
  await expect(page.locator('main a').first()).toHaveAttribute('href', /Lin-2025.pdf#page=1/)
  await page.getByRole('button', { name: 'Citation analysis' }).click()
  await button(page, 'audit').click()
  await button(page, 'replay').click()
  await button(page, 'keep').click()
  await expect(page.locator('blockquote')).toContainText('13%')
  await button(page, 'correct').click()
  await button(page, 'writing').click()
  await button(page, 'scan').click()
  await button(page, 'replay').click()
  await choose(page)
  await button(page, 'simulate').click()
  await button(page, 'restore').click()
  await button(page, 'draft').click()
  await expect(page.locator('main')).toContainText('13% (Lin, 2025)')
  await expect(page.locator('main')).toContainText('She reported less fatigue')
  await expect(page.locator('main')).not.toContainText('30%')
  expect(requests.filter((path) => path.includes('cloud'))).toEqual([])
  await button(page, 'venue').click()
  await expect(page.locator('#assist')).toContainText('Join LocalMind', { timeout: 15000 })
})

test('switching services cancels a laptop approval and preserves the masked copy', async ({ page }) => {
  await page.route('**/mission/scan', (route) => route.fulfill({ json: { matches: [] } }))
  await page.route('**/mission/cloud-preview', (route) =>
    route.fulfill({
      json: {
        ticket: 'laptop',
        prompt: route.request().postDataJSON().masked,
        provider: 'Mock',
        model: 'Test',
      },
    }),
  )
  await page.route('**/mission/cloud-cancel', (route) => route.fulfill({ json: { cancelled: true } }))
  await page.goto('/?from=venue')
  await page.locator('.services [data-page=writing]').click()
  await button(page, 'scan').click()
  await choose(page)
  await button(page, 'cloud-preview').click()
  await expect(button(page, 'cloud-send')).toBeDisabled()
  const cancelled = page.waitForRequest('**/mission/cloud-cancel')
  await page.getByRole('button', { name: 'Citation analysis' }).click()
  expect((await cancelled).postDataJSON().ticket).toBe('laptop')
  await page.getByRole('button', { name: 'Paper processing' }).click()
  await expect(button(page, 'simulate')).toBeVisible()
  await expect(button(page, 'cloud-send')).toHaveCount(0)
})
