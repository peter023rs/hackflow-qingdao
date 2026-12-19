import { expect, test } from '@playwright/test'
import { approach, bay, vehicles } from '../src/venue/forecourt'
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
  const entry = approach.z + approach.start
  walk(approach.x, entry, lobby.tunnel - approach.x, lobby.street - entry)
  walk(lobby.tunnel, lobby.street, 0, reception - lobby.street)
  for (const n of [0, 1]) {
    const x = approach.x + bay.first + n * bay.width
    walk(x, approach.z + 14, 0, 4.2 - 14)
  }
  walk(approach.x - 16, approach.z + 4.15, 42, 0)
  for (const { x, z } of vehicles) expect(blocked(approach.x + x, approach.z + z)).toBe(true)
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
  await page.locator('#loading').waitFor({ state: 'detached', timeout: 15000 })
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

test('automatic lighting pauses with the intro and the fixed presets persist', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', (error) => errors.push(error.message))
  page.on('console', (entry) => {
    if (entry.type() === 'error') errors.push(entry.text())
  })
  await page.goto('/venue.html')
  await page.locator('#loading').waitFor({ state: 'detached', timeout: 15000 })
  const daylight = page.locator('#daylight')
  await expect(daylight).toHaveAccessibleName(/Auto · 17:/)
  const initialTime = await daylight.innerText()
  await expect(daylight).not.toHaveText(initialTime)
  await page.locator('#play').click()
  await page.keyboard.press('Space')
  await page.locator('#timeline').fill('6.35')
  const shot = () => page.screenshot({ clip: { x: 735, y: 230, width: 505, height: 315 } })
  const pausedTime = await daylight.innerText()
  const auto = await shot()
  await page.keyboard.press('l')
  await expect(daylight).toHaveAccessibleName(/Golden hour/)
  const sun = await shot()
  expect(sun.equals(auto)).toBe(false)
  await daylight.click()
  await expect(daylight).toHaveAccessibleName(/Conference/)
  const closed = await shot()
  expect(closed.equals(sun)).toBe(false)
  expect(closed.equals(auto)).toBe(false)
  await daylight.click()
  await expect(daylight).toHaveAccessibleName(/Afterlight/)
  const dusk = await shot()
  expect(dusk.equals(closed)).toBe(false)
  await daylight.click()
  await expect(daylight).toHaveText(pausedTime)
  expect(auto.equals(await shot())).toBe(true)
  await page.keyboard.press('l')
  await page.reload()
  await page.locator('#loading').waitFor({ state: 'detached', timeout: 15000 })
  await expect(daylight).toHaveAccessibleName(/Golden hour/)
  await daylight.click()
  await page.reload()
  await page.locator('#loading').waitFor({ state: 'detached', timeout: 15000 })
  await expect(daylight).toHaveAccessibleName(/Conference/)
  await daylight.click()
  await expect(daylight).toHaveAccessibleName(/Afterlight/)
  await daylight.click()
  await page.reload()
  await expect(daylight).toHaveAccessibleName(/Auto · 17:/, { timeout: 15000 })
  expect(errors).toEqual([])
})

test('the program projects the supplied slide, searches both 111 entries and preserves the shot', async ({
  page,
}) => {
  await page.goto('/venue.html')
  await page.locator('#play').click()
  await page.keyboard.press('Space')
  const timeline = page.locator('#timeline')
  await timeline.fill('5.16')
  const stage = () => page.screenshot({ clip: { x: 374, y: 255, width: 492, height: 175 } })
  const opening = await stage()
  await page.keyboard.press('b')
  const book = page.getByRole('dialog')
  const query = book.getByRole('searchbox')
  await expect(book.locator('img')).toHaveAttribute('src', /opening/)
  await query.fill('111')
  await expect(book.getByRole('button', { name: '111' })).toHaveCount(2)
  await query.fill('localmind')
  await book.getByRole('button', { name: 'LocalMind' }).click()
  await expect(book.locator('img')).toHaveAttribute('src', /teams48/)
  await expect(book.locator('li')).toHaveCount(27)
  await expect(book.locator('li.found')).toHaveText('LocalMind')
  await page.keyboard.press('Escape')
  await expect(book).toBeHidden()
  await expect(timeline).toHaveValue('5.16')
  expect(opening.equals(await stage())).toBe(false)
  await page.locator('#book').click()
  await page.locator('#next').click()
  await expect(book.locator('li')).toHaveCount(25)
  await page.keyboard.press('ArrowRight')
  await expect(book.locator('img')).toHaveAttribute('src', /opening/)
  await page.locator('#close-program').click()
  expect(opening.equals(await stage())).toBe(true)
})

test('the exterior link starts in the empty forecourt and keeps a route back to the menu', async ({
  page,
}) => {
  const errors: string[] = []
  page.on('pageerror', (error) => errors.push(error.message))
  page.on('console', (e) => {
    if (e.type() === 'error') errors.push(e.text())
  })
  await page.goto('/venue.html?start=outside')
  await page.locator('#loading').waitFor({ state: 'detached', timeout: 20000 })
  await expect(page.locator('#location')).toHaveText('Hall entrance')
  await expect(page.locator('#talk')).toBeHidden()
  await page.keyboard.press('h')
  await expect(page.locator('#location')).toBeHidden()
  await page.keyboard.press('h')
  await page.locator('#location').click()
  await expect(page.locator('#location')).toHaveText('Start outside')
  await page.keyboard.press('Escape')
  await expect(page.locator('#title')).toBeVisible()
  expect(errors).toEqual([])
})
