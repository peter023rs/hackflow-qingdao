import * as T from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { box, group, mesh, plane, steel, texture, type Parent } from '../geometry'
import { rod } from './architecture'
import { outdoorReflections, scan, shadow } from './materials'

// All lengths are in metres. Keep these separate from the moving leaves so
// the seals, strike plates and threshold remain fixed when the doors swing.
const gasket = steel(0x14161a, 0.012, 0.78)
const frame = steel(0x484a4e, 0.22, 0.49)
const bead = steel(0x484b4e, 0.47, 0.39)
const turned = steel(0x9c9da0, 0.83, 0.245)
const pull = steel(0x525356, 0.48, 0.29)
const edge = steel(0x6a6b6c, 0.66, 0.29)
const red = steel(0xdf1b32, 0.07, 0.57)
red.emissive.setRGB(0.107, 0.001, 0.003)
const granite = steel(0x28282a, 0.12, 0.224)
granite.normalMap = scan('granite_tile_04_nor', 2, 0.28, true)
granite.normalScale.setScalar(0.085)
const mill = scan('white_plaster_02', 12, 2, true)
for (const m of [frame, bead, pull, turned, edge, granite]) {
  m.roughnessMap = mill
  m.roughness *= 1.28
}
turned.userData.finish = 'Detail_nickel'
pull.userData.finish = 'Detail_nickel'
outdoorReflections(turned, pull, edge, bead, granite)
const barrel = new T.CylinderGeometry(1, 1, 1, 24)
const up = new T.Vector3(0, 1, 0)

function pin(p: Parent, m: T.Material, x: number, y: number, z: number, r: number, l: number) {
  const part = mesh(p, barrel, m, x, y, z)
  part.scale.set(r, l, r)
  return part
}
function fastener(p: Parent, x: number, y: number, z: number, face = 1) {
  rod(p, turned, x, y, z, 0.0045, 0.003).rotation.x = Math.PI / 2
  box(p, gasket, x, y, z + face * 0.0016, 0.0052, 0.0011, 0.0005).rotation.z = (x + y) * 1.9
}

