import { expect, test } from '@playwright/test'
import stories from '../src/sketch/stories.json' with { type: 'json' }

test('the diagrams show all six steps in both languages without audio', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('request', (r) => {
    if (
      r.resourceType() === 'media' ||
      r.method() !== 'GET' ||
      !r.url().startsWith('http://127.0.0.1:8767/')
    )
      errors.push(r.url())
  })
  await page.goto('/guide.html')
  for (const lang of ['en', 'zh'] as const) {
    if (lang === 'zh') await page.locator('[data-do=language]').click()
    for (const topic of ['privacy', 'citations', 'science'] as const) {
      await page.locator('[data-topic=' + topic + ']').click()
      const story = stories[topic][lang]
      await expect(page.locator('#sketch-title')).toHaveText(story.title)
      await expect(page.locator('.sheetArt .detail')).toHaveText(story.details)
      await expect(page.locator('.sheetArt .arrow')).toHaveCount(5)
      await expect(
        page.locator('#sketch audio, #sketch input, #sketch .player, #sketch [data-do=play]'),
      ).toHaveCount(0)
    }
  }
  expect(errors).toEqual([])
})

test('switching diagrams keeps the laptop review open', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/?from=venue')
  await page.locator('.services [data-page=literature]').click()
  await page.getByRole('button', { name: 'How it works' }).click()
  await expect(page.locator('#sketch-title')).toContainText('30%')
  await page.locator('[data-do=language]').click()
  await expect(page.locator('.sheetArt .detail')).toHaveText(stories.citations.zh.details)
  await page.locator('[data-topic=science]').click()
  await expect(page.locator('#sketch-title')).toHaveText(stories.science.zh.title)
  expect(await page.locator('#sketch').evaluate((d) => d.scrollWidth - d.clientWidth)).toBe(0)
  await page.keyboard.press('Escape')
  await expect(page.locator('#sketch')).toHaveCount(0)
  await expect(page.locator('[data-action=audit]')).toBeVisible()
})

test('closing the diagram returns to Systems', async ({ page }) => {
  await page.goto('/')
  await page.locator('[data-action=systems]').click()
  await page.getByRole('button', { name: 'Sketch guide' }).click()
  await expect(page.locator('#sketch .drawing')).toHaveCount(6)
  await page.keyboard.press('Escape')
  await expect(page.locator('#systems')).toBeVisible()
  await expect(page.locator('#sketch')).toHaveCount(0)
  await page.keyboard.press('Escape')
  await expect(page.locator('[data-action=start]')).toBeVisible()
})
