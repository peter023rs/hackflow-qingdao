import * as T from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { box, group, mesh, plane, steel, texture, type Parent, V } from '../geometry'
import { alloy, trim, scan, black } from './materials'
import { vip, tables, hall } from './layout'

const finish = new T.MeshStandardMaterial({
  map: scan('wood_floor', 6, 1),
  normalMap: scan('wood_floor_nor', 6, 1, true),
  normalScale: new T.Vector2(0.32, 0.32),
  color: 0xc99375,
  roughness: 0.285,
})
export const walnut = new T.MeshStandardMaterial({
  map: scan('wood_table_001'),
  normalMap: scan('wood_table_001_nor', 1, 1, true),
  normalScale: new T.Vector2(0.27, 0.27),
  roughness: 0.29,
  color: 0xe3b999,
})
const upholstery = new T.MeshStandardMaterial({
  map: scan('leather_white'),
  normalMap: scan('leather_white_nor', 1, 1, true),
  normalScale: new T.Vector2(0.58, 0.58),
  roughness: 0.57,
  color: 0xffe4c6,
})
const stitch = steel(0xceae89, 0.04, 0.7)
const weave = texture(512, 256, (c) => {
  c.fillStyle = '#efebe3'
  c.fillRect(0, 0, 512, 256)
  for (let y = 2; y < 256; y += 6)
    for (let x = 0; x < 512; x += 6) {
      c.fillStyle = Math.sin(x * 0.092) * Math.sin(y * 0.15) > 0.16 ? '#aeaa9a' : '#cac7be'
      c.fillRect(x, y, 4, 3)
    }
})
const cotton = new T.MeshStandardMaterial({
  map: weave,
  bumpMap: weave,
  bumpScale: 0.0014,
  side: T.DoubleSide,
  roughness: 0.97,
})
const backrest = new RoundedBoxGeometry(1.054, 0.662, 0.226, 2, 0.064)
const cushion = new RoundedBoxGeometry(0.816, 0.163, 0.679, 3, 0.071)
const pillow = new RoundedBoxGeometry(0.765, 0.42, 0.187, 3, 0.08)
const arm = new RoundedBoxGeometry(0.179, 0.54, 0.864, 2, 0.045)
const cap = new RoundedBoxGeometry(0.192, 0.045, 0.854, 1, 0.021)
const lace = new T.PlaneGeometry(0.49, 0.59, 32, 22)
// Bend a perforated antimacassar around the upholstered headrest.
for (let i = 0; i < lace.attributes.position.count; i++) {
  const pos = lace.attributes.position
  const x = pos.getX(i),
    y = pos.getY(i)
  const edge = 0.006 * Math.sin(x * 110) + 0.002 * Math.cos(x * 280)
  pos.setXYZ(
    i,
    x,
    0.993 - Math.max(0, Math.abs(y) - 0.121) * 0.965 + 0.004 * Math.cos(x * 46) + edge * 0.35,
    0.417 +
      T.MathUtils.clamp(y, -0.145, 0.145) +
      edge +
      Math.sign(y) * 0.017 * Math.sin(Math.min(1, Math.abs(y) * 6) * 1.57),
  )
}
lace.computeVertexNormals()
const cord = new T.TubeGeometry(
  new T.CatmullRomCurve3(
    [
      new V(-0.357, 0, 0.317),
      new V(-0.39, 0, 0.293),
      new V(-0.39, 0, -0.28),
      new V(-0.365, 0, -0.316),
      new V(0.365, 0, -0.316),
      new V(0.39, 0, -0.28),
      new V(0.39, 0, 0.293),
      new V(0.357, 0, 0.317),
    ],
    true,
    'catmullrom',
    0.06,
  ),
  56,
  0.005,
  5,
  true,
)
const badge = texture(300, 120, (c) => {
  c.fillStyle = '#25272a'
  c.fillRect(0, 0, 300, 120)
  c.fillStyle = '#d3c9a8'
  c.font = 'bold 40px Arial'
  c.fillText('A U D I O', 19, 57)
  c.fillRect(20, 72, 260, 4)
  c.font = '18px monospace'
  c.fillText('Q D   /   F O H    0 2', 19, 103)
})
const flightLabel = new T.MeshStandardMaterial({ map: badge, roughness: 0.58 })
const copper = steel(0xaa6623, 0.63, 0.31)
const indicator = new T.MeshBasicMaterial({ color: 0x9cffa5 })
const coil = new T.TorusGeometry(0.149, 0.006, 6, 36)
const feeder = new T.TubeGeometry(
  new T.CatmullRomCurve3([
    new V(0.01, 0.746, 0.012),
    new V(-0.036, 0.727, 0.005),
    new V(-0.059, 0.572, -0.005),
    new V(-0.025, 0.314, -0.031),
    new V(0.02, 0.056, -0.093),
    new V(-0.019, 0.011, -0.2),
    new V(-0.14, 0.009, -0.22),
    new V(-0.247, 0.009, -0.177),
    new V(-0.24, 0.009, 0.012),
    new V(0.129, 0.01, 0.17),
    new V(0.418, 0.009, 0.041),
    new V(0.5, 0.009, 0.008),
  ]),
  64,
  0.005,
  6,
)
export function powerRuns(p: Parent) {
  for (const t of tables) {
    const leg = group(p, t.x - (t.side * t.width) / 2, 0, t.z)
    leg.rotation.y = t.side < 0 ? Math.PI : 0
    mesh(leg, feeder, black)
    box(leg, trim, t.width / 2, 0.012, 0, t.width - 0.98, 0.019, 0.042)
    box(leg, black, 0.62, 0.027, 0, 0.234, 0.048, 0.086, true)
    box(leg, indicator, 0.56, 0.052, 0, 0.014, 0.002, 0.004)
    for (let j = 0; j < 3; j++) box(leg, trim, 0.72 + j * 0.3, 0.023, 0, 0.054, 0.003, 0.119)
  }
}
export function frontRows(p: Parent) {
  const { back } = hall
  plane(p, finish, 0, 0.464, back + 1.575, 18.62, 3.145).rotation.x = -Math.PI / 2
  for (const row of vip)
    for (let i = -2; i <= 2; i++) {
      const g = group(p, row.x + 1.7 * i, 0, row.z)
      g.rotation.y = 0.019 * Math.cos(i * 4.1 + row.x + row.z)
      box(g, walnut, 0, 0.116, 0, 1.069, 0.142, 0.847, true)
      box(g, upholstery, 0, 0.25, 0, 1.06, 0.196, 0.845, true)
      mesh(g, backrest, upholstery, 0, 0.657, 0.378).rotation.x = 0.106
      mesh(g, pillow, upholstery, 0, 0.737, 0.217).rotation.x = 0.146
      mesh(g, cushion, upholstery, 0, 0.413, -0.095)
      mesh(g, cord, stitch, 0, 0.457, -0.095)
      mesh(g, lace, cotton, (i % 3) * 0.009, 0, 0)
      for (const s of [-1, 1]) {
        mesh(g, arm, upholstery, s * 0.481, 0.416, 0.006)
        mesh(g, cap, walnut, s * 0.481, 0.691, 0)
        box(g, cotton, s * 0.481, 0.719, -0.151, 0.198, 0.013, 0.425, true)
        box(g, cotton, s * 0.481, 0.683, -0.362, 0.193, 0.076, 0.009)
        for (const z of [-0.345, 0.345]) box(g, walnut, s * 0.474, 0.058, z, 0.088, 0.116, 0.087, true)
      }
      if (i === 2) continue
      box(g, walnut, 0.85, 0.5, 0, 0.54, 0.046, 0.84, true)
      box(g, walnut, 0.85, 0.131, 0, 0.49, 0.029, 0.79)
      for (const x of [0.63, 1.07])
        for (const z of [-0.36, 0.36]) box(g, walnut, x, 0.245, z, 0.052, 0.49, 0.052)
    }
  for (const side of [-1, 1]) {
    const cases = group(p, side * 10.09, 0, back + 1.43)
    cases.rotation.y = -side * 0.18
    for (const x of [-0.442, 0.442])
      for (const z of [-0.283, 0.283]) box(cases, black, x, 0.054, z, 0.085, 0.106, 0.078, true)
    for (let i = 0; i < 2; i++) {
      const c = group(cases, 0, 0.367 + i * 0.556, 0)
      box(c, trim, 0, 0, 0, 1.075, 0.54, 0.73)
      for (const s of [-1, 1]) {
        box(c, alloy, 0, s * 0.264, 0, 1.091, 0.026, 0.754)
        for (const z of [-0.362, 0.362]) box(c, alloy, s * 0.53, 0, z, 0.029, 0.529, 0.028)
        box(c, alloy, s * 0.351, 0.067, 0.371, 0.088, 0.143, 0.012)
        box(c, trim, s * 0.351, 0.071, 0.383, 0.058, 0.103, 0.021)
        box(c, copper, s * 0.351, 0.068, 0.399, 0.038, 0.058, 0.021)
      }
      box(c, alloy, 0, 0.1, 0, 1.087, 0.018, 0.746)
      plane(c, flightLabel, 0, -0.067, 0.367, 0.23, 0.092)
    }
    for (let n = 0; n < 8; n++)
      mesh(cases, coil, black, -0.155, 1.21 + 0.012 * n, 0).rotation.x = Math.PI / 2
  }
}
