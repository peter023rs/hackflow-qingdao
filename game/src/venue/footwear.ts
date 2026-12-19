import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { texture } from '../geometry'
import { scan } from './materials'

const V = T.Vector3
const leather = new T.MeshStandardMaterial({
  color: 0x313337,
  roughness: 0.57,
  side: T.DoubleSide,
  normalMap: scan('leather_white_nor', 2, 3, true),
})
const knit = new T.MeshStandardMaterial({
  color: 0x5b5d60,
  map: texture(512, 256, (c) => {
    c.fillStyle = '#c8c5c1'
    c.fillRect(0, 0, 512, 256)
    for (let row = 0; row < 64; row++)
      for (let col = 0; col < 88; col++) {
        const x = 6 * col + 3 * (row % 2),
          y = 4 * row
        c.fillStyle = '#7c7a78'
        c.fillRect(x, y, 3, 2)
        c.fillStyle = '#dad8d1'
        c.fillRect(x, y + 2, 4, 1)
      }
  }),
  roughness: 0.89,
  side: T.DoubleSide,
  normalMap: scan('chair_weave', 2.4, 3.3, true),
})
const midsole = new T.MeshStandardMaterial({ color: 0xbdb8a8, roughness: 0.78, side: T.DoubleSide })
const rubber = new T.MeshStandardMaterial({ color: 0x171717, roughness: 0.8, side: T.DoubleSide })
const thread = new T.MeshStandardMaterial({ color: 0x726e63, roughness: 0.72, side: T.DoubleSide })
const lace = new T.MeshStandardMaterial({ color: 0xccc4b3, roughness: 0.93, side: T.DoubleSide })
const accent = new T.MeshStandardMaterial({ color: 0xbb6028, roughness: 0.58, side: T.DoubleSide })

// Cross-sections from the toe to the heel of a right shoe, in millimetres.
// Each section sets half-width, upper height, and distance behind the ankle.
const last = new T.CatmullRomCurve3(
  [
    [0, 46, -199],
    [29, 57, -192],
    [48, 64, -175],
    [55, 69, -152],
    [56, 72, -131],
    [54, 75, -112],
    [51, 83, -89],
    [48, 102, -61],
    [45, 122, -37],
    [43, 128, -9],
    [44, 118, 19],
    [43, 115, 43],
    [37, 111, 60],
    [24, 105, 72],
    [0, 94, 77],
  ].map(([w, h, z]) => new V(w, h, z)),
)
function profile(t: number) {
  const { x: w, y: h, z } = last.getPoint(t)
  const lift = 14 * Math.max(0, (-z - 109) / 90) ** 2 + 4 * Math.max(0, (z - 39) / 38) ** 2
  const bias = -9 * Math.max(0, -z / 199) ** 2
  return { w, h, z, lift, bias }
}
function upper(t: number, angle: number, rise = 0) {
  const { w, h, z, lift, bias } = profile(t)
  const a = angle * Math.PI * 0.5
  return new V(
    bias + Math.sin(a) * (w + rise),
    33 + lift + (h - 33 - lift + rise) * Math.max(0, Math.cos(a)) ** 0.74,
    z,
  )
}

