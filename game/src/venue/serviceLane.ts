import * as T from 'three'
import { box, group, mesh, plane, steel, texture, type Parent, V } from '../geometry'
import { rod } from './architecture'
import { alloy, black, graphite, paint, scan, seam, steelRed, trim } from './materials'
import { tower } from './forecourt'

export const concrete = steel(0xe0dfda, 0.04, 0.78)
concrete.userData.finish = 'stairwell'
concrete.map = scan('concrete_wall_009', 2, 2)
concrete.normalMap = scan('concrete_wall_009_nor', 2, 2, true)
concrete.normalScale.setScalar(0.22)
export const render = steel(0xb0aba3, 0.02, 0.86)
render.userData.finish = 'stucco'
const weather = steel(0x94928d, 0.04, 0.72)
weather.userData.finish = 'stucco'
const duct = steel(0x8e9aa1, 0.52, 0.51)
export const galvanized = steel(0xd1cec7, 0.84, 0.24)
const beam = steel(0x34434a, 0.44, 0.45)
const rubber = steel(0x1a2226, 0.04, 0.85)
const enamel = steel(0xd2d1c9, 0.12, 0.45)
const glazing = steel(0x384648, 0.67, 0.23)
const pale = steel(0x728182, 0.37, 0.32)
const caution = steel(0xeab92d, 0.08, 0.48)
const vertical = new V(0, 1, 0)
export function line(parent: Parent, m: T.Material, a: number[], b: number[], radius: number) {
  const A = new V(...a),
    B = new V(...b)
  const p = rod(parent, m, 0, 0, 0, radius, A.distanceTo(B))
  p.position.lerpVectors(A, B, 0.5)
  p.quaternion.setFromUnitVectors(vertical, B.sub(A).normalize())
  return p
}
function railing(p: Parent, a: number[], b: number[]) {
  const w = new V(...a),
    v = new V(...b)
  const length = w.distanceTo(v)
  for (const h of [0.12, 0.89, 1.035])
    line(p, galvanized, [a[0], a[1] + h, a[2]], [b[0], b[1] + h, b[2]], h > 1 ? 0.032 : 0.019)
  const n = Math.ceil(length / 1.4)
  for (let i = 0; i <= n; i++) {
    const { x, y, z } = w.clone().lerp(v, i / n)
    rod(p, galvanized, x, y + 0.495, z, 0.026, 1.08)
    rod(p, seam, x, y + 0.031, z, 0.056, 0.05)
  }
  const bars = Math.floor(length / 0.128)
  for (let i = 1; i < bars; i++) {
    const { x, y, z } = w.clone().lerp(v, i / bars)
    rod(p, galvanized, x, y + 0.5, z, 0.012, 0.78)
  }
}

