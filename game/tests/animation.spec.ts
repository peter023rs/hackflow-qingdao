import { test, expect } from '@playwright/test'
import { readFileSync } from 'node:fs'
import { Vector3, Quaternion, SkinnedMesh, type Object3D } from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { clone } from 'three/addons/utils/SkeletonUtils.js'
import { footPlant } from '../src/venue/footPlant'
import { performanceMixer, type Performance } from '../src/venue/performance'
import { createStride } from '../src/venue/stride'
import { desk } from '../src/venue/layout'

const bytes = readFileSync(new URL('../src/venue/people/attendee.glb', import.meta.url))
const asset = new GLTFLoader().parseAsync(Uint8Array.from(bytes).buffer, '')
const joint = (root: Object3D, name: string) => root.getObjectByName(name)!

test('the shipped GLB is skinned and the walk, stroll and idle loops meet at their seams', async () => {
  const { scene, animations } = await asset
  let verts = 0
  scene.traverse((node) => {
    if (!(node instanceof SkinnedMesh)) return
    const { skinWeight, color } = node.geometry.attributes
    if (node.material.name === 'Shell') {
      // Preserve the Blender fabric colour and seams on export.
      expect(color.getX(2)).toBeGreaterThan(color.getY(2))
      expect(color.getX(2)).toBeLessThan(0.8)
    }
    expect(node.skeleton.bones).toContain(joint(scene, 'Head'))
    for (let i = 0; i < skinWeight.count; i++) {
      const sum = skinWeight.getX(i) + skinWeight.getY(i) + skinWeight.getZ(i) + skinWeight.getW(i)
      if (Math.abs(sum - 1) > 0.001) throw Error('Unweighted vertex in ' + node.name)
    }
    verts += skinWeight.count
  })
  expect(verts).toBeGreaterThan(0)
  for (const name of ['Walk', 'Stroll', 'Idle', 'Listen', 'Seated', 'SeatedListen']) {
    const clip = animations.find((a) => a.name === name)!
    expect(clip.validate(), name).toBe(true)
    for (const track of clip.tracks) {
      if (!track.name.endsWith('.quaternion')) continue
      const q = new Quaternion().fromArray(track.values).normalize()
      const last = new Quaternion().fromArray(track.values, track.values.length - 4).normalize()
      if (q.angleTo(last) > 0.001) throw Error(name + ' does not loop at ' + track.name)
    }
  }
})

test('the real skinned shoes follow the planted targets through a stop, turn and restart', async () => {
  const { scene, animations } = await asset
  const body = clone(scene)
  const plant = footPlant(body)
  const player = performanceMixer(body, animations, false, 12)
  const stride = createStride()
  const dt = 1 / 60
  stride.reset(body.position, 0)
  let error = 0,
    highest = 0,
    lowest = 2
  for (let i = 0; i < 420; i++) {
    if (i < 110) body.position.z -= dt * Math.min(1.2, i * 0.036)
    if (i >= 280) body.position.x -= dt * Math.min(1.2, (i - 280) * 0.036)
    const gait = stride.advance(body.position, dt, i >= 110 ? Math.PI / 2 : 0)
    body.rotation.y = gait.heading
    player.pose(i * dt, { gait, listening: i >= 110 && i < 280 })
    plant(gait)
    body.updateMatrixWorld(true)
    for (const side of ['left', 'right'] as const) {
      const ankle = joint(body, side === 'left' ? 'Foot_L' : 'Foot_R').getWorldPosition(new Vector3())
      error = Math.max(error, ankle.distanceTo(gait.feet[side].position))
      highest = Math.max(highest, ankle.y)
      lowest = Math.min(lowest, ankle.y)
    }
  }
  expect(error).toBeLessThan(0.0001)
  expect(lowest).toBeGreaterThan(0.089)
  expect(highest).toBeGreaterThan(0.14)
})

test('a voice-timed wave is interruptible and does not move the next visitor', async () => {
  const { scene, animations } = await asset
  const body = clone(scene),
    other = clone(scene)
  const player = performanceMixer(body, animations, false, 9)
  const spectator = performanceMixer(other, animations, false, 7)
  spectator.pose(0, {})
  const wrist = (o: Object3D) => joint(o, 'Hand_R').getWorldPosition(new Vector3())
  const before = wrist(other)
  const wave: Performance = { listening: true, cue: { gesture: 'wave', elapsed: 0.6, duration: 2.14 } }
  player.pose(0.6, wave)
  const peak = wrist(body)
  expect(peak.y).toBeGreaterThan(1.33)
  player.pose(0.6, { listening: true })
  expect(wrist(body).distanceTo(peak)).toBeLessThan(0.001)
  for (let i = 1; i <= 45; i++) player.pose(0.6 + i / 60, { listening: true })
  expect(wrist(body).y).toBeLessThan(1.05)
  expect(wrist(other).distanceTo(before)).toBeLessThan(0.0001)
})

test('seated gestures keep the fingers clear of the desk and can be scrubbed backwards', async () => {
  const { scene, animations } = await asset
  const body = clone(scene)
  const player = performanceMixer(body, animations, true, 3)
  function at(elapsed: number, gesture: NonNullable<Performance['cue']>['gesture']) {
    player.pose(elapsed, { cue: { elapsed, gesture }, timeline: true })
    body.updateMatrixWorld(true)
    return joint(body, 'Hand_R').getWorldPosition(new Vector3())
  }
  const point = at(0.84, 'point')
  let min = 1
  for (const gesture of ['wave', 'point', 'nod', 'talk'] as const) {
    for (let i = 0; i <= 120; i++) {
      at(i / 30, gesture)
      for (const hand of ['L', 'R']) {
        for (const finger of ['Middle', 'Ring', 'Index', 'Little']) {
          const tip = joint(body, finger + '2_' + hand).localToWorld(
            new Vector3(0, finger === 'Little' ? 0.029 : 0.039, 0),
          )
          min = Math.min(min, tip.y)
        }
      }
    }
  }
  expect(min).toBeGreaterThan(desk.height)
  expect(at(0.84, 'point').distanceTo(point)).toBeLessThan(0.0001)
})