export function runner() {
  const pieces = new Map<T.Material, T.BufferGeometry[]>()
  function part(material: T.Material, g: T.BufferGeometry) {
    if (!pieces.has(material)) pieces.set(material, [])
    pieces.get(material)!.push(g)
  }
  function strip(m: T.Material, f: (u: number, v: number) => T.Vector3, cols = 28, rows = 14) {
    const vertices = [],
      uv = [],
      indices = []
    for (let row = 0; row <= rows; row++)
      for (let col = 0; col <= cols; col++) {
        const u = col / cols,
          v = row / rows
        const p = f(u, v)
        vertices.push(p.x, p.y, p.z)
        uv.push(u, v)
        if (row && col) {
          const i = row * (cols + 1) + col
          indices.push(i - cols - 2, i - cols - 1, i, i - cols - 2, i, i - 1)
        }
      }
    const g = new T.BufferGeometry()
    g.setAttribute('position', new T.Float32BufferAttribute(vertices, 3))
    g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
    g.setIndex(indices)
    g.computeVertexNormals()
    part(m, g)
  }
  function cord(m: T.Material, path: T.Vector3[], width: number, segments = 14) {
    part(m, new T.TubeGeometry(new T.CatmullRomCurve3(path), segments, width, 7, false))
  }
  strip(knit, (u, v) => upper(u, 2 * v - 1), 52, 28)
  strip(leather, (u, v) =>
    upper(u * (0.176 - 0.045 * Math.cos(2 * Math.PI * (v - 0.5))), 2 * v - 1, 1.66),
  )
  strip(leather, (u, v) => upper(0.732 + 0.267 * u, 2 * v - 1, 1.6))
  strip(rubber, (u, v) => upper(0.284 + 0.44 * u, 0.67 * (v - 0.5), 2.4))
  for (const side of [-1, 1]) {
    // Outsole, EVA foam and molded welt follow the lifted toe and heel.
    for (const [m, y, h, r] of [
      [rubber, 0, 8, 2.7],
      [midsole, 7, 24, 4],
      [leather, 30, 7, 1.7],
    ] as const) {
      strip(
        m,
        (u, v) => {
          const { w, z, bias, lift } = profile(u)
          const flare = r + 1.2 * Math.sin(v * Math.PI)
          return new V(side * w * (1 + flare / 50) + bias, y + v * h + lift, z + flare * (u * 2 - 1))
        },
        51,
        5,
      )
    }
    strip(leather, (u, v) => upper(u, 0.71 * side + side * 0.29 * v, 1.74))
    // Overlays wrap up the instep from the rubber sidewall to the eyestay.
    strip(leather, (u, v) =>
      upper(0.235 + 0.51 * u, side * (0.24 + 0.18 * v + 0.22 * (u - 0.38) ** 2), 3),
    )
    for (const base of [0.31, 0.41, 0.512]) {
      strip(leather, (u, v) => upper(base + 0.058 * u + 0.133 * v, side * (0.36 + 0.48 * v), 3.5), 6, 12)
    }
    const edge = Array.from({ length: 20 }, (_, i) => upper(0.201 + i * 0.034, side * 0.72, 2.5))
    cord(thread, edge, 0.66, 22)
    for (let row = 0; row < 6; row++) {
      const t = 0.332 + 0.042 * row
      const opening = upper(t, side * 0.27, 4.5)
      const grommet = new T.TorusGeometry(3.7, 1.11, 6, 12)
      grommet
        .rotateX(-Math.PI / 2)
        .rotateZ(-side * 0.48)
        .translate(opening.x, opening.y, opening.z)
      part(rubber, grommet)
      const points = Array.from({ length: 7 }, (_, k) =>
        upper(
          t + ((row === 5 ? 0 : 0.04) * k) / 6,
          side * 0.27 * (1 - (2 * k) / 6),
          5.1 + (side > 0 ? 2.3 : 0),
        ),
      )
      if (row < 5 || side > 0) cord(lace, points, 1.91)
    }
    const laceEnd = upper(0.548, 0, 10.1)
    const knot = (x: number, y: number, z: number) => laceEnd.clone().add(new V(x * side, y, z))
    cord(lace, [laceEnd, knot(21, 5, -4), knot(33, 1, -14), knot(21, 2, -17), knot(3, 5, 0)], 1.93, 22)
    cord(lace, [knot(2, 3, 2), knot(15, 8, -15), knot(24, 6, -25), knot(32, -1, -32)], 1.85, 12)
    const cap = upper(0.253, 0.57 * side, 3)
    part(accent, new T.BoxGeometry(4, 4, 15).rotateX(0.12).translate(cap.x, cap.y, cap.z))
  }
  const seam = Array.from({ length: 25 }, (_, i) =>
    upper(0.16 - 0.043 * Math.cos(Math.PI * (i / 12 - 1)), i / 12 - 1, 2.12),
  )
  cord(thread, seam, 0.74, 26)
  strip(accent, (u, v) => upper(0.575 + u * 0.053, 0.26 * (v - 0.5), 5), 4, 5)
  const shoe = new T.Group()
  for (const [m, geometries] of pieces) {
    const g = mergeGeometries(geometries)
    g.translate(0, -90, 0)
    g.scale(0.001, 0.001, 0.001)
    shoe.add(new T.Mesh(g, m))
  }
  return shoe
}
