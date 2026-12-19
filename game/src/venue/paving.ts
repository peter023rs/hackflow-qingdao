import * as T from 'three'
import { box, group, mesh, plane, steel, texture, type Parent } from '../geometry'
import { asphalt, bay } from './forecourt'
import { floor, graphite, scan, trim } from './materials'
import { render } from './serviceLane'

const joint = steel(0x514e47, 0.08, 0.93)
const rust = steel(0x735044, 0.58, 0.64)
const drain = steel(0x4d4a45, 0.49, 0.58)
const cover = new T.CylinderGeometry(0.367, 0.367, 0.018, 48)
const ring = new T.TorusGeometry(0.3, 0.009, 6, 64)
const endCap = new T.CylinderGeometry(0.035, 0.035, 0.007, 10)
const curb = steel(0xbbb9b5, 0.02, 0.81)
curb.userData.finish = 'stucco'
const lane = steel(0xc0bcb6, 0.01, 0.81)
lane.map = scan('concrete_floor_worn_001', 11.1, 0.689)
lane.color.setRGB(2.18, 2.141, 2.04)
lane.normalMap = scan('asphalt_02_nor', 11.1, 0.689, true)
lane.normalScale.setScalar(0.37)
lane.userData.finish = 'drive'
let seed = 16231
const random = () => {
  seed = (Math.imul(1664525, seed) + 1013904223) >>> 0
  return seed / 4294967296
}
const paint = new T.MeshStandardMaterial({
  color: 0xe3dfd1,
  roughness: 0.89,
  alphaTest: 0.52,
  map: texture(64, 1024, (c) => {
    for (let y = 0; y < 1024; y++) {
      const col = 165 + random() * 63
      c.fillStyle = 'rgb(' + col + ',' + col + ',' + col + ')'
      c.fillRect(1 + random() * 4, y, 55 + random() * 3, 1)
    }
    for (let i = 0; i < 1800; i++) {
      const edge = random() > 0.5 ? random() ** 3 * 10 : random() * 58
      c.clearRect(
        random() > 0.5 ? edge : 60 - edge,
        random() * 1024,
        0.43 + random() ** 3 * 3.7,
        0.51 + random() ** 3 * 5.24,
      )
    }
    for (let i = 0; i < 12; i++) {
      const y = random() * 1024
      for (let j = 0; j < 53; j++) c.clearRect(j, y + random() * 2.46 + 0.21 * j, 1.5, random() * 3)
    }
  }),
})
function markings(p: Parent, from: number, to: number, z: number) {
  for (let i = from; i <= to; i++) {
    const x = bay.first + bay.width * i
    plane(p, paint, x - bay.width / 2, asphalt + 0.004, z, 0.142, bay.length).rotation.x = -Math.PI / 2
    if (i === to) break
    for (const s of [-1, 1])
      plane(
        p,
        paint,
        x,
        asphalt + 0.003,
        z + s * bay.length * 0.5,
        0.118,
        bay.width + 0.04,
      ).rotation.set(-Math.PI / 2, 0, Math.PI / 2)
  }
}
function shoulder(p: Parent, x: number, z: number, w: number, d: number, side: number) {
  floor(p, x, z, w, d, 'short_bricks_floor', 1.52, 0.026)
  const n = Math.ceil(w / 0.86)
  const offset = z + (d / 2 - 0.076) * side
  for (let i = 0; i < n; i++) {
    box(
      p,
      curb,
      x - w / 2 + (w / n) * (i + 0.5),
      -0.019 + random() * 0.004,
      offset,
      w / n - 0.007,
      0.096,
      0.163,
    )
  }
  box(p, joint, x, -0.019, offset + 0.084 * side, w, 0.1, 0.012)
}
function catchment(p: Parent, x: number, z: number) {
  box(p, joint, x, asphalt + 0.003, z, 0.625, 0.021, 0.42)
  box(p, trim, x, asphalt + 0.015, z, 0.571, 0.006, 0.355)
  for (let i = -7; i <= 7; i++) box(p, drain, x + i * 0.038, asphalt + 0.021, z, 0.018, 0.019, 0.379)
  for (const side of [-1, 1]) {
    box(p, rust, x + side * 0.302, asphalt + 0.018, z, 0.019, 0.024, 0.398)
    box(p, drain, x, asphalt + 0.018, z + side * 0.201, 0.619, 0.027, 0.02)
  }
  box(p, drain, x, asphalt + 0.019, z, 0.596, 0.016, 0.022)
}
function manhole(parent: Parent, x: number, z: number) {
  const g = group(parent, x, 0, z)
  mesh(g, cover, joint, 0, 0.001, 0)
  mesh(g, cover, rust, 0, 0.008, 0).scale.setScalar(0.955)
  for (const radius of [0.236, 0.309, 0.342]) {
    const ridge = mesh(g, ring, drain, 0, 0.017, 0)
    ridge.scale.setScalar(radius / 0.3)
    ridge.rotation.x = -Math.PI / 2
  }
  for (const sign of [-1, 1]) {
    const diamond = group(g)
    diamond.rotation.y = sign * 0.726
    for (let i = -9; i <= 9; i++) {
      const pos = i * 0.031
      box(diamond, rust, pos, 0.021, 0, 0.007, 0.007, 2 * Math.sqrt(0.298 ** 2 - pos ** 2))
    }
    mesh(g, endCap, trim, 0.269 * sign, 0.024, 0)
  }
}
const wheelStop = steel(0x303032, 0.04, 0.83)
const reflector = steel(0xdedcd3, 0.12, 0.51)
export function pavement(p: Parent) {
  seed = 32168
  floor(p, 0, 19, 107, 40, 'asphalt_02', 7.2, asphalt)
  plane(p, lane, 1.2, asphalt + 0.001, 4.016, 52.31, 3.219).rotation.x = -Math.PI / 2
  box(p, joint, 1.2, asphalt + 0.0015, 5.586, 52.28, 0.001, 0.037)
  for (const i of [-19, -6.6, 4.639, 13.36, 22.41]) {
    box(p, joint, i, asphalt + 0.002, 4.02, 0.015, 0.002, 3.19).rotation.y = 0.016
  }
  floor(p, 33.35, 4.017, 19.97, 3.4, 'hangar_concrete_floor', 5, asphalt + 0.002)
  // Light, level apron in front of the doors and red clay pavers to both sides.
  floor(p, -0.025, 1.227, 12.233, 2.476, 'concrete_pavement_02', 4, 0)
  box(p, render, -0.022, -0.036, 2.461, 12.224, 0.069, 0.071)
  shoulder(p, 24.98, 1.19, 37.78, 2.46, 1)
  shoulder(p, -15.59, 1.19, 18.906, 2.46, 1)
  shoulder(p, 29.481, 7.382, 30.031, 3.47, -1)
  for (const i of [-19.75, -7.28, 6.602, 18.8, 29.41]) catchment(p, i, 2.698)
  for (const i of [-17.86, 5.171, 11.647, 20.68]) catchment(p, i, 5.242)
  manhole(p, 4.447, 2.014)
  manhole(p, -16.021, 1.723)
  markings(p, -9, 5, 8.24)
  markings(p, -13, 4, 19.063)
  markings(p, 12, 16, 19.063)
  markings(p, -12, 5, 25.018)
  markings(p, 11, 14, 25.018)
  // Bays running across the stair tower, with a slotted strip drain.
  const g = group(p, 14.012, 0, 14.35)
  g.rotation.y = -Math.PI * 0.5
  box(g, trim, 0, asphalt + 0.003, 0.303, 10.55, 0.016, 0.24)
  for (let i = -134; i <= 134; i++) box(g, drain, i * 0.039, asphalt + 0.018, 0.303, 0.018, 0.023, 0.237)
  for (let i = -2; i <= 2; i++) {
    const x = 2.569 * i
    plane(g, paint, x, asphalt + 0.004, 3.047, 0.129, 5.39).rotation.x = -Math.PI / 2
    if (i === 2) break
    plane(g, paint, x + 1.284, asphalt + 0.003, 5.661, 0.132, 2.586).rotation.set(
      -Math.PI / 2,
      0,
      Math.PI / 2,
    )
    for (const offset of [-0.708, 0.708]) {
      const stop = group(g, x + 1.284 + offset, asphalt, 1.06)
      box(stop, wheelStop, 0, 0.062, 0, 0.677, 0.124, 0.18, true)
      for (const side of [-1, 1]) {
        box(stop, reflector, side * 0.158, 0.063, 0.088, 0.097, 0.072, 0.008)
        mesh(stop, endCap, graphite, side * 0.228, 0.124, 0)
      }
    }
  }
}
