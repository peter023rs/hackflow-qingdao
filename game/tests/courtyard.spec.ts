import { test, expect } from '@playwright/test'
import { blocked } from '../src/venue/layout'
import { approach, vehicles, parked, yardElevation } from '../src/venue/forecourt'

test('the filmed gap remains walkable around both bumpers and across the curb', () => {
  const { x, z } = approach
  for (let i = 0; i <= 100; i++) expect(blocked(x - 4.43, z + 11.64 - i * 0.086)).toBe(false)
  expect(parked(x + vehicles[0].x, z + vehicles[0].z, 0.2)).toBe(true)
  expect(yardElevation(x, z + 4)).toBe(approach.asphalt)
  expect(yardElevation(x, z + 1)).toBe(0)
  expect(yardElevation(x + 7, z + 1)).toBeCloseTo(0.026)
  expect(yardElevation(x, z - 8)).toBe(0)
})

test.describe('4K first-person walk', () => {
  test.use({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 2 })
  test('retains physical pixels and a reversible clean view on a Retina screen', async ({ page }) => {
    const errors: string[] = []
    page.on('pageerror', (e) => errors.push(e.message))
    page.on('console', (m) => {
      if (m.type() === 'error') errors.push(m.text())
    })
    await page.goto('/venue.html?start=outside&light=afterlight&hud=off')
    await page.locator('#loading').waitFor({ state: 'detached', timeout: 35000 })
    const c = page.locator('#venue')
    await expect(page.locator('header')).toBeHidden()
    await expect(c).toHaveAttribute('width', '3840')
    await expect(c).toHaveAttribute('height', '2160')
    expect(
      await c.evaluate((o: HTMLCanvasElement) => {
        const gl = o.getContext('webgl2')!
        return [gl.drawingBufferWidth, gl.drawingBufferHeight, gl.getError()]
      }),
    ).toEqual([3840, 2160, 0])
    await page.keyboard.press('h')
    await expect(page.locator('#daylight')).toHaveAccessibleName(/Afterlight/)
    await expect(page.locator('#quality')).toHaveAccessibleName(/High.*3840 × 2160/)
    await page.locator('#location').click()
    await expect(page.locator('#location')).toHaveText('Start outside')
    await page.keyboard.press('ArrowLeft')
    await page.keyboard.press('h')
    await expect(page.locator('header')).toBeHidden()
    expect(errors).toEqual([])
  })
})
