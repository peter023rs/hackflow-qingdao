import { expect, test } from '@playwright/test'
import example from '../../rv_visual/replay.json' with { type: 'json' }

test('a laptop rehearsal shows recorded measurements without enabling a live confirmation', async ({
  page,
}) => {
  await page.goto('/?from=venue')
  await page.locator('.services [data-page=science]').click()
  await expect(page.getByRole('link', { name: 'Open CSV / XLSX workspace' })).toHaveAttribute(
    'href',
    'http://127.0.0.1:8768/',
  )
  await expect(page.locator('.science tbody tr')).toHaveCount(3)
  await expect(page.getByRole('img', { name: /Measured vs/ })).toBeVisible()
  await page.getByRole('button', { name: 'View recorded example' }).click()
  await expect(page.locator('.science .tag')).toHaveText('Recorded example')
  await expect(page.locator('.science dl')).toContainText('2.00 HV')
  await expect(page.locator('.science dl')).toContainText('0.93')
  await expect(page.locator('[data-action=science-confirm]')).toHaveCount(0)
  await page.getByRole('button', { name: 'Citation analysis' }).click()
  await expect(page.locator('[data-action=audit]')).toBeVisible()
  await page.getByRole('button', { name: 'Scientific analysis' }).click()
  await expect(page.locator('.science .tag')).toHaveText('Recorded example')
  await page.setViewportSize({ width: 390, height: 844 })
  await page.locator('[data-action=lang]').click()
  await expect(page.locator('.science .tag')).toHaveText('录制示例')
  await page.locator('[data-action=guide]').click()
  await expect(page.locator('[data-topic=science]')).toHaveAttribute('aria-pressed', 'true')
  await page.keyboard.press('Escape')
  expect(await page.locator('#workspace').evaluate((e) => e.scrollWidth - e.clientWidth)).toBe(0)
})

test('a failed Spark check can be retried and the correction requires a separate click', async ({
  page,
}) => {
  let runs = 0,
    confirmed = 0
  const run_id = 'a'.repeat(32)
  await page.route('**/mission/scientific-*', (route) => {
    const req = route.request()
    const op = req.url().split('-').at(-1)
    const base = { version: '1', run_id, mode: '18088', completed: false }
    if (op === 'run') {
      expect(req.postDataJSON()).toEqual({ case_id: 'hardness-v1', replay: false })
      if (++runs === 1) return route.fulfill({ status: 503, json: { error: 'busy' } })
      return route.fulfill({ json: { ...base, status: 'running' } })
    }
    if (op === 'status') {
      expect(req.postDataJSON()).toEqual({ run_id })
      return route.fulfill({ json: { ...base, status: 'awaiting_confirmation', result: example } })
    }
    expect(req.postDataJSON()).toEqual({ run_id, decision: 'accept_correction' })
    confirmed++
    return route.fulfill({ json: { ...base, status: 'completed', completed: true, result: example } })
  })
  await page.goto('/?from=venue')
  await page.locator('#nav [data-page=science]').click()
  const run = page.getByRole('button', { name: 'Analyze with Spark' })
  await run.click()
  await expect(page.getByRole('alert')).toBeVisible()
  await run.click()
  await expect(page.locator('.science .decision h3')).toHaveText('Claim mismatch')
  expect(confirmed).toBe(0)
  await page.getByRole('button', { name: 'Accept 2.00 HV' }).click()
  await expect(page.locator('.science .decision h3')).toHaveText('Correction accepted')
  expect(confirmed).toBe(1)
})
