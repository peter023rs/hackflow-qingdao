import * as T from 'three'
import { tree, hedge } from './foliage'
import { box, group, mesh, steel, texture, type Parent } from '../geometry'
import { alloy, graphite, trim, scan } from './materials'
import { galvanized, line, render } from './serviceLane'
import { rod } from './architecture'

const limestone = steel(0xc0ac93, 0.034, 0.77)
const buff = steel(0xcabbaa, 0.04, 0.73)
const slate = steel(0x74625a, 0.06, 0.71)
const parapet = steel(0x8e8886, 0.17, 0.73)

const poles = steel(0xa5a8a6, 0.4, 0.46)
const blue = steel(0x607d97, 0.25, 0.54)
const whitewash = steel(0xc4bfb7, 0, 0.84)
function random(seed: number) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 4294967296
  }
}
// The nearest blocks are across the perimeter wall. Recesses, vertical
// concrete piers, roof caps and balcony slabs stay separate from the glazing.
// Each floor samples enclosed balconies, stair windows and air-conditioner
// bays separately. Irregular source rows are mapped onto 2.94 metre slabs.
const elevation = scan('balconies')
const curtains = [0xc5cfd8, 0xe4dbce, 0xafc4d4].map((color) => {
  const m = new T.MeshStandardMaterial({
    map: elevation,
    color,
    roughness: 0.428,
    metalness: 0.13,
    emissiveMap: elevation,
    emissive: 0x4f5154,
  })
  m.userData.finish = 'residential'
  return m
})
for (const surface of [...curtains, limestone, buff, slate, parapet]) surface.userData.distant = true
const bands = [3, 196, 381, 563, 746, 909, 1059, 1180]
const apertures = [
  [12, 215],
  [294, 494],
  [494, 697],
  [697, 963],
  [1041, 1246],
  [217, 294],
  [962, 1043],
]
function flats(
  p: Parent,
  id: number,
  span: number,
  floors: number,
  x: number,
  z: number,
  seed: number,
  end = false,
) {
  const rng = random(seed)
  const coords: number[] = [],
    uv: number[] = [],
    index: number[] = []
  const widths = end
    ? [0.5, 0.5]
    : id === 0
      ? [0.186, 0.076, 0.22, 0.22, 0.076, 0.222]
      : id === 1
        ? [0.244, 0.21, 0.092, 0.21, 0.244]
        : [0.241, 0.256, 0.255, 0.248]
  let a = -span / 2
  widths.forEach((fraction, column) => {
    const b = a + fraction * span
    const forward = end ? 0.18 : fraction < 0.12 ? 0.127 : 0.213 + ((column + id) % 3) * 0.108
    for (let floor = 0; floor < floors; floor++) {
      const y = 3.8 + 2.94 * floor,
        next = y + 2.94
      const n = fraction < 0.12 ? 5 + (column % 2) : Math.floor(rng() * 5)
      const start = Math.floor(rng() * 7)
      const [u, v] = apertures[n]
      const flip = rng() < 0.46
      const y0 = 1 - (bands[start + 1] - 1.6) / 1254,
        y1 = 1 - (bands[start] + 1.6) / 1254
      const l = (flip ? v : u) / 1254,
        r = (flip ? u : v) / 1254
      const at = coords.length / 3
      coords.push(a, y, forward, b, y, forward, b, next, forward, a, next, forward)
      uv.push(l, y0, r, y0, r, y1, l, y1)
      index.push(at, at + 1, at + 2, at, at + 2, at + 3)
    }
    if (!end) {
      box(
        p,
        fraction < 0.12 ? slate : limestone,
        x + a,
        3.8 + 1.47 * floors,
        z + 0.258,
        id === 2 ? 0.113 : 0.214,
        2.94 * floors,
        0.607,
      )
    }
    a = b
  })
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(coords, 3))
  g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  g.setIndex(index)
  g.computeVertexNormals()
  const wall = mesh(p, g, curtains[id], x, 0, z)
  if (end) wall.rotation.y = Math.PI / 2
}
function highrise(
  parent: Parent,
  x: number,
  z: number,
  yaw: number,
  floors: number,
  id: number,
  width: number,
) {
  const p = group(parent, x, 0, z)
  p.rotation.y = yaw
  const material = id === 1 ? limestone : buff
  const h = floors * 2.94 + 3.8
  const d = 14.7
  box(p, material, 0, h / 2, 0, width, h, d)
  box(p, slate, 0, 2, 0, width + 0.38, 4, d + 0.42)
  box(p, parapet, 0, h + 0.21, 0, width + 0.68, 0.42, d + 0.68)
  box(p, material, width * 0.17, h + 1.6, 0, width * 0.32, 3.2, d * 0.55)
  box(p, parapet, width * 0.17, h + 3.15, 0, width * 0.34, 0.35, d * 0.59)
  for (const sign of [-1, 1]) {
    const side = group(p)
    if (sign < 0) side.rotation.y = Math.PI
    const span = width * 0.5 - 1.2
    const mid = width * 0.25
    for (const s of [-1, 1]) {
      flats(
        side,
        id,
        span,
        floors,
        s * mid,
        d / 2 + 0.024,
        94 + Math.round(x * 31 + z * 48) + sign * 39 + s * 631,
      )
      box(side, material, s * mid, 1.97, d / 2 + 0.315, span, 3.94, 0.42)
      box(side, slate, s * (width * 0.5 - 0.406), h * 0.5, d / 2 + 0.148, 0.613, h, 0.342)
      for (let n = 0; n < floors; n++) {
        box(
          side,
          id === 2 ? buff : material,
          s * mid,
          3.8 + n * 2.94,
          d / 2 + 0.301,
          span,
          id === 2 ? 0.184 : 0.134,
          0.478,
        )
      }
    }
    box(side, slate, 0, h / 2, d / 2 + 0.21, 0.88, h, 0.632)
    flats(side, id, 5.42, floors, width / 2 + 0.027, -2.47, sign * 47 + Math.round(x * z), true)
    for (const n of [-1, 1]) box(side, slate, width / 2 + 0.09, h / 2, -2.47 + n * 2.72, 0.207, h, 0.275)
  }
}
const lightRing = steel(0xf3eee7, 0.05, 0.64)
lightRing.emissive.setRGB(2.34, 1.67, 1.18)
const limit = new T.MeshStandardMaterial({
  map: texture(256, 256, (c) => {
    c.fillStyle = '#a11e20'
    c.fillRect(0, 0, 256, 256)
    c.fillStyle = '#efece6'
    c.beginPath()
    c.arc(128, 128, 106, 0, 6.283)
    c.fill()
    c.fillStyle = '#212125'
    c.font = 'bold 172px sans-serif'
    c.textAlign = 'center'
    c.fillText('5', 128, 187)
  }),
})
function boundary(p: Parent) {
  const rng = random(810)
  box(p, render, 0, 0.61, 29, 112, 1.29, 0.311)
  box(p, whitewash, 0, 1.26, 29, 112, 0.131, 0.425)
  box(p, whitewash, 0, 1.64, 29, 112, 0.094, 0.102)
  for (let x = -54; x <= 54; x += 2.7) {
    box(p, whitewash, x, 1.515, 29, 0.163, 0.624, 0.185)
    box(p, whitewash, x, 1.848, 29, 0.19, 0.06, 0.202)
  }
  for (let x = -46; x < 52; x += 5.43) {
    if (rng() < 0.78) tree(p, x, 28.28, rng() * 65536)
    for (let j = 0; j < 5; j++) hedge(p, x + j * 1.08, 30.82 + rng() * 0.43, rng() * 65536)
    if (rng() < 0.41) hedge(p, x + 1.81, 32.11 + rng(), rng() * 65536, true)
  }
  for (const x of [-40, -22, -6, 9, 27, 45]) {
    rod(p, poles, x, 4.11, 30.21, 0.083, 8.31)
    rod(p, poles, x, 0.59, 30.21, 0.157, 1.22)
    line(p, poles, [x, 8.24, 30.21], [x, 8.83, 29.83], 0.071)
    line(p, poles, [x, 8.83, 29.83], [x, 9.16, 28.24], 0.067)
    box(p, galvanized, x, 9.19, 28.01, 0.324, 0.104, 0.821, true).rotation.x = 0.17
    box(p, lightRing, x, 9.14, 28.01, 0.278, 0.021, 0.691).rotation.x = 0.17
  }
  const sign = group(p, 12, 0, 22.176)
  sign.rotation.y = -Math.PI * 0.64
  rod(sign, alloy, 0, 1.496, 0, 0.039, 2.986)
  rod(sign, graphite, 0, 2.814, 0.031, 0.352, 0.05).rotation.x = Math.PI / 2
  mesh(sign, new T.CircleGeometry(0.344, 40), limit, 0, 2.814, 0.058)
  for (const z of [21.972, 22.18]) box(p, z > 22 ? blue : limestone, 0, -0.036, z, 97, 0.004, 0.051)
}
export function district(parent: Parent) {
  boundary(parent)
  // Variation in offsets and setbacks preserves parallax as the viewer pans.
  highrise(parent, -11, 83, Math.PI - 0.026, 17, 0, 35)
  highrise(parent, 36.1, 88, Math.PI - 0.084, 21, 1, 33)
  highrise(parent, 75, 95, Math.PI, 19, 0, 31)
  highrise(parent, -62, 68, Math.PI, 19, 2, 29)
  highrise(parent, -84, 4, Math.PI * 0.5, 21, 2, 24)
  highrise(parent, 98, -63, -1.62, 15, 1, 29)
  highrise(parent, 118, -33, -1.58, 16, 0, 26)
  highrise(parent, 114, 87, Math.PI, 17, 1, 28)
  highrise(parent, -78, 28, Math.PI * 0.526, 20, 2, 21)
  highrise(parent, -39, 96, Math.PI, 18, 1, 24)
  highrise(parent, 14.1, 121, Math.PI + 0.04, 18, 1, 27)
  box(parent, render, -35, 2.49, 39, 17.61, 5, 8.71)
  for (const s of [-1, 1])
    box(parent, blue, -35, 5.429, 39 + 2.22 * s, 18, 0.184, 4.67).rotation.x = s * 0.225
  box(parent, render, -40, 3.16, 10.06, 6.28, 6.32, 13)
  box(parent, blue, -36.82, 1.825, 10.06, 0.2, 3.71, 11.334)
  for (let i = 0; i < 25; i++) box(parent, parapet, -36.716, 1.826, 4.59 + i * 0.45, 0.04, 3.67, 0.026)
  for (let i = 0; i < 6; i++) box(parent, slate, -36.67, 4.65, 5 + i * 1.907, 0.23, 1.86, 0.13)
  for (let i = 0; i < 80; i++) box(parent, slate, -36.66, 4.46 + i * 0.016, 10.01, 0.062, 0.009, 10.8)
  box(parent, graphite, -36.16, 5.814, 10, 1.78, 0.137, 13.34)
  for (const x of [-49, -37.28, -32.7]) {
    tree(parent, x, 25.41, 32 + x)
  }
  box(parent, render, -31.38, 3.1, -3.22, 12.51, 6.24, 6.42)
  for (let i = -2; i <= 2; i++) box(parent, trim, -31.38 + 2.17 * i, 1.55, 0.018, 1.77, 2.67, 0.075)
  for (const x of [52, 86, 120]) {
    rod(parent, poles, x, 7.6, 26, 0.123, 15.24)
    box(parent, graphite, x, 12.27, 26, 0.112, 0.122, 3.94)
    box(parent, graphite, x, 13.9, 26, 0.11, 0.11, 2.13)
    for (const z of [-1.82, -0.998, 0.998, 1.82]) {
      const y = Math.abs(z) > 1.2 ? 12.4 : 14.09
      for (let k = 0; k < 7; k++) {
        const point = (v: number) => [x + v * 34, y - v * (1 - v) * 4.16, 26 + z]
        line(parent, trim, point(k / 7), point((k + 1) / 7), 0.016)
      }
    }
  }
  // Small elevated utility tank to the east, visible between the roofs.
  for (const sx of [-1, 1])
    for (const sz of [-1, 1]) rod(parent, slate, 50 + sx * 1.09, 4.41, 18.1 + sz * 1.09, 0.184, 8.9)
  rod(parent, slate, 50, 9.94, 18.1, 2.23, 3.03)
  for (let i = 0; i < 3; i++) rod(parent, trim, 50, 8.76 + i * 1.254, 18.1, 2.31, 0.09)
  box(parent, buff, 48, 2.92, 14.33, 9.11, 6.02, 15.41)
}