function stairTower(parent: Parent) {
  // Local stair runs along the face. The outer two flights change direction
  // on projecting landings, returning to the wall for flights 2 and 4.
  const t = group(parent, tower.face, 0, tower.center)
  t.rotation.y = -Math.PI * 0.5
  box(t, concrete, 0, 6.47, -6.01, 10.08, 12.98, 12.02)
  box(t, weather, 0, 13.01, -5.95, 10.21, 0.16, 12.11)
  box(t, weather, 0, -0.05, 1.63, 10.08, 0.105, 3.45)
  for (const height of [0, 7.2]) {
    box(t, trim, 0, height + 1.086, 0.031, 1.133, 2.19, 0.063)
    box(t, height ? glazing : enamel, 0, height + 1.075, 0.066, 1.04, 2.155, 0.029)
    box(t, alloy, 0.409, height + 1.061, 0.092, 0.031, 0.226, 0.023)
    box(t, trim, 0.361, height + 1.124, 0.13, 0.167, 0.021, 0.034, true)
    box(t, weather, 0, height + 1.571, 0.092, 0.188, 0.23, 0.022)
    box(t, caution, 0, height + 1.634, 0.105, 0.122, 0.098, 0.012).rotation.z = 0.785
  }
  box(t, concrete, 0, 9.76, 0.678, 2.16, 0.186, 1.424)
  box(t, weather, -1.46, 1.38, 0.119, 0.666, 0.78, 0.225)
  box(t, trim, -1.46, 1.38, 0.234, 0.604, 0.717, 0.019)
  box(t, paint, -1.46, 1.412, 0.249, 0.421, 0.51, 0.014)
  for (let k = 0; k < 18; k++)
    box(
      t,
      k === 0 ? steelRed : seam,
      -1.46,
      1.61 - k * 0.022,
      0.261,
      0.34 - (k % 3) * 0.031,
      0.007,
      0.008,
    )
  for (const sign of [-1, 1]) {
    for (const z of [3.095, 0.29]) box(t, render, sign * 1.497, 3.54, z, 0.356, 7.08, 0.336)
    const level = sign < 0 ? 1.8 : 5.4
    const landing = sign * 5.11
    box(t, render, landing, level - 0.141, 1.612, 1.5, 0.282, 3.218)
    box(t, render, sign * 4.791, level * 0.5 - 0.139, 3.09, 0.33, level - 0.215, 0.33)
    railing(t, [sign * 5.785, level, 0.132], [sign * 5.785, level, 3.106])
    for (const z of [0.123, 3.115]) railing(t, [sign * 4.38, level, z], [sign * 5.795, level, z])
  }
  for (const y of [3.6, 7.2]) {
    box(t, render, 0, y - 0.162, 1.61, 3.316, 0.326, 3.23)
    railing(t, [-1.535, y, 3.127], [1.535, y, 3.127])
    box(t, weather, 0, y - 0.34, 3.172, 3.2, 0.065, 0.059)
  }
  for (let i = 0; i < 4; i++) {
    const side = i < 2 ? -1 : 1,
      inner = i % 2 === 1
    const z = inner ? 0.902 : 2.418
    const low = 1.43 * side,
      high = 4.392 * side,
      rise = 1.8,
      y = i * rise
    const a = inner ? high : low,
      b = inner ? low : high
    const gap = b - a
    const run = Math.hypot(gap, rise)
    box(t, weather, (a + b) / 2, y + 0.826, z, run + 0.137, 0.171, 1.526).rotation.z = Math.atan(
      rise / gap,
    )
    for (let step = 0; step < 11; step++) {
      const x = a + (gap * (step + 0.5)) / 11,
        h = y + (rise * (step + 1)) / 11
      box(t, render, x, h - 0.129, z, 0.27, 0.256, 1.52)
      box(t, weather, x, h, z, 0.272, 0.012, 1.516)
      for (const d of [0.041, 0.055])
        box(t, seam, x - Math.sign(gap) * (0.135 - d), h + 0.008, z, 0.007, 0.004, 1.45)
    }
    for (const off of [-0.697, 0.697])
      railing(t, [a, y + 0.082, z + off], [b, y + rise + 0.082, z + off])
  }
  for (const sign of [-1, 1])
    railing(t, [1.516 * sign, 7.2, sign < 0 ? 0.2 : 1.67], [1.516 * sign, 7.2, 3.12])
  box(t, steelRed, -4.033, 0.432, 3.013, 0.46, 0.857, 0.384, true)
  box(t, steelRed, -4.033, 0.892, 3.013, 0.494, 0.063, 0.422)
  box(t, paint, -4.033, 0.62, 3.208, 0.211, 0.123, 0.004)
  for (let col = 0; col < 4; col++)
    for (let i = 0; i < 5 - (col % 2); i++) {
      const pallet = group(t, 1.97 + col * 0.759, 0.047 + i * 0.091, 2.657)
      pallet.rotation.y = 0.024 * Math.sin(i + col)
      for (let n = -1; n <= 1; n++) box(pallet, rubber, n * 0.27, -0.017, 0, 0.081, 0.061, 0.893)
      for (let n = -2; n <= 2; n++) box(pallet, oxidised, 0, 0.015, n * 0.206, 0.738, 0.035, 0.17)
    }
  for (const x of [-4.95, 4.95]) {
    box(t, graphite, x, 0.525, 3.54, 0.179, 1.05, 0.184, true)
    for (let i = 0; i < 4; i++)
      box(t, caution, x, 0.181 + 0.192 * i, 3.635, 0.177, 0.085, 0.009).rotation.z = 0.425
    box(t, galvanized, x, 8.1, 0.29, 0.03, 0.06, 0.54)
    box(t, enamel, x, 8.04, 0.62, 0.141, 0.106, 0.243, true).rotation.x = -0.218
    box(t, trim, x, 8.017, 0.742, 0.12, 0.082, 0.04)
  }
}

