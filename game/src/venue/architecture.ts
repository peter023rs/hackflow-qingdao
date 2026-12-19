import * as T from 'three'
import { batch, box, disk, group, mesh, plane, steel, type Parent } from '../geometry'
import { stagePrint } from './program'
import { exit, exhibit, standee } from './graphics'
import { westWall } from './daylight'
import { frontRows, walnut as wood, powerRuns } from './stage'
import { hall, columns, ribs } from './layout'
import { alloy, black, ceiling, diode, floor, graphite, paint, seam, steelRed, trim } from './materials'

const { halfWidth: w, height: h, entry, back } = hall
const length = entry - back,
  mid = (entry + back) / 2
const lightShell = steel(0x939299, 0.66, 0.34)
const grille = steel(0x25252a, 0.33, 0.74)
const tube = new T.CylinderGeometry(1, 1, 1, 12)
export function rod(p: Parent, m: T.Material, x: number, y: number, z: number, r: number, l: number) {
  const o = mesh(p, tube, m, x, y, z)
  o.scale.set(r, l, r)
  return o
}

function speaker(p: Parent, x: number, y: number, z: number, yaw: number) {
  const cab = group(p, x, y, z)
  cab.rotation.set(0.25, yaw, 0, 'YXZ')
  box(cab, trim, 0, 0, 0, 0.29, 0.47, 0.27, true)
  box(cab, grille, 0, 0, 0.138, 0.254, 0.415, 0.01)
  for (let n = -12; n <= 12; n++) box(cab, black, 0, n * 0.016, 0.146, 0.245, 0.005, 0.007)
  box(cab, alloy, 0, -0.176, 0.152, 0.037, 0.01, 0.005)
}
export function door(p: Parent, x: number, z: number, width: number, yaw = 0) {
  const g = group(p, x, 0, z)
  g.rotation.y = yaw
  box(g, alloy, 0, 1.14, 0, width + 0.085, 2.28, 0.088)
  box(g, graphite, 0, 1.1, 0.05, width, 2.2, 0.04)
  box(g, trim, 0, 1.08, 0.08, 0.012, 2.16, 0.012)
  for (const s of [-1, 1]) {
    box(g, alloy, s * 0.114, 1.02, 0.119, 0.022, 0.43, 0.03)
    box(g, trim, s * 0.114, 1.02, 0.105, 0.046, 0.22, 0.03)
  }
  plane(g, exit, 0, 2.53, 0.058, 0.38, 0.138)
}
function auditorium(p: Parent) {
  floor(p, 0, mid, 2 * w, length, 'terrazzo_tiles', 3.5)
  // Dark expansion joints around the polished central pour.
  for (const x of [-8.35, 0, 8.35]) box(p, seam, x, 0.001, mid, 0.011, 0.002, length)
  for (const z of [-11.82, -3.52, 6.69, 12.7]) box(p, seam, 0, 0.001, z, 28, 0.002, 0.009)
  for (let i = -4; i <= 4; i++)
    for (const z of [10.2, -7.23]) {
      disk(p, alloy, i * 2.7, 0.002, z, 0.073, 0.002)
      disk(p, seam, i * 2.7, 0.0035, z, 0.06, 0.002)
      box(p, trim, i * 2.7, 0.005, z, 0.062, 0.001, 0.005)
    }
  for (const s of [-1, 1]) {
    if (s === -1) box(p, paint, s * (w + 0.12), 3.1, mid, 0.24, 6.2, length)
    box(p, alloy, s * (w - 0.012), 0.09, mid, 0.027, 0.18, length)
    for (const y of s === 1 ? [0.85, 1.58] : [0.85, 1.58, 3.52, 4.8]) {
      box(p, seam, s * (w - 0.012), y, mid, 0.024, 0.043, length)
      box(p, alloy, s * (w - 0.026), y + 0.013, mid, 0.005, 0.012, length)
    }
    for (let z = -15; z < entry; z += 1.25)
      box(p, seam, s * (w - 0.003), s === 1 ? 0.96 : 2.9, z, 0.006, s === 1 ? 1.92 : 5.8, 0.006)
    for (const z of ribs) {
      const strip = group(p, s * (w - 0.07), h / 2, z - 1.16)
      strip.rotation.x = Math.atan2(2.32, h)
      const height = Math.hypot(h, 2.32)
      box(strip, lightShell, 0, 0, 0, 0.13, height, 0.356)
      box(strip, diode, -s * 0.068, 0, 0, 0.032, height, 0.289)
    }
    if (s === -1)
      for (let i = 0; i < ribs.length; i += 2)
        speaker(p, s * (w - 0.22), 3.22, ribs[i] + 0.31, (-s * Math.PI) / 2)
    door(p, s * (w - 0.052), -14.22, 1.68, (-s * Math.PI) / 2)
    // Rear wall, observation windows, double doors and the rounded entrance surround.
    const width = w - hall.gate
    box(p, paint, s * (w - width / 2), 3.08, entry + 0.11, width, 6.16, 0.22)
    box(p, alloy, s * (w - width / 2), 0.103, entry - 0.02, width, 0.206, 0.04)
    for (let i = 1; i <= 9; i++)
      box(p, seam, s * (1.25 + i * 1.29), 2.78, entry - 0.003, 0.008, 5.56, 0.006)
    box(p, graphite, s * 1.68, 1.49, entry - 0.15, 0.88, 2.98, 0.33)
    box(p, alloy, s * 2.13, 1.48, entry - 0.2, 0.11, 2.96, 0.37)
    door(p, s * 10.7, entry - 0.04, 1.16, Math.PI)
    for (let i = 0; i < 2; i++) {
      const x = s * (4.56 + i * 2.82)
      box(p, alloy, x, 1.64, entry - 0.027, 2.44, 1.31, 0.086)
      box(p, trim, x, 1.64, entry - 0.078, 2.37, 1.24, 0.04)
      box(p, steel(0x34414b, 0.52, 0.15), x, 1.65, entry - 0.102, 2.3, 1.16, 0.012)
      box(p, alloy, x, 1.64, entry - 0.116, 0.034, 1.24, 0.017)
    }
    for (let n = 0; n < 3; n++) {
      const poster = group(p, s * 13.36, 0, 9.81 + n * 1.01)
      poster.rotation.y = (-s * Math.PI) / 2
      box(poster, alloy, 0, 0.04, 0, 0.87, 0.079, 0.29)
      box(poster, paint, 0, 1.03, 0, 0.836, 1.94, 0.026)
      plane(poster, n === 1 ? standee : exhibit, 0, 1.03, 0.016, 0.83, 1.93)
    }
  }
  box(p, paint, 0, 4.43, entry + 0.11, 2.48, 3.46, 0.22)
  box(p, graphite, 0, 3.11, entry - 0.15, 3.12, 0.82, 0.33)
  box(p, alloy, 0, 3.57, entry - 0.2, 3.12, 0.1, 0.37)
  for (const s of [-1, 1]) {
    const arc = new T.TorusGeometry(0.57, 0.056, 10, 16, Math.PI / 2)
    mesh(p, arc, alloy, s * 1.56, 2.99, entry - 0.33).rotation.z = s === 1 ? 0 : Math.PI / 2
    disk(p, graphite, s * 1.56, 2.99, entry - 0.15, 0.575, 0.33).rotation.x = Math.PI / 2
  }
  plane(p, exit, 0, 2.99, entry - 0.33, 0.43, 0.155).rotation.y = Math.PI
  for (const { x, z } of columns) {
    const post = group(p, x, 0, z)
    box(post, paint, 0, 3.1, 0, 0.87, 6.2, 0.94)
    box(post, alloy, 0, 0.092, 0, 0.888, 0.184, 0.952)
    for (const y of [1.18, 2.59, 4.05]) box(post, seam, 0, y, 0, 0.876, 0.009, 0.946)
    const strut = group(post, Math.sign(x) * 0.77, 3.53, 0)
    strut.rotation.z = -Math.sign(x) * 0.205
    box(strut, paint, 0, 0, 0, 0.159, 4.77, 0.89)
    speaker(post, 0, 3.23, 0.58, 0)
    box(post, paint, -Math.sign(x) * 0.458, 2.86, 0, 0.079, 0.146, 0.18)
  }
}
export function ducts(p: Parent, width: number, deep: number) {
  box(p, ceiling, 0, 0.93, 0, width, 0.1, deep)
  for (let x = -width / 2 + 0.5; x < width / 2; x += 1.02)
    box(p, graphite, x, 0.776, 0, 0.073, 0.25, deep)
  for (let z = -deep / 2 + 0.65; z < deep / 2; z += 1.25) {
    box(p, graphite, 0, 0.595, z, width, 0.16, 0.085)
    box(p, ceiling, 0, 0.5, z, width, 0.03, 0.162)
  }
  for (let x = -width / 2 + 0.93; x < width / 2 - 0.5; x += 3.36) {
    box(p, ceiling, x, 0.463, 0, 0.74, 0.285, deep)
    for (const r of [0.035, 0.071])
      rod(p, graphite, x + 0.57 + r * 5, 0.34, 0, r, deep).rotation.x = Math.PI / 2
    for (let z = -deep / 2 + 1; z < deep / 2; z += 2.5) {
      box(p, graphite, x, 0.46, z, 0.796, 0.322, 0.035)
      box(p, seam, x + 0.4, 0.242, z, 1.53, 0.037, 0.037)
      rod(p, ceiling, x + 0.49, 0.52, z, 0.014, 0.68)
      rod(p, graphite, x + 1.29, 0.44, z, 0.033, 0.73)
      rod(p, alloy, x + 1.29, 0.094, z, 0.116, 0.04)
    }
  }
}
function roof(p: Parent) {
  ducts(group(p, 0, h, mid), 2 * w, length)
  for (const z of ribs) {
    box(p, lightShell, 0, h + 0.064, z, 2 * w, 0.153, 0.285)
    for (let j = 0; j < 14; j++) box(p, diode, -w + 1 + j * 2, h - 0.02, z, 1.988, 0.038, 0.218)
    for (const x of [-10.9, -4.18, 2.54, 9.26]) {
      const vent = group(p, x, h + 0.22, z + 0.796)
      box(vent, graphite, 0, 0.06, 0, 0.813, 0.12, 0.858)
      box(vent, black, 0, -0.009, 0, 0.775, 0.023, 0.82)
      for (let l = -10; l <= 10; l++)
        box(vent, ceiling, 0, -0.024, l * 0.037, 0.759, 0.031, 0.016).rotation.x = -0.37
      for (const side of [-1, 1]) box(vent, alloy, side * 0.158, -0.041, 0, 0.008, 0.009, 0.766)
    }
    for (let x = -13; x <= 13; x += 2.6) rod(p, graphite, x, h + 0.394, z, 0.011, 0.55)
  }
  for (let i = -14; i <= 14; i++) {
    const g = group(p, i * 0.85, h - 0.3, back + 2.12)
    rod(g, trim, 0, 0.23, 0, 0.048, 0.55)
    g.rotation.x = 0.38
    rod(g, black, 0, 0, 0, 0.117, 0.32)
    rod(g, alloy, 0, -0.159, 0, 0.083, 0.008)
    for (const side of [-1, 1]) box(g, trim, 0.125 * side, 0.072, 0, 0.016, 0.268, 0.044)
    box(g, trim, 0, 0.208, 0, 0.257, 0.017, 0.041)
    for (let n = 0; n < 4; n++) rod(g, grille, 0, 0.082 + n * 0.018, 0, 0.127, 0.008)
  }
}
function stage(p: Parent) {
  box(p, paint, 0, 3.15, back - 0.12, 28.2, 6.3, 0.24)
  for (const s of [-1, 1]) {
    for (let i = 0; i < 5; i++)
      box(p, alloy, s * (7.61 + 1.37 * i), 2.76, back + 0.014, 0.018, 5.52, 0.028)
    for (const y of [1.8, 3, 4.2]) box(p, alloy, s * 10.75, y, back + 0.014, 6.5, 0.015, 0.027)
    door(p, 11.65 * s, back + 0.052, 1.52)
    for (let n = 0; n < 4; n++)
      box(p, trim, s * 9.84, 0.25 + n * 0.4, back + 2.5, 0.51, 0.39, 0.45, true)
    box(p, steelRed, s * 9.64, 1.5, back + 0.05, 0.095, 0.095, 0.06)
  }
  box(p, paint, 0, 0.217, back + 1.57, 18.6, 0.434, 3.14)
  box(p, wood, 0, 0.439, back + 1.575, 18.62, 0.048, 3.16)
  box(p, alloy, 0, 0.069, back + 3.15, 18.62, 0.138, 0.027)
  for (let i = 0; i < 2; i++) {
    box(p, paint, 0, 0.075 + i * 0.148, back + 3.568 - i * 0.281, 8, 0.15, 0.292)
    box(p, alloy, 0, 0.152 + i * 0.148, back + 3.71 - i * 0.281, 8, 0.01, 0.036)
  }
  box(p, trim, 0, 2.78, back + 0.13, 15.13, 4.32, 0.25)
  plane(p, stagePrint, 0, 2.78, back + 0.26, 15.04, 4.23)
  const lectern = group(p, -8.09, 0.47, back + 2.3)
  box(lectern, wood, 0, 0.53, 0, 0.64, 1.055, 0.44)
  box(lectern, wood, 0, 1.122, 0, 0.828, 0.157, 0.57, true).rotation.x = -0.08
  plane(lectern, standee, 0, 0.53, 0.226, 0.637, 1.06)
  rod(lectern, black, 0.16, 1.32, 0, 0.009, 0.38).rotation.x = 0.41
  rod(lectern, trim, 0.16, 1.5, 0.06, 0.028, 0.11).rotation.x = 0.41
  frontRows(p)
  powerRuns(p)
}
export function architecture(scene: Parent) {
  const windows = westWall(scene)
  const shell = group(scene)
  auditorium(shell)
  stage(shell)
  batch(shell)
  const top = group(scene)
  roof(top)
  batch(top)
  top.traverse((o) => (o.userData.noShadow = true))
  // The thin roof is the upper limit of the sun aperture. A single opaque
  // shadow caster is enough for the mechanical plant above the light bars.
  const roofMask = box(scene, ceiling, 0, 6.371, mid, 2 * w + 0.6, 0.34, length + 0.6)
  return (on: boolean) => {
    windows(on)
    roofMask.visible = on
  }
}
