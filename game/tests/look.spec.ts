import { expect, test, type Page } from '@playwright/test'

// Sample the rendered room without the HUD. Ignore small lighting changes between frames.
const view = (page: Page) =>
  page.locator('canvas#scene').evaluate(
    (scene: HTMLCanvasElement) =>
      new Promise<number[]>((resolve) => {
        requestAnimationFrame(() => {
          const ctx = document.createElement('canvas').getContext('2d')!
          ctx.drawImage(scene, 0, 0, 32, 20)
          resolve(Array.from(ctx.getImageData(0, 0, 32, 20).data))
        })
      }),
  )

async function difference(page: Page, before: number[]) {
  const after = await view(page)
  return after.reduce((sum, value, i) => sum + Math.abs(value - before[i]), 0) / after.length
}

test('moving the mouse turns the camera without pressing a button', async ({ page }) => {
  await page.goto('/')
  await page.locator('[data-action="start"]').click()
  await expect(page.locator('body')).toHaveAttribute('data-view', 'walk')
  await page.mouse.move(640, 400)
  const before = await view(page)
  await page.mouse.move(910, 400, { steps: 5 })
  await expect.poll(() => difference(page, before), { timeout: 2500 }).toBeGreaterThan(10)
  const turned = await view(page)
  await page.mouse.move(910, 540, { steps: 4 })
  await expect.poll(() => difference(page, turned), { timeout: 2500 }).toBeGreaterThan(10)
  expect(await page.evaluate(() => !!document.pointerLockElement)).toBe(false)
})

test('moving through settings leaves the camera still', async ({ page }) => {
  await page.goto('/')
  await page.locator('[data-action="start"]').click()
  await expect(page.locator('body')).toHaveAttribute('data-view', 'walk')
  await expect(page.locator('.help')).toContainText('Move mouse to look')
  const before = await view(page)
  await page.keyboard.press('Escape')
  await expect(page.locator('#settings')).toBeVisible()
  await page.mouse.move(910, 530, { steps: 5 })
  await page.keyboard.press('Escape')
  await expect(page.locator('#settings')).toBeHidden()
  await expect.poll(() => difference(page, before)).toBeLessThan(5)
})

test.describe('touch controls', () => {
  test.use({ hasTouch: true, isMobile: true, viewport: { width: 390, height: 844 } })
  test('swiping the scene still turns the camera', async ({ page }) => {
    await page.goto('/')
    await page.locator('[data-action="start"]').tap()
    await expect(page.locator('.help')).toContainText('Swipe to look')
    const before = await view(page)
    const touch = await page.context().newCDPSession(page)
    await touch.send('Input.dispatchTouchEvent', {
      type: 'touchStart',
      touchPoints: [{ x: 60, y: 370 }],
    })
    await touch.send('Input.dispatchTouchEvent', {
      type: 'touchMove',
      touchPoints: [{ x: 300, y: 370 }],
    })
    await touch.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
    await expect.poll(() => difference(page, before)).toBeGreaterThan(10)
  })
})