const oxidised = steel(0x6b4530, 0.18, 0.66)
function bridge(parent: Parent) {
  const g = group(parent, 20.61, 0, 0)
  for (const x of [-1.24, 1.24]) {
    for (const z of [0.33, 9.09]) {
      box(g, beam, x, 2.89, z, 0.248, 5.83, 0.211)
      box(g, beam, x, 0.114, z, 0.374, 0.23, 0.359)
      box(g, beam, x, 4.51, z, 0.327, 0.311, 0.362)
      for (const d of [-0.082, 0.082]) rod(g, galvanized, x + d, 0.138, z + 0.154, 0.019, 0.06)
    }
    box(g, beam, x, 4.466, 4.76, 0.109, 0.325, 9.07)
    for (const h of [4.277, 4.642]) box(g, beam, x, h, 4.76, 0.265, 0.051, 9.07)
    for (const h of [4.936, 5.692]) box(g, beam, x, h, 4.766, 0.089, 0.089, 9.128)
    for (let i = 0; i < 7; i++) {
      const z = 0.318 + i * 1.48
      box(g, beam, x, 5.119, z, 0.124, 1.251, 0.106)
      box(g, beam, x, 4.72, z, 0.189, 0.154, 0.205)
      for (const dy of [4.412, 4.529])
        rod(g, galvanized, x - Math.sign(x) * 0.069, dy, z, 0.022, 0.026).rotation.z = Math.PI / 2
      if (i < 6) {
        box(g, beam, 0, 4.418, z, 2.56, 0.221, 0.126)
        line(g, duct, [x + 0.044, 4.73, z], [x + 0.044, 5.649, z + 1.48], 0.011)
        line(g, duct, [x + 0.044, 5.649, z], [x + 0.044, 4.73, z + 1.48], 0.011)
      }
    }
  }
  for (const i of [-1, 1]) box(g, duct, 0.335 * i, 4.935, 4.75, 0.51, 0.314, 9.45)
  for (let k = 0; k < 8; k++) box(g, galvanized, 0, 5.102, 0.39 + 1.16 * k, 1.28, 0.042, 0.066)
  for (let k = 0; k < 4; k++)
    line(g, duct, [-1.221, 5.22 + k * 0.105, 0.544], [-14, 5.22 + k * 0.105, 0.544], 0.042)
  for (const a of [-1, 1]) box(g, beam, 1.169 * a, 5.788, 8.412, 0.085, 0.064, 1.622)
  box(g, duct, 0, 5.851, 8.362, 2.89, 0.079, 1.762)
}

