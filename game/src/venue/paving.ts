import * as T from 'three'
import { box, group, mesh, plane, steel, texture, type Parent } from '../geometry'
import { asphalt, bay } from './forecourt'
import { floor, graphite, scan, trim } from './materials'

const joint = steel(0x514e47, 0.08, 0.93)
const rust = steel(0x93634e, 0.36, 0.625)
const drain = steel(0x66615d, 0.51, 0.53)
const bolt = steel(0x89857d, 0.81, 0.391)
bolt.userData.finish = 'Detail_nickel'
for (const m of [rust, drain]) {
  m.normalMap = scan('asphalt_02_nor', 0.36, 0.38, true)
  m.normalScale.setScalar(0.206)
  m.roughnessMap = scan('concrete_wall_009', 0.281, 0.317, true)
  m.roughness *= 1.27
}
const cover = new T.CylinderGeometry(0.367, 0.367, 0.018, 48)
const ring = new T.TorusGeometry(0.3, 0.009, 6, 64)
const endCap = new T.CylinderGeometry(0.035, 0.035, 0.007, 10)
const curb = steel(0xedebdf, 0.02, 0.79)
curb.map = scan('concrete_wall_009', 0.72, 0.142)
curb.normalMap = scan('asphalt_02_nor', 0.683, 0.147, true)
curb.normalScale.setScalar(0.282)
curb.userData.finish = 'stucco'
const lane = steel(0xc0bcb6, 0.01, 0.81)
lane.map = scan('concrete_floor_worn_001', 11.1, 0.689)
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
      const col = 196 + random() * 16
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
paint.userData.finish = 'roadPaint'
paint.normalMap = scan('asphalt_02_nor', 1, 1, true)
paint.normalScale.setScalar(0.045)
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
      -0.014 + random() * 0.002,
      offset,
      w / n - 0.007,
      0.096,
      0.163,
    )
  }
  box(p, joint, x, -0.02, offset + 0.076 * side, w, 0.077, 0.014)
  for (const dx of [-w / 2, w / 2]) {
    for (const t of [-1, 1])
      box(p, curb, x + dx, -0.011, z + t * d * 0.25, 0.081, 0.088, d * 0.5 - 0.013)
  }
}
function catchment(p: Parent, x: number, z: number) {
  box(p, joint, x, asphalt - 0.004, z, 0.659, 0.012, 0.446)
  box(p, trim, x, asphalt + 0.001, z, 0.571, 0.005, 0.355)
  for (let i = -7; i <= 7; i++)
    box(p, drain, x + i * 0.038, asphalt + 0.002, z, 0.018, 0.014, 0.379, true)
  for (const side of [-1, 1]) {
    box(p, rust, x + side * 0.302, asphalt + 0.001, z, 0.029, 0.016, 0.398)
    box(p, drain, x, asphalt + 0.002, z + side * 0.201, 0.619, 0.016, 0.027)
  }
  box(p, drain, x, asphalt + 0.003, z, 0.596, 0.014, 0.022)
  for (const sx of [-1, 1])
    for (const sz of [-1, 1]) {
      const head = mesh(p, endCap, bolt, x + sx * 0.303, asphalt + 0.01, z + sz * 0.156)
      head.scale.set(0.237, 0.474, 0.237)
      box(p, trim, head.position.x, asphalt + 0.012, head.position.z, 0.009, 0.0007, 0.0015).rotation.y =
        0.541 * sx
    }
}
function manhole(parent: Parent, x: number, z: number) {
  const g = group(parent, x, -0.009, z)
  mesh(g, cover, joint, 0, 0.002, 0)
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
    mesh(g, endCap, drain, 0.269 * sign, 0.024, 0).scale.set(0.862, 0.481, 0.861)
    box(g, trim, 0.269 * sign, 0.026, 0, 0.017, 0.002, 0.042, true)
    for (let n = 0; n < 7; n++) {
      const theta = (sign * (n + 1) * Math.PI) / 8
      const block = box(
        g,
        rust,
        Math.cos(theta) * 0.273,
        0.022,
        Math.sin(theta) * 0.273,
        0.041,
        0.006,
        0.009,
      )
      block.rotation.y = -theta
    }
  }
}
const wheelStop = steel(0x303032, 0.04, 0.83)
const reflector = steel(0xdedcd3, 0.12, 0.51)
// The apron consists of dressed stone squares, with narrow open joints. Fit one
// high resolution patch per slab. The near edges carry wear and slight chips.
function apron(p: Parent) {
  const surface = new T.MeshStandardMaterial({
    map: scan('concrete_floor_worn_001', 4.21, 4.21),
    normalMap: scan('concrete_floor_worn_001_nor', 4.21, 4.21, true),
    roughnessMap: scan('white_plaster_02', 3, 2, true),
    roughness: 0.92,
    metalness: 0.02,
    vertexColors: true,
  })
  surface.normalScale.setScalar(0.416)
  const positions: number[] = [],
    uv: number[] = [],
    colors: number[] = [],
    faces: number[] = []
  const u = [0.002, 0.008, 0.031, 0.12, 0.28, 0.46, 0.625, 0.79, 0.887, 0.962, 0.993, 0.998]
  const w = 12.233 / 20,
    d = 2.476 / 4
  for (let row = 0; row < 4; row++)
    for (let column = 0; column < 20; column++) {
      const vStart = positions.length / 3,
        top = 0.00007 + random() * 0.0019
      const left = -6.1415 + column * w,
        near = -0.011 + row * d
      const sc = Math.floor(6 * random()),
        sr = Math.floor(6 * random())
      const irregularity = 0.91 + random() * 0.131
      for (let iz = 0; iz < u.length; iz++)
        for (let ix = 0; ix < u.length; ix++) {
          const tx = u[ix],
            tz = u[iz]
          const x = left + tx * w,
            z = near + tz * d
          const margin = Math.min(tx, 1 - tx, tz, 1 - tz)
          const lip = margin < 0.004
          const chip = lip && random() < 0.078 ? random() * 0.007 : 0
          const moisture =
            0.223 * Math.exp(-z * 2.78) + 0.054 * Math.cos(5 * x + z * 3) * Math.cos(3.37 * z + 5.3 * x)
          const dirt =
            (lip ? 0.536 : margin < 0.018 ? 0.82 : 1) * (1 - moisture - 0.118 * Math.pow(random(), 4))
          const variation = irregularity * dirt
          colors.push(3.31 * variation, 3.237 * variation, 3.088 * variation)
          positions.push(x, top - (lip ? 0.0051 : 0) - chip + 0.0013 * tx, z)
          uv.push((sc + 0.026 + 0.948 * tx) / 6, 1 - (sr + 0.024 + 0.948 * tz) / 6)
          if (ix && iz) {
            const k = vStart + iz * u.length + ix
            faces.push(k - u.length - 1, k - 1, k, k - u.length - 1, k, k - u.length)
          }
        }
    }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(positions, 3))
  g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  g.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  g.setIndex(faces)
  g.computeVertexNormals()
  mesh(p, g, surface).userData.noShadow = true
  box(p, joint, -0.025, -0.027, 1.227, 12.233, 0.043, 2.476)
  // Thin edge repair visible along the seam between the apron and the drive.
  for (let n = 0; n < 20; n++) {
    const x = -0.025 + (n - 9.5) * w
    box(p, curb, x, -0.034, 2.455, w - 0.004, 0.057, 0.067)
  }
}
// Vary the scan coordinates gradually across the carriageway. Subtle tire
// paths follow the service lane while cracks meander across parking bays.
function carriageway(p: Parent) {
  const paving = new T.MeshStandardMaterial({
    map: scan('asphalt_02'),
    normalMap: scan('asphalt_02_nor', 1, 1, true),
    roughness: 0.836,
    metalness: 0.017,
    vertexColors: true,
  })
  paving.userData.finish = 'asphalt'
  paving.normalScale.setScalar(0.375)
  const g = new T.PlaneGeometry(107, 40, 138, 65)
  const vertices = g.attributes.position,
    uv = g.attributes.uv
  const c: number[] = []
  for (let i = 0; i < vertices.count; i++) {
    const x = vertices.getX(i),
      z = 19 - vertices.getY(i)
    uv.setXY(
      i,
      (x + 0.277 * Math.sin(0.84 * z + 0.253 * x) + 0.34 * Math.cos(0.45 * x)) / 5.21,
      -(z + 0.218 * Math.sin(x * 0.64 + z * 0.413)) / 5.21,
    )
    const wear = 0.95 + random() * 0.105 - 0.12 * Math.sin(x * 0.685) * Math.cos(z * 0.461)
    c.push(wear * 1.19, wear * 1.169, wear * 1.157)
  }
  g.setAttribute('color', new T.Float32BufferAttribute(c, 3))
  const road = mesh(p, g, paving, 0, asphalt, 19)
  road.rotation.x = -Math.PI / 2
  road.userData.noShadow = true
  const path = new T.PlaneGeometry(52.31, 3.219, 126, 27)
  const paint = []
  for (let i = 0; i < path.attributes.position.count; i++) {
    const x = path.attributes.position.getX(i),
      z = path.attributes.position.getY(i)
    const track = Math.abs(z) - 0.778 + 0.058 * Math.sin(0.41 * x) + 0.054 * Math.cos(2.414 * x)
    const darkening =
      0.137 * Math.exp(-23 * track * track) + 0.22 * Math.exp(-3.72 * (1.62 - Math.abs(z)))
    const grit = random() * 0.066 + 0.038 * Math.sin(x * 3.11 + z * 0.235)
    const k = 1 - darkening - grit
    paint.push(k, k * 0.992, k * 0.973)
  }
  path.setAttribute('color', new T.Float32BufferAttribute(paint, 3))
  lane.vertexColors = true
  lane.color.setRGB(2.66, 2.637, 2.605)
  const strip = mesh(p, path, lane, 1.2, asphalt + 0.002, 4.016)
  strip.rotation.x = -Math.PI / 2
  strip.userData.noShadow = true
  box(p, joint, 1.2, asphalt + 0.0021, 5.586, 52.28, 0.002, 0.037)
  for (const i of [-19, -6.6, 4.639, 13.36, 22.41]) {
    box(p, joint, i, asphalt + 0.0026, 4.02, 0.015, 0.002, 3.19).rotation.y = 0.016
  }
  box(p, drain, 14.54, asphalt + 0.0039, 4.018, 0.194, 0.009, 3.18)
  for (let k = -32; k <= 32; k++)
    box(p, trim, 14.54, asphalt + 0.0089, 4.018 + k * 0.048, 0.149, 0.003, 0.024)
  floor(p, 35.384, 4.017, 16.058, 3.4, 'hangar_concrete_floor', 5, asphalt + 0.003)
}

export function pavement(p: Parent) {
  seed = 32168
  carriageway(p)
  apron(p)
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
