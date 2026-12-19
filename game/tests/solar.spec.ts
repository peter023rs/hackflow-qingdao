import { expect, test } from '@playwright/test'
import { secondsPerHour, solarTime } from '../src/venue/solar'

test('the sun sets in the west, fades through twilight and rises in the east', () => {
  const at = (hour: number) => solarTime(((hour + 7) % 24) * secondsPerHour)
  expect(at(17).direction.x).toBeGreaterThan(0)
  expect(at(17).direction.y).toBeGreaterThan(at(17.5).direction.y)
  expect(at(17).beam).toBeGreaterThan(at(17.5).beam)
  expect(at(18).beam).toBeCloseTo(0)
  expect(at(18).night).toBe(0)
  expect(at(18.5).night).toBeGreaterThan(0)
  expect(at(18.5).night).toBeLessThan(1)
  expect(at(0).night).toBe(1)
  expect(at(0).minute).toBe(0)
  expect(at(6.5).direction.x).toBeLessThan(0)
  expect(at(6.5).beam).toBeGreaterThan(0)
  expect(at(12).day).toBe(1)
  expect(at(12).direction.y).toBeGreaterThan(at(7).direction.y)
  expect(solarTime(24 * secondsPerHour)).toEqual(solarTime(0))
})
