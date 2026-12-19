import * as T from 'three'
import { box, group, mesh, plane, steel, type Parent, V } from '../geometry'
import { rod } from './architecture'
import { alloy, black, graphite, steelRed, trim, shadow, scan } from './materials'
import { drink } from './provisions'
import { print } from './graphics'

const paper = steel(0xe9e7de, 0.03, 0.67)
const folded = steel(0xf3f0df, 0.04, 0.48)
const ink = steel(0x202944, 0.07, 0.46)
const straps = [steel(0x39436a, 0.07, 0.63), steel(0xcb633d, 0.06, 0.61)]
const checkin = print('checkin', 512, 640, (c) => {
  c.fillStyle = '#f4f2ee'
  c.fillRect(0, 0, 512, 640)
  c.fillStyle = '#132242'
  c.fillRect(0, 0, 512, 238)
  c.fillStyle = '#e9f1ff'
  c.font = 'bold 32px Arial'
  c.fillText('HackFlows S1', 44, 69)
  c.font = '600 84px sans-serif'
  c.fillText('签到处', 40, 185)
  c.font = 'bold 36px Arial'
  c.fillStyle = '#203042'
  c.fillText('CHECK-IN', 43, 322)
  c.fillRect(45, 352, 422, 3)
  c.font = '500 26px sans-serif'
  c.fillText('领取胸牌  ·  参赛物料', 43, 414)
  c.font = 'bold 22px monospace'
  c.fillText('QINGDAO    2026.12.18 - 20', 44, 566)
})
const numbered = print('lanyard', 192, 280, (c) => {
  const g = c.createLinearGradient(0, 0, 0, 270)
  g.addColorStop(0, '#121a49')
  g.addColorStop(0.43, '#4063a0')
  g.addColorStop(0.75, '#edb36a')
  g.addColorStop(1, '#343341')
  c.fillStyle = g
  c.fillRect(0, 0, 192, 280)
  c.fillStyle = 'white'
  c.font = 'bold 22px Arial'
  c.fillText('HackFlows', 18, 54)
  c.font = 'bold 31px sans-serif'
  c.fillText('参赛者', 18, 123)
  c.font = 'bold 16px Arial'
  c.fillText('PARTICIPANT', 18, 148)
  c.fillStyle = '#fff9'
  c.fillRect(18, 196, 156, 42)
})
const roster = print('roster', 416, 576, (c) => {
  c.fillStyle = '#f7f7f3'
  c.fillRect(0, 0, 416, 576)
  c.fillStyle = '#192940'
  c.font = 'bold 22px Arial'
  c.fillText('HackFlows S1   /   签到表', 26, 44)
  c.lineWidth = 1
  c.strokeStyle = '#596779'
  for (let i = 0; i <= 17; i++) c.strokeRect(26, 72 + 26 * i, 364, 26)
  for (const x of [53, 186, 317]) c.strokeRect(x, 72, 1, 468)
  c.font = '10px monospace'
  for (let i = 1; i < 18; i++) c.fillText(String(i), 31, 90 + i * 26)
})
const kraft = steel(0xc89764, 0.04, 0.76)
kraft.bumpMap = scan('white_plaster_02', 1, 1, true)
kraft.bumpScale = 0.002
const boxLabel = print('dispatch', 380, 208, (c) => {
  c.fillStyle = '#eeeadf'
  c.fillRect(0, 0, 380, 208)
  c.fillStyle = '#191d1e'
  c.font = 'bold 34px Arial'
  c.fillText('HackFlows S1', 18, 46)
  c.font = 'bold 21px sans-serif'
  c.fillText('会务物料     /     青岛', 18, 81)
  for (let i = 0; i < 62; i++) c.fillRect(18 + i * 5.5, 103, 1 + ((i * 7) % 5), 65)
  c.font = '15px monospace'
  c.fillText('HF  2026   12   18', 18, 191)
})
function parcel(p: Parent) {
  for (const s of [-1, 1]) {
    box(p, kraft, 0, 0.088, s * 0.125, 0.321, 0.176, 0.005)
    box(p, kraft, 0.163 * s, 0.088, 0, 0.005, 0.176, 0.253)
    box(p, kraft, 0.187 * s, 0.194, 0, 0.005, 0.067, 0.238).rotation.z = -s * 0.81
    box(p, kraft, 0, 0.209, s * 0.158, 0.321, 0.102, 0.005).rotation.x = s * 0.79
  }
  plane(p, boxLabel, 0.009, 0.088, -0.129, 0.139, 0.075).rotation.y = Math.PI
  for (let j = 0; j < 12; j++) {
    const pass = group(p, -0.134 + j * 0.024, 0.117, 0.01)
    pass.rotation.z = 0.046 * Math.sin(j * 7.91)
    box(pass, paper, 0, 0, 0, 0.022, 0.14, 0.19)
    box(pass, ink, 0.004, 0.07, 0, 0.012, 0.002, 0.191)
  }
}
const cord = new T.TubeGeometry(
  new T.CatmullRomCurve3([
    new V(0, 0, 0),
    new V(-0.048, 0.001, -0.048),
    new V(-0.064, 0.003, -0.139),
    new V(-0.1, 0.004, -0.23),
    new V(-0.066, 0.002, -0.302),
    new V(0.009, 0.006, -0.31),
    new V(0.051, 0.006, -0.26),
    new V(-0.017, 0.003, -0.18),
    new V(0.021, 0.003, -0.063),
    new V(0, 0.001, 0),
  ]),
  42,
  0.0037,
  5,
)
export function registrationProps(parent: Parent, index: number) {
  const p = group(parent, 0, 0.75, 0)
  const boxPosition = group(p, -0.646, 0, 0.001)
  boxPosition.rotation.y = 0.08 * index - 0.1
  parcel(boxPosition)
  shadow(boxPosition, 0, 0, 0.67, 0.51).position.y = 0.001
  const forms = group(p, 0.448, 0, 0.023)
  forms.rotation.y = 0.1 - index * 0.066
  for (let j = 0; j < 4; j++)
    box(forms, paper, -0.002 * j, 0.002 + j * 0.003, 0.003 * j, 0.21, 0.003, 0.297).rotation.y = 0.02 * j
  plane(forms, roster, -0.006, 0.013, 0.009, 0.21, 0.297).rotation.set(-Math.PI / 2, 0, 0.066)
  const pen = group(forms, 0.056, 0.019, -0.014)
  pen.rotation.y = 0.21
  rod(pen, ink, 0, 0, 0, 0.0058, 0.153).rotation.x = Math.PI / 2
  rod(pen, alloy, 0, 0, -0.064, 0.0064, 0.018).rotation.x = Math.PI / 2
  if (index !== 1) {
    const sign = group(p, -0.24, 0, -0.119)
    sign.rotation.y = index === 2 ? -0.233 : 0.47
    box(sign, folded, 0, 0.004, 0.05, 0.205, 0.008, 0.14)
    box(sign, folded, 0, 0.136, 0.02, 0.201, 0.261, 0.006).rotation.x = 0.12
    plane(sign, checkin, 0, 0.136, 0.015, 0.195, 0.253).rotation.set(-0.12, Math.PI, 0, 'YXZ')
  }
  for (let j = 0; j < 5; j++) {
    const badge = group(p, -0.069 + j * 0.081, 0.003 + 0.004 * j, 0.135 - 0.048 * (j % 2))
    badge.rotation.y = 0.092 * Math.sin(index * 2 + j) - 0.202
    box(badge, paper, 0, 0.001, 0, 0.077, 0.002, 0.111)
    plane(badge, numbered, 0, 0.0026, 0, 0.076, 0.109).rotation.x = -Math.PI / 2
    mesh(badge, cord, straps[j % 2], 0, 0.004, -0.057)
    box(badge, alloy, 0, 0.004, -0.056, 0.015, 0.004, 0.018)
  }
  drink(group(p, 0.753, 0, index === 1 ? -0.052 : 0.037), index === 1 ? 4 : 13, false)
  if (index === 1 || index === 2)
    for (let n = 0; n < 3; n++) drink(group(p, -0.274 + n * 0.083, 0, 0.169), n === 0 ? 1 : 7, false)
  shadow(parent, 0, 0, 3.35, 1.4)
  shadow(parent, 0.47, 0.76, 1.17, 1.1)
}
const extinguisherLabel = print('fire', 184, 250, (c) => {
  c.fillStyle = '#f2e6d5'
  c.fillRect(0, 0, 184, 250)
  c.fillStyle = '#b3392a'
  c.fillRect(0, 0, 184, 50)
  c.fillStyle = '#fff'
  c.font = 'bold 23px sans-serif'
  c.fillText('干粉灭火器', 15, 33)
  c.fillStyle = '#24242a'
  for (let i = 0; i < 11; i++) c.fillRect(18, 76 + i * 13, 140 - (i % 3) * 17, 4)
})
export function fireSafety(p: Parent) {
  const cabinet = group(p, 3.04, 0, 20.91)
  box(cabinet, steelRed, 0, 0.019, 0, 0.248, 0.038, 0.43)
  for (let i = 0; i < 2; i++) {
    const g = group(cabinet, 0, 0.034, 0.107 - i * 0.214)
    g.rotation.y = -1.63 + i * 0.24
    rod(g, steelRed, 0, 0.224, 0, 0.081, 0.435)
    for (const [h, r] of [
      [0.445, 0.078],
      [0.457, 0.069],
      [0.47, 0.052],
      [0.48, 0.037],
    ])
      rod(g, steelRed, 0, h, 0, r, 0.015)
    rod(g, black, 0, 0.488, 0, 0.034, 0.054)
    rod(g, black, 0, 0.021, 0, 0.084, 0.042)
    box(g, black, 0.047, 0.525, 0, 0.166, 0.018, 0.036)
    box(g, steelRed, 0.047, 0.55, 0, 0.16, 0.013, 0.034).rotation.z = 0.131
    const handle = group(g, -0.09, 0, 0)
    rod(handle, black, 0, 0.341, 0, 0.012, 0.31).rotation.z = -0.062
    box(handle, black, 0.029, 0.498, 0, 0.074, 0.022, 0.022)
    plane(g, extinguisherLabel, 0, 0.273, 0.083, 0.085, 0.122)
  }
}
const grass = steel(0x416544, 0.015, 0.61)
const newLeaves = steel(0x647647, 0.01, 0.77)
newLeaves.side = T.DoubleSide
grass.side = T.DoubleSide
const blade = new T.PlaneGeometry(1, 1, 4, 12)
for (let j = 0; j < blade.attributes.position.count; j++) {
  const uv = blade.attributes.uv
  const x = uv.getX(j) - 0.5,
    y = uv.getY(j)
  blade.attributes.position.setXYZ(
    j,
    x * 0.087 * (0.13 + Math.sin(y * Math.PI) ** 0.6),
    y * 0.844,
    0.032 * x * x + 0.26 * y * y,
  )
}
blade.computeVertexNormals()
const pot = new T.CylinderGeometry(0.194, 0.149, 0.429, 24)
export function plant(p: Parent, x: number, z: number) {
  const g = group(p, x, 0, z)
  mesh(g, pot, graphite, 0, 0.215, 0)
  rod(g, trim, 0, 0.437, 0, 0.197, 0.029)
  rod(g, black, 0, 0.454, 0, 0.184, 0.019)
  for (let j = 0; j < 26; j++) {
    const a = j * 2.399
    const l = mesh(g, blade, j % 5 ? grass : newLeaves, 0.067 * Math.cos(a), 0.455, 0.067 * Math.sin(a))
    l.rotation.set(0.5 + 0.42 * Math.sin(j * 5.12), a, 0.089 * Math.cos(j * 3.84), 'YXZ')
    l.scale.y = 0.81 + 0.29 * Math.sin(j * 3.69)
  }
  shadow(g, 0, 0, 0.89, 0.84)
}