function compressor(p: Parent, x: number, z: number) {
  const g = group(p, x, 0, z)
  box(g, enamel, 0, 0.458, 0.005, 0.928, 0.699, 0.336, true)
  box(g, trim, 0, 0.092, 0, 0.806, 0.062, 0.29)
  box(g, duct, 0.321, 0.461, 0.178, 0.019, 0.631, 0.008)
  for (let i = -11; i <= 11; i++) box(g, seam, 0.389, 0.44 + 0.016 * i, 0.183, 0.082, 0.004, 0.009)
  box(g, steelRed, 0.391, 0.706, 0.18, 0.092, 0.036, 0.01)
  const face = mesh(g, vent, graphite, -0.08, 0.471, 0.174)
  face.rotation.x = Math.PI * 0.5
  for (const s of [-1, 1]) {
    box(g, weather, s * 0.347, 0.043, 0, 0.086, 0.082, 0.31)
    for (let i = -6; i <= 6; i++)
      box(
        g,
        enamel,
        -0.08 + s * 0.0215 + i * 0.043,
        0.47,
        0.188,
        0.007,
        2 * Math.sqrt(0.284 ** 2 - (s * 0.0215 + i * 0.043) ** 2),
        0.006,
      )
  }
  for (const y of [-0.13, 0, 0.13]) box(g, duct, -0.08, 0.47 + y, 0.2, 0.52, 0.009, 0.005)
  rod(g, galvanized, -0.08, 0.47, 0.195, 0.063, 0.028).rotation.x = Math.PI * 0.5
  line(g, enamel, [0.48, 0.43, 0], [0.643, 0.324, -0.239], 0.032)
}
const vent = new T.CylinderGeometry(0.291, 0.291, 0.019, 30)
function factoryWindow(p: Parent, x: number, y: number, w: number, h: number, i: number) {
  box(p, trim, x, y, 0.084, w + 0.095, h + 0.091, 0.143)
  box(p, i % 3 === 0 ? pale : glazing, x, y, 0.143, w, h, 0.065)
  box(p, weather, x, y - h / 2 - 0.052, 0.184, w + 0.166, 0.077, 0.254)
  for (const s of [-1, 1]) box(p, seam, x + (s * w) / 2, y, 0.193, 0.052, h, 0.065)
  for (let u = 1; u < 3; u++) box(p, duct, x + ((u - 1.5) * w) / 3, y, 0.184, 0.024, h, 0.028)
  box(p, duct, x, y - h * 0.254, 0.187, w, 0.053, 0.05)
  if (i % 3 === 0) {
    for (let j = 0; j < 23; j++)
      box(p, seam, x - w / 2 + ((j + 0.5) * w) / 23, y, 0.179, 0.012, h - 0.029, 0.016)
  }
}
const sideSign = new T.MeshBasicMaterial({
  map: texture(1024, 104, (c) => {
    c.fillStyle = '#272323'
    c.fillRect(0, 0, 1024, 104)
    c.fillStyle = '#e8ded1'
    c.font = 'bold 35px "PingFang SC",sans-serif'
    c.textAlign = 'center'
    c.fillText('AI · 教育 · 研学', 236, 45)
    c.fillText('无 人 机 培 训', 236, 87)
    c.font = 'bold 41px "PingFang SC",sans-serif'
    c.fillText('智能制造实训基地', 708, 72)
  }),
})
function wings(p: Parent) {
  for (const [x, w] of [
    [-15.67, 19.03],
    [13.58, 17.38],
  ]) {
    box(p, render, x, 2.988, -0.227, w, 6.06, 0.49)
    box(p, seam, x, 5.983, -0.191, w + 0.052, 0.108, 0.638)
    box(p, weather, x, 0.158, 0.031, w, 0.312, 0.057)
    box(p, trim, x, 4.197, 0.074, w, 1.27, 0.074)
    for (let k = 0; k <= 17; k++)
      box(p, graphite, x, 3.602 + k * 0.067, 0.161, w, 0.022, 0.126).rotation.x = -0.24
  }
  for (const [i, x] of [
    6.16, 11.94, 15.24, 17.43, 20.05, -9.08, -12.49, -16.04, -19.73, -23.07,
  ].entries()) {
    factoryWindow(p, x, 1.847, i === 4 ? 1.49 : 1.84, i === 4 ? 1.48 : 2.57, i + 1)
  }
  for (const x of [-7.01, -14.59, -21.34, 13.53, 18.9]) {
    box(p, weather, x, 1.935, 0.101, 0.321, 3.93, 0.274)
    rod(p, duct, x + 0.21, 2.97, 0.208, 0.042, 5.99)
    for (const y of [0.187, 1.57, 3.2]) box(p, alloy, x + 0.21, y, 0.162, 0.105, 0.047, 0.259)
  }
  for (const side of [-1, 1]) {
    const x = 9.13 + side * 1.278
    box(p, trim, x, 1.588, 0.491, 0.206, 3.21, 0.884)
    box(p, graphite, x, 1.6, 0.944, 0.206, 3.2, 0.028)
    for (let i = 0; i < 3; i++) box(p, black, x, 0.814 + i * 0.811, 0.962, 0.214, 0.009, 0.008)
  }
  box(p, graphite, 9.13, 3.253, 0.53, 2.77, 0.322, 0.896)
  plane(p, sideSign, 9.13, 3.246, 0.988, 2.699, 0.278)
  box(p, duct, 9.13, 0.097, 0.512, 2.63, 0.195, 1.06)
  factoryWindow(p, 9.13, 1.641, 2.259, 2.849, 0)
  for (const offset of [-0.09, 0.09]) rod(p, galvanized, 9.13 + offset, 1.31, 0.254, 0.021, 0.6)
  for (let x = 7.78; x < 10.61; x += 0.69) rod(p, trim, x, 3.552, 0.676, 0.018, 0.318)
  box(p, trim, 9.135, 3.701, 0.676, 2.79, 0.026, 0.033)
  for (const x of [13.21, 17.98, -17.84, 24.31]) compressor(p, x, 0.31)
  for (const x of [-11.779, -10.53]) {
    box(p, trim, x, 1.884, 0.157, 1.213, 3.289, 0.109)
    for (let j = 0; j < 43; j++)
      box(p, weather, x, 0.312 + j * 0.074, 0.244, 1.217, 0.044, 0.109).rotation.x = 0.285
  }
  for (const x of [-10.94, -10.42])
    for (let i = 0; i < 14; i++) box(p, duct, x, 0.073 + i * 0.061, 0.764, 0.536, 0.051, 0.938)
  box(p, steelRed, -11.63, 0.361, 0.852, 0.48, 0.72, 0.39, true).rotation.z = -0.23
}
export function lane(p: Parent) {
  wings(p)
  stairTower(p)
  bridge(p)
  box(p, concrete, 33, 3.01, -3.52, 21.42, 6.1, 7.07)
  box(p, concrete, 36.3, 3.422, 12.6, 18.411, 6.86, 7.11)
  for (let k = 0; k < 6; k++) {
    factoryWindow(p, 23.9 + 3.36 * k, 2.1, 1.36, 2.39, 7 + k)
    box(p, weather, 22.735 + 3.36 * k, 3, 0.253, 0.275, 6, 0.463)
    box(p, trim, 28.63 + 3.017 * k, 1.91, 9.036, 2.086, 3.92, 0.159)
    box(p, glazing, 28.63 + 3.017 * k, 1.91, 8.953, 1.873, 3.69, 0.049)
  }
  const back = group(p, 44.6, 0, 4.3)
  back.rotation.y = -Math.PI / 2
  box(back, concrete, 0, 5.15, -4.2, 36, 10.48, 8.42)
  box(back, weather, 0, 6.743, 0.82, 36, 1.472, 1.717)
  for (let j = -4; j <= 3; j++) factoryWindow(back, j * 4 + 1.55, 5.2, 3.112, 1.276, j)
  box(back, trim, 0, 1.53, 0.079, 3.453, 3.06, 0.132)
  for (let j = 0; j < 34; j++) box(back, seam, 0, j * 0.083 + 0.094, 0.162, 3.17, 0.073, 0.051)
  box(back, duct, 0, 3.366, 0.433, 4.05, 0.237, 1.197)
  compressor(back, 4.135, 0.41)
}
