import * as T from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { box, group, mesh, plane, steel, texture, type Parent, V } from '../geometry'

const ink = steel(0x151b25, 0.12, 0.68)
const cream = steel(0xe8e7df, 0.06, 0.61)
const chrome = steel(0xb1b3b5, 0.83, 0.25)
const paper = steel(0xe6e3d8, 0, 0.88)
const amber = steel(0xe7ae46, 0, 0.76)
const halfPi = Math.PI / 2
type Point = [number, number, number]
function wire(points: Point[], radius: number) {
  return new T.TubeGeometry(
    new T.CatmullRomCurve3(points.map((p) => new V(...p))),
    points.length * 4,
    radius,
    5,
  )
}
const braided = wire(
  [
    [0.248, 0.006, 0.055],
    [0.286, 0.004, 0.055],
    [0.327, 0.0028, 0.047],
    [0.384, 0.0028, 0.003],
    [0.368, 0.0028, -0.057],
    [0.314, 0.0038, -0.103],
    [0.275, 0.018, -0.107],
    [0.246, 0.033, -0.096],
    [0.218, 0.053, -0.098],
  ],
  0.00245,
)
const loop = wire(
  [
    [0.248, 0.006, 0.055],
    [0.277, 0.005, 0.055],
    [0.292, 0.003, 0.023],
    [0.289, 0.007, -0.068],
    [0.344, 0.009, -0.091],
    [0.365, 0.004, -0.044],
    [0.324, 0.003, -0.021],
    [0.281, 0.003, -0.055],
    [0.26, 0.025, -0.097],
    [0.218, 0.053, -0.098],
  ],
  0.00232,
)
const feed = wire(
  [
    [0.069, 0.013, -0.099],
    [0.022, 0.012, -0.101],
    [-0.045, 0.005, -0.112],
    [-0.135, 0.003, -0.144],
    [-0.241, 0.003, -0.121],
    [-0.267, 0.006, -0.086],
    [-0.251, 0.007, -0.055],
    [-0.22, 0.003, -0.043],
  ],
  0.0036,
)
const plug = new RoundedBoxGeometry(0.045, 0.05, 0.044, 2, 0.0055)
const grommet = new T.CylinderGeometry(0.024, 0.024, 0.0023, 20)
const cordPlate = new RoundedBoxGeometry(0.172, 0.024, 0.057, 1, 0.005)
const pip = new T.MeshBasicMaterial({ color: 0x90f2ac })
export function charging(p: Parent, id: number, hero: boolean) {
  const lead = hero || id % 3 === 0 ? ink : cream
  mesh(p, grommet, ink, -0.219, 0.0015, -0.044)
  mesh(p, feed, cream)
  box(p, lead, 0.239, 0.006, 0.055, 0.02, 0.005, 0.011, true)
  mesh(p, id % 2 ? loop : braided, lead)
  mesh(p, cordPlate, cream, 0.151, 0.012, -0.099)
  mesh(p, plug, id % 3 === 1 ? ink : cream, 0.195, 0.049, -0.098)
  box(p, lead, 0.219, 0.053, -0.098, 0.012, 0.006, 0.01)
  box(p, pip, 0.185, 0.0743, -0.097, 0.005, 0.0004, 0.002)
  for (const x of [0.097, 0.141]) {
    for (const s of [-1, 1]) {
      box(p, ink, x + s * 0.006, 0.0241, -0.112, 0.0026, 0.0004, 0.009)
      box(p, ink, x + s * 0.008, 0.0241, -0.087, 0.0028, 0.0004, 0.009).rotation.y = s * 0.46
    }
    box(p, ink, x, 0.0241, -0.099, 0.003, 0.0004, 0.008)
  }
}
// A slack loop drops over the edge of the table, then bends towards the
// cable tray. Model it in desk space so chair spacing never affects the sag.
const drop = wire(
  [
    [-0.23, 0.006, 0.081],
    [-0.26, 0.005, 0.081],
    [-0.301, 0.0024, 0.114],
    [-0.322, 0.0024, 0.177],
    [-0.351, 0.0024, 0.253],
    [-0.351, 0.0024, 0.341],
    [-0.349, -0.002, 0.363],
    [-0.35, -0.037, 0.373],
    [-0.34, -0.259, 0.362],
    [-0.32, -0.441, 0.282],
    [-0.309, -0.49, 0.133],
    [-0.31, -0.41, 0.01],
    [-0.305, -0.219, -0.11],
  ],
  0.0027,
)
export function trailingCable(parent: Parent, p: Parent) {
  // The laptop is rotated and scaled. The free section stays at actual desk height.
  const port = new V(-0.23, 0.006, 0.081)
    .applyEuler(p.rotation)
    .multiplyScalar(p.scale.x)
    .add(p.position)
  const g = group(parent, port.x + 0.23, 0, 0)
  const plug = group(g, -0.23, port.y, port.z)
  box(plug, ink, -0.01, 0, 0, 0.024, 0.006, 0.012)
  box(g, ink, -0.248, 0.005, (port.z + 0.081) / 2, 0.005, 0.005, Math.abs(port.z - 0.081) + 0.006)
  mesh(g, drop, ink)
  box(g, ink, -0.301, -0.178, -0.111, 0.044, 0.11, 0.049, true)
}
const handout = new T.MeshStandardMaterial({
  roughness: 0.78,
  map: texture(768, 1056, (c) => {
    c.fillStyle = '#faf9f3'
    c.fillRect(0, 0, 768, 1056)
    c.fillStyle = '#20314f'
    c.fillRect(39, 40, 687, 156)
    c.fillStyle = '#eef8ff'
    c.font = 'bold 57px Arial'
    c.fillText('HackFlows S1', 68, 121)
    c.font = '23px monospace'
    c.fillText('QINGDAO   /   DEC 18 - 20', 72, 164)
    c.fillStyle = '#1a2740'
    c.font = 'bold 34px Arial'
    c.fillText('演示清单    /    DEMO CHECKLIST', 42, 268)
    c.font = '24px Arial'
    const rows = [
      'PROJECT    项目名称',
      '演示时间     03:00',
      '准备材料     Supporting documents',
      '设备连接     Audio / video',
      '路演提交     Presentation',
    ]
    rows.forEach((row, i) => {
      const y = 326 + i * 113
      c.fillStyle = '#1c344c'
      c.fillText(row, 48, y)
      c.fillStyle = '#d5d8db'
      c.fillRect(48, y + 73, 675, 2)
      c.strokeStyle = '#7f8ca1'
      c.lineWidth = 2
      c.strokeRect(679, y - 25, 28, 28)
      if (i < 3) {
        c.lineWidth = 5
        c.strokeStyle = '#23528a'
        c.beginPath()
        c.moveTo(675, y - 22)
        c.lineTo(692, y + 2)
        c.lineTo(726, y - 34)
        c.stroke()
      }
    })
    c.fillStyle = '#d48746'
    c.fillRect(47, 968, 678, 4)
    c.fillStyle = '#645448'
    c.font = '22px Arial'
    c.fillText('HACKFLOWS    /    2026     青岛', 48, 1007)
  }),
})
const badge = new T.MeshStandardMaterial({
  roughness: 0.39,
  map: texture(384, 516, (c) => {
    const gradient = c.createLinearGradient(0, 0, 0, 516)
    gradient.addColorStop(0, '#14244e')
    gradient.addColorStop(0.44, '#385886')
    gradient.addColorStop(0.77, '#e6ad67')
    gradient.addColorStop(1, '#795143')
    c.fillStyle = gradient
    c.fillRect(0, 0, 384, 516)
    c.fillStyle = 'white'
    c.font = 'bold 37px Arial'
    c.fillText('HackFlows S1', 34, 93)
    c.font = '22px monospace'
    c.fillText('QINGDAO  /  2026', 35, 132)
    c.font = 'bold 62px Arial'
    c.fillText('HACKER', 30, 297)
    c.font = '28px Arial'
    c.fillText('参 赛 选 手', 35, 345)
    for (let j = 0; j < 60; j++) c.fillRect(35 + j * 4, 414, j % 3 === 0 ? 3 : 1, 41)
  }),
})
const lanyard = wire(
  [
    [0.001, 0.003, 0.0],
    [-0.052, 0.004, -0.035],
    [-0.071, 0.004, -0.107],
    [-0.048, 0.004, -0.129],
    [-0.013, 0.004, -0.11],
    [0.012, 0.005, -0.077],
    [0.076, 0.004, -0.073],
    [0.054, 0.004, -0.022],
    [0.001, 0.003, 0],
  ],
  0.0046,
)
const mouseGeo = new T.SphereGeometry(1, 14, 9)
const mouseWheel = new T.CylinderGeometry(0.008, 0.008, 0.006, 12)
const pad = new RoundedBoxGeometry(0.186, 0.003, 0.204, 1, 0.0015)
const padArt = new T.MeshStandardMaterial({
  map: texture(410, 450, (c) => {
    c.fillStyle = '#293956'
    c.fillRect(0, 0, 410, 450)
    c.strokeStyle = '#477090'
    c.lineWidth = 1.1
    for (let j = 0; j < 27; j++) {
      c.beginPath()
      c.moveTo(0, j * 8 + 50)
      c.bezierCurveTo(172, 100 + j * 10, 105, 510 - j * 14, 410, 118 + j * 8)
      c.stroke()
    }
    c.fillStyle = '#eaebf4'
    c.font = 'bold 21px Arial'
    c.fillText('HackFlows', 260, 428)
  }),
  roughness: 0.92,
})
const lead = wire(
  [
    [0, 0.016, -0.045],
    [0, 0.007, -0.068],
    [0.012, 0.0024, -0.091],
    [0.043, 0.0024, -0.13],
    [0.035, 0.0024, -0.194],
    [-0.022, 0.0024, -0.216],
    [-0.072, 0.003, -0.191],
    [-0.101, 0.005, -0.154],
  ],
  0.0018,
)
export function mouse(g: Parent, id: number) {
  mesh(g, pad, ink, 0, 0.0017, 0)
  plane(g, padArt, 0, 0.00335, 0, 0.184, 0.202).rotation.x = -halfPi
  const body = group(g, 0.012, 0.0036, 0.003)
  body.rotation.y = ((id % 5) - 2) * 0.086
  mesh(body, mouseGeo, ink, 0, 0.009, 0).scale.set(0.033, 0.009, 0.054)
  mesh(body, mouseGeo, id % 2 ? cream : ink, 0, 0.015, 0.001).scale.set(0.032, 0.019, 0.053)
  box(body, ink, 0, 0.031, -0.021, 0.0016, 0.001, 0.036)
  mesh(body, mouseWheel, chrome, 0, 0.03, -0.019).rotation.z = halfPi
  if (id % 2) mesh(g, lead, ink)
}
export function papers(g: Parent, id: number, hero: boolean) {
  for (let i = 0; i < 3; i++) {
    const sheet = group(g, 0, 0.00052 + i * 0.00077, 0)
    sheet.rotation.y = (i - 1) * 0.047
    box(sheet, paper, 0, 0, 0, 0.162, 0.00064, 0.224)
    if (i === 2) plane(sheet, handout, 0, 0.00035, 0, 0.161, 0.222).rotation.x = -halfPi
  }
  if (hero || id % 3 === 0) {
    const tab = group(g, 0.051, 0.0035, 0.061)
    tab.rotation.y = -0.13
    box(tab, amber, 0, 0, 0, 0.066, 0.0015, 0.055)
    for (let j = 0; j < 3; j++)
      box(tab, ink, -0.004, 0.00087, -0.012 + j * 0.009, 0.039 - j * 0.004, 0.0001, 0.0007)
  }
}
export function pass(g: Parent) {
  mesh(g, lanyard, ink, 0, 0.001, -0.052)
  box(g, chrome, 0, 0.003, -0.053, 0.013, 0.005, 0.026)
  box(g, cream, 0, 0.0016, 0.009, 0.093, 0.0029, 0.117, true)
  plane(g, badge, 0, 0.0033, 0.009, 0.089, 0.113).rotation.x = -halfPi
}
const phoneBody = new RoundedBoxGeometry(0.078, 0.008, 0.153, 2, 0.0039)
const phoneGlass = new RoundedBoxGeometry(0.075, 0.002, 0.15, 2, 0.00095)
const mobile = new T.MeshStandardMaterial({
  map: texture(360, 720, (c) => {
    const g = c.createLinearGradient(40, 74, 230, 679)
    g.addColorStop(0, '#072136')
    g.addColorStop(0.5, '#165662')
    g.addColorStop(1, '#0e1420')
    c.fillStyle = g
    c.fillRect(0, 0, 360, 720)
    c.fillStyle = '#dae8ee'
    c.textAlign = 'center'
    c.font = '22px sans-serif'
    c.fillText('Saturday, December 19', 180, 119)
    c.font = '500 90px Arial'
    c.fillText('10:26', 180, 210)
    c.fillStyle = '#f3f1f7'
    c.fillRect(133, 687, 94, 5)
  }),
  metalness: 0.23,
  roughness: 0.19,
})
const lens = steel(0x080a13, 0.57, 0.13)
export function phone(g: Parent, on: boolean) {
  mesh(g, phoneBody, chrome, 0, 0.004, 0)
  mesh(g, phoneGlass, lens, 0, 0.008, 0)
  if (on) plane(g, mobile, 0, 0.0091, 0, 0.072, 0.145).rotation.x = -halfPi
  box(g, ink, 0, 0.00939, -0.064, 0.022, 0.0007, 0.005, true)
  box(g, chrome, -0.0394, 0.004, -0.014, 0.0015, 0.0024, 0.026)
}
const keyboardCable = wire(
  [
    [-0.1, 0.012, 0.096],
    [-0.14, 0.005, 0.068],
    [-0.237, 0.004, 0.071],
    [-0.292, 0.004, 0.055],
    [-0.294, 0.004, -0.016],
    [-0.228, 0.005, -0.082],
    [-0.097, 0.011, -0.075],
    [0.0, 0.146, -0.066],
  ],
  0.0024,
)
const supply = wire(
  [
    [-0.058, 0.19, -0.05],
    [-0.055, 0.123, -0.089],
    [-0.027, 0.064, -0.082],
    [0.046, 0.021, -0.101],
    [0.235, 0.004, -0.098],
    [0.298, 0.003, -0.14],
    [0.334, 0.0024, -0.143],
  ],
  0.0035,
)
export function monitorLeads(p: Parent) {
  mesh(p, keyboardCable, ink)
  mesh(p, supply, ink)
  mesh(p, grommet, ink, 0.334, 0.0015, -0.143)
}
