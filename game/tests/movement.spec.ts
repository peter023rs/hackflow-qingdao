import { test, expect } from '@playwright/test'
import { Vector3 } from 'three'
import { navigation } from '../src/venue/navigation'
import { createStride } from '../src/venue/stride'
import { visitorsInHall } from '../src/venue/visitors'
import { blocked } from '../src/venue/layout'

test('one walker brakes, settles both shoes, turns to talk and leaves', () => {
  const nav = navigation()
  const walker = nav.add([0.4, 0, -4], 1.25)
  walker.go(0.4, 10)
  const stride = createStride()
  const at = new Vector3(0.4, 0, -4)
  stride.reset(at, Math.PI)
  const dt = 1 / 60
  let lifted = false
  for (let i = 0; i < 480; i++) {
    if (i === 105) walker.stop()
    if (i === 320) walker.go(0.4, 10)
    nav.update(dt, 6, 12)
    const before = stride.pose.feet.left.position.clone()
    const planted = stride.pose.feet.left.phase === 'PLANTED'
    const [x, , z] = walker.agent.position
    at.set(x, 0, z)
    const pose = stride.advance(at, dt, i >= 105 && i < 320 ? Math.PI / 2 : undefined)
    if (planted && pose.feet.left.phase === 'PLANTED')
      expect(pose.feet.left.position.distanceTo(before)).toBeLessThan(0.0001)
    if (pose.feet.left.position.y > 0.13) lifted = true
    if (i === 319) {
      expect(pose.feet.left.phase).toBe('PLANTED')
      expect(pose.feet.right.phase).toBe('PLANTED')
      expect(pose.heading).toBeCloseTo(Math.PI / 2, 2)
    }
    expect(blocked(x, z)).toBe(false)
  }
  expect(lifted).toBe(true)
  expect(at.z).toBeGreaterThan(0)
})

test('a pedestrian can pass a conversation and navigate around the desks', () => {
  const nav = navigation()
  const talking = nav.add([0.55, 0, 1.1], 1.2)
  talking.stop()
  const passing = nav.add([-0.35, 0, -4.8], 1.35)
  passing.go(-0.45, 10.5)
  let clearance = Infinity
  for (let frame = 0; frame < 1200; frame++) {
    nav.update(1 / 60, 0.3, 3.1)
    const [x, , z] = passing.agent.position
    clearance = Math.min(clearance, Math.hypot(x - 0.55, z - 1.1))
    if (blocked(x, z)) throw Error('hit desk at ' + x + ',' + z)
  }
  expect(clearance).toBeGreaterThan(0.59)
  expect(passing.agent.position[2]).toBeGreaterThan(9.5)
})

test('12 visitors roam inside the venue without hitting furniture or jumping between positions', () => {
  let seed = 27
  const sim = visitorsInHall(() => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296)
  sim.reset()
  const player = new Vector3(0.26, 0, 3.11)
  const distances = new Map([...sim.people.keys()].map((id) => [id, 0]))
  const before = [...sim.people.values()].map((p) => p.at.clone())
  const first = [...sim.people.values()].find((p) => p.at.distanceTo(player) < 3)!
  let maxStep = 0,
    maxReach = 0,
    maxLeg = 0,
    maxTravel = 0,
    maxHeight = 0
  const foot = new Vector3(),
    axis = new Vector3(0, 1, 0)
  const prev = new Map<string, Vector3>()
  for (let frame = 0; frame < 1500; frame++) {
    sim.update(1 / 30, player, frame > 35 && frame < 310 ? first.id : undefined)
    let i = 0
    for (const person of sim.people.values()) {
      const { at, pose, id } = person
      if (blocked(at.x, at.z)) throw Error('blocked ' + id + ' ' + at.toArray())
      const step = before[i].distanceTo(at)
      maxStep = Math.max(maxStep, step)
      for (const f of Object.values(pose.feet)) {
        maxReach = Math.max(maxReach, f.position.distanceTo(at))
        const hip = foot
          .set((f.side === 'left' ? -0.092 : 0.092) + pose.sway, pose.height, 0)
          .applyAxisAngle(axis, pose.heading)
          .add(at)
        maxLeg = Math.max(maxLeg, hip.distanceTo(f.position))
        const key = id + f.side
        const last = prev.get(key)
        if (last) maxTravel = Math.max(maxTravel, last.distanceTo(f.position))
        prev.set(key, f.position.clone())
        maxHeight = Math.max(maxHeight, f.position.y)
      }
      distances.set(id, distances.get(id)! + step)
      before[i++].copy(at)
    }
  }
  expect(maxLeg).toBeLessThan(0.87)
  expect(maxReach).toBeLessThan(0.65)
  expect(maxTravel).toBeLessThan(0.21)
  expect(maxHeight).toBeLessThan(0.25)
  expect(sim.people.size).toBe(12)
  expect(maxStep).toBeLessThan(0.15)
  expect(Math.min(...distances.values())).toBeGreaterThan(5)
})
