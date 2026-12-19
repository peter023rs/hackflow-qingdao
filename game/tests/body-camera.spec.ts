import { expect, test } from '@playwright/test'
import { Vector3 } from 'three'
import { bodyCamera } from '../src/venue/bodyCamera'
import { approach } from '../src/venue/forecourt'
import { blocked, lobby, startZ } from '../src/venue/layout'

test('walking accelerates, settles, and travels the same distance at 15 and 120 fps', () => {
  const distances = [15, 120].map((hz) => {
    const mount = bodyCamera(false)
    const position = new Vector3(0, 0, startZ)
    const { eye } = mount.advance(position, 0, 0, 0)
    const height = eye.y
    mount.advance(position, 0, -1, 1 / hz)
    expect(mount.distance * hz).toBeLessThan(1)
    for (let i = 1; i < hz * 2; i++) mount.advance(position, 0, -1, 1 / hz)
    const released = mount.distance
    for (let i = 0; i < hz; i++) mount.advance(position, 0, 0, 1 / hz)
    expect(mount.distance - released).toBeGreaterThan(0)
    expect(mount.distance - released).toBeLessThan(0.15)
    expect(eye.y).toBeCloseTo(height, 6)
    expect(eye.x).toBeCloseTo(0, 6)
    return mount.distance
  })
  expect(distances[0]).toBeCloseTo(distances[1], 5)
})

test('the opening heading walks through the doors, with no footfalls against the far wall', () => {
  const mount = bodyCamera(false)
  const position = new Vector3(approach.x, 0, approach.z + approach.start)
  mount.reset(-Math.atan2(lobby.tunnel - approach.x, approach.start))
  for (let i = 0; i < 136; i++) {
    const { roll, eye } = mount.advance(position, 0, -1, 0.15)
    expect(blocked(position.x, position.z)).toBe(false)
    expect(Math.abs(roll)).toBeLessThan(0.02)
    expect(eye.y).toBeGreaterThan(1.5)
    expect(eye.y).toBeLessThan(1.7)
  }
  expect(position.z).toBeLessThan(lobby.far)
  // The opening yaw is angled, so face the wall square on before testing contact.
  mount.reset()
  for (let i = 0; i < 20; i++) mount.advance(position, 0, -1, 0.15)
  const stopped = mount.distance
  for (let i = 0; i < 10; i++) mount.advance(position, 0, -1, 0.15)
  expect(mount.distance).toBeCloseTo(stopped, 5)
})

test('reduced motion removes sway, roll and inertia without disabling aiming', () => {
  const mount = bodyCamera(true)
  const position = new Vector3(0, 0, startZ)
  const height = mount.advance(position, 0, 0, 0).eye.y
  mount.look(50, 20)
  for (let i = 0; i < 60; i++) {
    const { eye, roll } = mount.advance(position, 0, -1, 1 / 60)
    expect(roll).toBe(0)
    expect(eye.y).toBe(height)
    expect(eye.x).toBe(position.x)
  }
  expect(mount.yaw).toBeCloseTo(-0.2)
  const released = position.clone()
  mount.advance(position, 0, 0, 0.15)
  expect(position.equals(released)).toBe(true)
  mount.reset()
  expect(mount.distance).toBe(0)
  expect(mount.yaw).toBe(0)
})

test('looking down keeps the eyes clear of the floor and leaves the shoes planted', () => {
  const mount = bodyCamera(false)
  const position = new Vector3(approach.x, 0, approach.z + approach.start)
  const view = mount.advance(position, 0, 0, 0)
  const ground = view.stance.clone()
  const standing = view.eye.y
  mount.look(0, 600)
  for (let i = 0; i < 30; i++) mount.advance(position, 0, 0, 1 / 60)
  expect(view.direction.y).toBeLessThan(-0.999)
  expect(view.stance.equals(ground)).toBe(true)
  expect(view.eye.y).toBeLessThan(standing)
  expect(standing - view.eye.y).toBeLessThan(0.06)
  expect(Math.hypot(view.eye.x - position.x, view.eye.z - position.z)).toBeLessThan(0.16)
  mount.reset()
  const inside = mount.advance(new Vector3(0, 0, startZ), 0, 0, 0)
  expect(inside.eye.y - standing).toBeCloseTo(-approach.asphalt, 4)
})
