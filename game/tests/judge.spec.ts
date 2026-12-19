import { expect, test } from '@playwright/test'

test('meet Lan, see sources, try the local challenge and return to the same hall', async ({ page }) => {
  await page.route('**/mission/judge', (route) => {
    const { language, history } = route.request().postDataJSON()
    expect(language).toBe('en')
    expect(history).toEqual([{ speaker: 'player', line: 'What is AStudio?' }])
    return route.fulfill({
      json: {
        local: true,
        line: 'A desktop workspace.',
        sources: [{ title: 'AStudio', url: 'https://agent.xfyun.cn/overview/' }],
      },
    })
  })
  await page.route('**/mission/judge-example', (route) =>
    route.fulfill({
      json: {
        answer: {
          quote: 'Green roofs retained 62% of rainfall during small storms.',
          sources: [{ file: 'Vega-2024.pdf', page: 2 }],
        },
      },
    }),
  )
  await page.goto('/venue.html')
  await page.locator('#walk').click()
  await page.keyboard.press('j')
  await page.getByText('What is AStudio?').click()
  await expect(page.locator('#judge-log a')).toHaveAttribute('href', 'https://agent.xfyun.cn/overview/')
  await page.locator('#judge-try').click()
  await expect(page.getByRole('link', { name: /public paper audit/ })).toHaveAttribute(
    'href',
    'http://127.0.0.1:8769/',
  )
  await page.locator('#judge-run').click()
  await expect(page.locator('#judge-evidence')).toContainText('62%')
  await expect(page.locator('#judge-evidence')).toContainText('Page 2')
  await expect(page.locator('#judge-task')).toContainText('researchvault-citations')
  await page.locator('#judge-chat').click()
  await expect(page.locator('#judge-log')).toContainText('A desktop workspace.')
  await page.keyboard.press('Escape')
  await expect(page.locator('#manual')).toBeVisible()
  await page.locator('#judge-access').click()
  await expect(page.locator('#judge-log')).not.toContainText('A desktop workspace.')
})

test('direct Chinese entry works on a phone without a live model', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.route('**/mission/judge', (route) =>
    route.fulfill({ json: { local: false, line: '模拟资料', sources: [] } }),
  )
  await page.goto('/venue.html?judge=1&lang=zh')
  await page.getByText('AStudio 是什么？').click()
  await expect(page.locator('#judge-log')).toContainText('离线')
  await page.locator('#judge-try').click()
  await expect(page.locator('#judge-task')).toContainText('桌面端')
  expect(await page.locator('#judge').evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true)
  await page.locator('#judge-close').click()
  await expect(page.locator('#judge-title-action')).toBeVisible()
})