export function doorFrame(p: Parent, glass: T.Material) {
  // Recessed fixed transom, silicone beads and the two stop profiles.
  for (const y of [2.404, 2.875]) {
    box(p, frame, 0, y, 0, 2.145, 0.124, 0.171)
    box(p, bead, 0, y + 0.05, 0.087, 2.09, 0.014, 0.016)
  }
  for (const y of [2.475, 2.805]) box(p, gasket, 0, y, 0, 1.972, 0.024, 0.042)
  plane(p, glass, 0, 2.64, 0, 2.036, 0.372)
  for (const side of [-1, 1]) {
    box(p, frame, side * 1.039, 1.487, 0, 0.094, 2.974, 0.17)
    box(p, bead, side * 1.011, 1.481, 0.086, 0.017, 2.94, 0.01)
    box(p, gasket, side * 1.079, 1.479, 0.087, 0.013, 2.957, 0.012)
    box(p, granite, side * 0.527, 0.0015, 0.054, 1.052, 0.016, 0.298)
    box(p, edge, side * 0.53, 0.008, 0.197, 1.052, 0.006, 0.011)
    box(p, gasket, side * 0.519, 0.01, 0.176, 1.029, 0.003, 0.002)
    box(p, turned, side * 0.957, 0.012, 0.009, 0.115, 0.005, 0.082, true)
    for (const dx of [-0.033, 0.033]) rod(p, gasket, side * 0.957 + dx, 0.015, 0.013, 0.004, 0.003)
    // Strike plates for the flush bolts.
    box(p, edge, side * 0.064, 0.011, 0.022, 0.081, 0.004, 0.049)
    rod(p, gasket, side * 0.064, 0.013, 0.022, 0.011, 0.002)
    for (const y of [0.314, 1.127, 2.074]) {
      box(p, frame, side * 1.025, y, 0.09, 0.062, 0.094, 0.016)
      for (const dy of [-0.028, 0.028]) fastener(p, side * 1.028, y + dy, 0.099)
    }
  }
}
export function doorLeaf(p: Parent, side: number, glass: T.Material) {
  // The outer and inner pulls are a single through-bolted assembly.
  const x = -side * 0.887
  for (const s of [-1, 1]) pin(p, gasket, x, 1.17 + s * 0.704, 0, 0.023, 0.084).rotation.x = Math.PI / 2
  for (const face of [-1, 1]) {
    pin(p, pull, x, 1.17, face * 0.108, 0.017, 1.767)
    for (const s of [-1, 1]) {
      const y = 1.17 + s * 0.704

      pin(p, frame, x, y, face * 0.042, 0.022, 0.014).rotation.x = Math.PI / 2
      pin(p, pull, x, y, face * 0.076, 0.012, 0.067).rotation.x = Math.PI / 2
      pin(p, bead, x, y, face * 0.106, 0.018, 0.039)
      pin(p, edge, x, 1.17 + s * 0.875, face * 0.108, 0.0171, 0.0014)
      pin(p, bead, x, 1.17 + s * 0.883, face * 0.108, 0.015, 0.002)
    }
    for (const f of [0.079, 0.921]) {
      box(p, gasket, -side * f, 1.18, face * 0.019, 0.012, 2.15, 0.011)
      box(p, bead, -side * f, 1.18, face * 0.038, 0.014, 2.177, 0.013)
    }
    for (const h of [0.096, 2.25]) {
      box(p, gasket, -side * 0.5, h, face * 0.018, 0.855, 0.016, 0.01)
      box(p, bead, -side * 0.5, h, face * 0.037, 0.843, 0.013, 0.012)
    }
  }
  plane(p, glass, -side * 0.5, 1.17, 0, 0.879, 2.177)
  for (const u of [0.04, 0.96]) {
    box(p, frame, -side * u, 1.177, 0, 0.073, 2.31, 0.083)
    box(p, bead, -side * (u - 0.0301), 1.177, 0.0415, 0.005, 2.298, 0.004)
  }
  for (const h of [0.058, 2.289]) box(p, frame, -side * 0.5, h, 0, 0.854, 0.08, 0.083)
  box(p, gasket, -side * 0.5, 0.018, 0, 0.97, 0.014, 0.037)
  box(p, gasket, -side * 0.9957, 1.176, 0, 0.0037, 2.303, 0.056)
  for (const h of [0.314, 1.127, 2.074]) {
    pin(p, bead, 0, h, 0.061, 0.014, 0.159)
    for (const s of [-1, 1]) {
      pin(p, edge, 0, h + s * 0.043, 0.061, 0.0141, 0.004)
      pin(p, frame, 0, h + s * 0.078, 0.061, 0.0145, 0.013)
      fastener(p, -side * 0.038, h + s * 0.024, 0.044)
    }
    box(p, frame, -side * 0.024, h, 0.048, 0.051, 0.079, 0.016)
  }
  // Small red tape on the active leaf and a recessed latch on the other.
  if (side > 0) box(p, red, -0.968, 1.139, 0.042, 0.048, 0.075, 0.002)
  else {
    pin(p, turned, 0.959, 0.978, 0.047, 0.014, 0.013).rotation.x = Math.PI / 2
    pin(p, bead, 0.959, 0.978, 0.053, 0.011, 0.002).rotation.x = Math.PI / 2
    box(p, gasket, 0.959, 0.978, 0.055, 0.002, 0.012, 0.001)
  }
  box(p, bead, -side * 0.216, 2.287, -0.061, 0.31, 0.061, 0.037, true)
  for (const u of [0.093, 0.342]) fastener(p, -side * u, 2.287, -0.081, -1)
  box(p, turned, -side * 0.274, 2.324, -0.094, 0.238, 0.012, 0.02)
  pin(p, gasket, -side * 0.166, 2.319, -0.097, 0.013, 0.031)
}

const pine = steel(0xffe7bd, 0.015, 0.62)
pine.map = scan('desk_ply', 0.11, 1.87)
pine.normalMap = scan('desk_ply_nor', 0.11, 1.87, true)
pine.normalScale.setScalar(0.16)
pine.emissive.setRGB(0.192, 0.117, 0.031)
const zinc = steel(0xa59878, 0.71, 0.37)
const plyEdge = steel(0xe1d3bb, 0.012, 0.65)
const weight = steel(0xc0bcaf, 0.02, 0.89)
weight.map = scan('concrete_wall_009', 0.48, 0.29)
weight.normalMap = scan('asphalt_02_nor', 0.52, 0.31, true)
weight.normalScale.setScalar(0.76)
const ballast = new RoundedBoxGeometry(0.393, 0.122, 0.201, 4, 0.024)
const points = ballast.attributes.position
for (let i = 0; i < points.count; i++) {
  const x = points.getX(i),
    y = points.getY(i),
    z = points.getZ(i)
  points.setXYZ(
    i,
    x + 0.0034 * Math.sin(123 * z + 64 * y),
    y + 0.0033 * Math.sin(153 * x - 103 * z),
    z + 0.0039 * Math.cos(136 * x + 217 * y),
  )
}
ballast.computeVertexNormals()

