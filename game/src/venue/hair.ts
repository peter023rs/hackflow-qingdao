import * as T from 'three'
import { mesh, type Parent, texture, tau } from '../geometry'

const fibres = texture(512, 256, (c) => {
  c.fillStyle = '#968f89'
  c.fillRect(0, 0, 512, 256)
  for (let i = 0; i < 1024; i++) {
    const w = 0.26 + 0.22 * Math.sin(i * 74.63)
    c.strokeStyle = i % 2 ? 'rgba(255,250,245,' + w + ')' : 'rgba(0,0,0,' + w + ')'
    c.lineWidth = 0.5 + (i % 3) * 0.2
    c.beginPath()
    const x = i * 0.5
    c.moveTo(x, 0)
    c.bezierCurveTo(x + 3, 118, x - 5, 158, x + 2, 256)
    c.stroke()
  }
})
fibres.wrapS = T.RepeatWrapping
fibres.repeat.x = 2.4
const haircuts = new Map<string, T.BufferGeometry>()
const dyes = new Map<string, T.MeshStandardMaterial>()
const { smoothstep: smooth } = T.MathUtils

// Lay tapered clumps over a swept scalp. Keep the crown and parting shared
// between layers while separating the tips around the temples and nape.
function hairGeometry(cut: string, guest: boolean) {
  let seed = 291
  function rand() {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 4294967296
  }
  const curl = cut === 'curl',
    bob = cut === 'bob',
    bun = cut === 'bun',
    part = cut === 'part'
  const xyz: number[] = [],
    uv: number[] = [],
    colors: number[] = [],
    index: number[] = []
  function sample(
    a: number,
    t: number,
    spread: number,
    tip: number,
    lift: number,
    shade: number,
    u: number,
  ) {
    const fringe = Math.cos(a)
    const twirl = curl ? 0.23 : bob ? 0.054 : part ? 0.38 : 0.13
    const v = t + Math.max(0, t - 0.65) * tip
    const w = twirl * Math.sin(v * Math.PI * 0.94)
    const sweep = a + w * (bob ? 1 : Math.sin(a * 2 + 0.93)) + 0.016 * Math.sin(9 * v + 12 * a)
    const front = smooth(fringe, 0.05, 0.74)
    const contour = bun ? 58 : bob ? 47 : curl ? 41 : part ? 47 : 41
    const brow = contour + 10 * Math.sin(4 * a + 0.66) + 5 * Math.cos(a * 8 + 0.32)
    const base = (bob ? -152 : -62) * (1 - front) + brow * front
    const end = base + (bob ? 13 : 24) * Math.sin(a * 2.5) ** 2 * (1 - front)
    const lock = Math.sin(17 * a + v * 3.45) + 0.41 * Math.sin(37 * a + v * 4.14)
    const rough = curl ? 5.2 : bob ? 1.7 : 2.4
    const crisp = (curl ? 4.6 : 1.9) * Math.sin(25 * v + 13 * a) * v
    const crown = (curl ? 119 : bun ? 111 : 115) + lift
    const scaleFactor = Math.min(1, Math.sin((Math.min(1, v * 1.11) * Math.PI) / 2))
    const y = crown + (end - crown) * Math.pow(v, 2.05) + rough * lock * t + crisp
    const taper = 1 - 0.17 * (1 - smooth(y, -80, 0)) * (bob ? 0 : 1)
    const radius = scaleFactor * (taper + 0.011 * lock + spread)
    const ring = (curl ? 1.084 : bob ? 1.04 : 1) * radius
    const x = ring * (84 + rough * lock) * Math.sin(sweep) + 16 * (1 - t) * (part ? -1 : 1)
    const z = ring * (-98 - rough * lock) * Math.cos(sweep) + 7 + 5 * (1 - v)
    const highlight = shade * (0.96 + 0.11 * lock + 0.087 * Math.sin(50 * a + 3 * v))
    xyz.push(x * 0.001, y * 0.001, z * 0.001)
    uv.push(u, t)
    colors.push(highlight, highlight, highlight)
  }
  function strip(start: number, cols: number, row: number) {
    if (!row) return
    const k = start + row * cols
    for (let j = 0; j + 1 < cols; j++) {
      const i = k + j
      index.push(i - cols, i + 1 - cols, i, i + 1 - cols, i + 1, i)
    }
  }
  const cols = guest ? 29 : 93,
    rows = guest ? 9 : 16
  for (let j = 0; j <= rows; j++) {
    const t = j / rows
    for (let i = 0; i < cols; i++) {
      const a = (i / (cols - 1)) * tau
      sample(a, t, -0.013, 0, 0, 0.69, i / (cols - 1))
    }
    strip(0, cols, j)
  }
  const count = guest ? 26 : 265
  for (let i = 0; i < count; i++) {
    const a = (tau * (i + rand())) / count
    const step = guest ? 4 : 9
    const width = (guest ? 0.11 : 0.012) + rand() * (guest ? 0.1 : 0.078)
    const tip = rand() * 0.115 - 0.026
    const shade = 0.5 + rand() * 0.92
    const height = rand() * (curl ? 14 : 9)
    const bend = (rand() - 0.5) * 0.149
    const start = xyz.length / 3
    for (let j = 0; j <= step; j++) {
      const t = 0.15 + (0.85 * j) / step
      const envelope = 0.044 + Math.sin((Math.PI * j) / step) ** 0.55
      for (const d of [-1, 0, 1]) {
        const angle = a + width * d * envelope + bend * t
        sample(
          angle,
          t,
          0.015 + (1 - d * d) * 0.052 * envelope,
          tip,
          height,
          shade * (1 - 0.28 * d * d),
          angle / tau,
        )
      }
      strip(start, 3, j)
    }
  }
  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.Float32BufferAttribute(xyz, 3))
  geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  geo.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  geo.setIndex(index)
  geo.computeVertexNormals()
  return geo
}
export function hair(p: Parent, cut: string, tint: string, guest: boolean) {
  const key = cut + guest
  if (!haircuts.has(key)) haircuts.set(key, hairGeometry(cut, guest))
  if (!dyes.has(tint))
    dyes.set(
      tint,
      new T.MeshStandardMaterial({
        color: new T.Color(tint).multiplyScalar(2.25),
        roughness: 0.64,
        map: fibres,
        vertexColors: true,
        side: T.DoubleSide,
      }),
    )
  const material = dyes.get(tint)!
  mesh(p, haircuts.get(key)!, material)
}
