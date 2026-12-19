import { expect, test } from '@playwright/test'
import { blocked, hall, lobby, seat, turnZ } from '../src/venue/layout'

test('street, check-in and the stage are connected, with room to pass the team', () => {
  const walk = (x: number, z: number, dx: number, dz: number) => {
    const samples = Math.ceil(Math.hypot(dx, dz) * 10)
    for (let i = 0; i <= samples; i++) {
      const px = x + (dx * i) / samples,
        pz = z + (dz * i) / samples
      if (blocked(px, pz)) throw new Error('Blocked at ' + px + ', ' + pz)
    }
  }
  const reception = (lobby.near + lobby.far) / 2
  walk(lobby.tunnel, lobby.street + 6.88, 0, reception - lobby.street - 6.88)
  walk(lobby.tunnel, reception, -lobby.tunnel, 0)
  walk(0, reception, 0, -12 - reception)
  walk(0, turnZ, seat.x, 0)
  expect(blocked(seat.x, seat.z)).toBe(true)
  expect(blocked(3, hall.entry)).toBe(true)
  expect(blocked(0, hall.back)).toBe(true)
})

test('the outdoor start and three render settings work without a page reload', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', (error) => errors.push(error.message))
  await page.goto('/venue.html')
  await expect(page.locator('#loading')).toHaveCount(0)
  await page.getByRole('button', { name: 'Walk in' }).click()
  await page.getByRole('button', { name: 'Start outside' }).click()
  const location = page.getByRole('button', { name: 'Hall entrance' })
  await expect(location).toBeVisible()
  const quality = page.locator('#quality')
  for (const level of ['Native', 'Low', 'High']) {
    await quality.click()
    await expect(quality).toHaveAccessibleName(new RegExp(level))
    await expect(location).toBeVisible()
  }
  await location.click()
  await expect(page.locator('#location')).toHaveText('Start outside')
  await page.keyboard.press('Escape')
  await expect(page.locator('#title')).toBeVisible()
  expect(errors).toEqual([])
})

test('golden hour and the original closed wall can be compared on a paused shot', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', (error) => errors.push(error.message))
  page.on('console', (entry) => {
    if (entry.type() === 'error') errors.push(entry.text())
  })
  await page.goto('/venue.html')
  await expect(page.locator('#loading')).toHaveCount(0)
  const daylight = page.getByRole('button', { name: /Golden hour/ })
  await expect(daylight).toHaveAttribute('aria-pressed', 'true')
  await page.locator('#play').click()
  await page.keyboard.press('Space')
  await page.locator('#timeline').fill('6.35')
  const shot = () => page.screenshot({ clip: { x: 735, y: 230, width: 505, height: 315 } })
  const sun = await shot()
  await page.keyboard.press('l')
  await expect(daylight).toHaveAttribute('aria-pressed', 'false')
  expect(sun.equals(await shot())).toBe(false)
  await daylight.click()
  await expect(daylight).toHaveAttribute('aria-pressed', 'true')
  expect(sun.equals(await shot())).toBe(true)
  await page.keyboard.press('l')
  await page.reload()
  await expect(page.locator('#loading')).toHaveCount(0)
  await expect(daylight).toHaveAttribute('aria-pressed', 'false')
  await daylight.click()
  await expect(daylight).toHaveAttribute('aria-pressed', 'true')
  expect(errors).toEqual([])
})
