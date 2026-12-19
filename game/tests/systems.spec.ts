import { test, expect, type Page } from '@playwright/test'

const pick = (page: Page, key: string) => page.locator('[data-inspect="' + key + '"]')
const game = (page: Page, key: string) => page.locator('[data-action="' + key + '"]')

test('systems explains both services and inspects only the isolated data by default', async ({
  page,
}) => {
  const errors: string[] = []
  const operations: string[] = []
  page.on('pageerror', (error) => errors.push(error.message))
  page.on('request', (req) => {
    if (req.url().includes('/mission/')) operations.push(new URL(req.url()).pathname)
  })
  await page.goto('/')
  await page.getByRole('button', { name: 'Systems' }).click()
  await expect(page.locator('.component')).toHaveCount(6)
  await expect(page.locator('.nodeDetail')).toContainText('Maya Chen')
  await page.keyboard.press('ArrowRight')
  await expect(page.locator('.nodeDetail')).toContainText('Spark')
  await page.keyboard.press('2')
  await expect(page.locator('#systemsTitle')).toHaveText('How citations are verified')
  await pick(page, 'step-3').click()
  await expect(page.locator('.comparison')).toContainText('13%')
  await pick(page, 'table-claims').click()
  // A cold index may load local embeddings and parse both PDFs.
  await expect(page.locator('.records')).toContainText('Contradiction', { timeout: 20000 })
  await pick(page, 'passage-0').click()
  await expect(page.locator('.sourceText mark')).toContainText('13%')
  await pick(page, 'row-1').click()
  await expect(page.locator('.sourceText mark')).toContainText('80 outpatients')
  if (await pick(page, 'vector-1').count()) {
    await pick(page, 'vector-1').click()
    await page.getByRole('slider').press('End')
    await expect(page.locator('.vector output')).toContainText('384 ·')
  }
  await pick(page, 'table-libraries').click()
  await page.locator('.records summary').click()
  await expect(page.locator('.records')).toContainText('CREATE TABLE embeddings')
  await pick(page, 'table-map').click()
  await expect(page.locator('.records .mapping')).toHaveCount(4)
  expect(operations).toEqual(['/mission/inspect'])
  await page.keyboard.press('Escape')
  await expect(game(page, 'start')).toBeVisible()
  await page.keyboard.press('b')
  await expect(page.locator('#systemsTitle')).toContainText('Database')
  await page.keyboard.press('g')
  await expect(page.locator('#systems')).not.toBeVisible()
  expect(errors).toEqual([])
})

test('a narrated tour advances and pauses in Mandarin on a phone', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/')
  await expect(page.locator('[data-action=start]')).toBeVisible()
  await page.keyboard.press('g')
  await pick(page, 'translate').click()
  await pick(page, 'play').click()
  await expect(page.locator('.ariaGuide')).toContainText('病例')
  await expect(page.locator('.nodeDetail h3')).toHaveText('识别身份信息', { timeout: 8500 })
  await pick(page, 'play').click()
  await expect(page.locator('.ariaGuide')).toHaveCount(0)
  await pick(page, 'database').click()
  await page.getByRole('button', { name: 'PDF 文件 2' }).click()
  await expect(page.locator('.records')).toContainText('Lin-2025.pdf')
  expect(
    await page.locator('#systems').evaluate((d) => d.scrollWidth - d.clientWidth),
  ).toBeLessThanOrEqual(1)
  await page.keyboard.press('Escape')
  await expect(game(page, 'start')).toHaveText('开始任务')
})

test('the inspector preserves player progress, displays current masks and clears the log on reset', async ({
  page,
}) => {
  await page.goto('/')
  await expect(page.locator('[data-action=start]')).toBeVisible()
  await page.keyboard.press('p')
  await game(page, 'mode').click()
  await page.keyboard.press('1')
  await game(page, 'scan').click()
  for (const label of ['Maya Chen', 'RV-481', 'Cedar Clinic', '8 March']) {
    await page.getByRole('button', { name: new RegExp('^' + label) }).click()
  }
  await game(page, 'prepare').click()
  const first = await page.locator('.sheet').last().locator('mark').first().innerText()
  await page.keyboard.press('b')
  await pick(page, 'table-map').click()
  await expect(page.locator('.records')).toContainText(first)
  await page.keyboard.press('4')
  await expect(page.locator('.logLine')).toHaveCount(2)
  await expect(page.locator('.logLine').first()).toContainText('Replay')
  await expect(page.locator('.logLine').last()).toContainText('ms')
  await page.keyboard.press('Escape')
  await expect(game(page, 'simulate')).toBeVisible()
  await page.keyboard.press('p')
  await page.keyboard.press('r')
  await page.keyboard.press('g')
  await page.keyboard.press('4')
  await expect(page.locator('.logEmpty')).toBeVisible()
})