const eventSign = new T.MeshStandardMaterial({
  map: texture(1024, 1536, (c) => {
    // The close-up shows a portrait board, a muted horizon and a round arrow.
    const colors = c.createLinearGradient(0, 0, 0, 1536)
    for (const [n, hex] of [
      [0, '#293460'],
      [0.2, '#505c85'],
      [0.446, '#9aa1b2'],
      [0.58, '#f3ac6b'],
      [0.635, '#ce8858'],
      [0.68, '#735852'],
      [1, '#252331'],
    ] as const)
      colors.addColorStop(n, hex)
    c.fillStyle = colors
    c.fillRect(0, 0, 1024, 1536)
    let seed = 6571
    const random = () => {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
      return seed / 4294967296
    }
    for (let i = 0; i < 9000; i++) {
      const x = random() * 1024,
        y = 978 + random() * 563
      c.fillStyle = random() < 0.46 ? '#ccada732' : '#020d212b'
      c.fillRect(x, y, (2 + random() * 97) * ((y - 952) / 630 + 0.11), 0.7 + random() * 2)
    }
    c.save()
    c.translate(98, 141)
    c.scale(1.41, 1.41)
    c.fillStyle = '#fcfcf5'
    c.fill(new Path2D('M0 0V-32H10V-21H29V-32H53L45-24H37V-20H46L39-13H37V0H28V-13H10V0Z'))
    c.font = '600 36px Arial, sans-serif'
    c.fillText('HackFlows', 58, 0)
    c.restore()
    c.fillStyle = '#f7f5e9'
    c.font = '500 111px "PingFang SC", "Microsoft YaHei", sans-serif'
    c.fillText('千人厅入口.', 84, 496)
    c.font = '400 42px "PingFang SC", "Microsoft YaHei", sans-serif'
    c.fillText('请从右侧进入', 89, 625)
    c.fillText('沿灯带前往主会场', 89, 689)
    c.strokeStyle = '#fffcf3'
    c.lineCap = c.lineJoin = 'round'
    c.lineWidth = 31
    c.beginPath()
    c.moveTo(262, 1074)
    c.lineTo(782, 1074)
    c.moveTo(662, 957)
    c.lineTo(782, 1074)
    c.lineTo(662, 1198)
    c.stroke()
    c.textAlign = 'center'
    c.font = '600 48px "PingFang SC",sans-serif'
    c.fillText('↗ 由此进入', 514, 1336)
    c.font = '400 24px sans-serif'
    c.fillText('HACKFLOWS S1    /    2026.12.18 - 20    /    中国 · 青岛', 512, 1478)
  }),
  roughness: 0.52,
  metalness: 0.028,
  bumpMap: scan('white_plaster_02', 2, 1, true),
  bumpScale: 0.0008,
})
eventSign.map!.anisotropy = 8
eventSign.emissiveMap = eventSign.map
eventSign.emissive.setRGB(0.343, 0.347, 0.37)

function timber(p: Parent, a: T.Vector3, b: T.Vector3, w: number, d: number) {
  const leg = box(p, pine, 0, 0, 0, w, a.distanceTo(b), d)
  leg.position.lerpVectors(a, b, 0.5)
  leg.quaternion.setFromUnitVectors(up, b.clone().sub(a).normalize())
}
export function entranceEasel(parent: Parent) {
  const g = group(parent, -0.68, 0, 1.274)
  g.rotation.y = 0.41
  const rack = group(g, 0, 0, 0.136)
  rack.rotation.x = -0.194
  for (const s of [-1, 1]) {
    timber(rack, new T.Vector3(s * 0.215, 0.003, 0), new T.Vector3(s * 0.036, 1.34, 0), 0.033, 0.03)
    for (const [y, x] of [
      [0.322, 0.173],
      [0.675, 0.122],
      [1.262, 0.046],
    ]) {
      rod(rack, zinc, s * x, y, 0.022, 0.005, 0.012).rotation.x = Math.PI / 2
    }
    shadow(g, s * 0.215, 0.136, 0.123, 0.143)
  }
  timber(g, new T.Vector3(0, 0.004, -0.46), new T.Vector3(0, 1.256, -0.154), 0.032, 0.036)
  timber(rack, new T.Vector3(0, 0.298, -0.022), new T.Vector3(0, 1.523, -0.022), 0.036, 0.031)
  for (const [h, w] of [
    [0.331, 0.349],
    [0.681, 0.278],
  ]) {
    timber(rack, new T.Vector3(-w / 2, h, -0.004), new T.Vector3(w / 2, h, -0.004), 0.023, 0.033)
  }
  const width = 0.409,
    height = 0.634
  box(rack, plyEdge, 0, 1.043, 0.023, width, height, 0.011)
  plane(rack, eventSign, 0, 1.043, 0.029, width - 0.002, height - 0.002)
  for (const [y, w] of [
    [0.714, 0.527],
    [1.371, 0.219],
  ]) {
    timber(rack, new T.Vector3(-w / 2, y, 0.025), new T.Vector3(w / 2, y, 0.025), 0.021, 0.087)
    box(rack, pine, 0, y + (y > 1 ? 0.019 : -0.019), 0.013, 0.178, 0.023, 0.056, true)
    for (const k of [-0.055, 0.055]) pin(rack, zinc, k, y, 0.069, 0.005, 0.003).rotation.x = Math.PI / 2
  }
  mesh(g, ballast, weight, 0, 0.063, -0.148).rotation.y = 0.082
  pin(g, gasket, 0, 0.127, -0.148, 0.021, 0.002)
  shadow(g, 0, -0.148, 0.62, 0.392)
  shadow(g, 0, -0.46, 0.119, 0.139)
}
