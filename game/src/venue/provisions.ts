import * as T from 'three'
import { box, mesh, steel, texture, type Parent } from '../geometry'

// Revolve a measured cross-section so the lip catches a narrow highlight. All
// copies share geometry, including the two ribs pressed into the bottle body.
function profile(points: number[][], segments = 20) {
  return new T.LatheGeometry(
    points.map(([r, y]) => new T.Vector2(r * 0.001, y * 0.001)),
    segments,
  )
}
const bottle = profile([
  [0, 1],
  [27, 0],
  [32, 3],
  [33, 9],
  [30, 16],
  [33, 20],
  [32, 25],
  [30, 27],
  [33, 31],
  [33, 38],
  [31, 41],
  [33, 45],
  [33, 53],
  [31, 56],
  [33, 59],
  [33, 125],
  [32, 128],
  [30, 132],
  [33, 136],
  [33, 148],
  [31, 155],
  [27, 161],
  [16, 175],
  [13, 183],
  [13, 185],
  [16, 186],
  [16, 188],
  [13, 190],
  [13, 195],
  [0, 195],
])
const clearPET = steel(0xb9d2d9, 0.48, 0.153)
const bottleCap = profile([
  [0, 190],
  [15, 190],
  [15, 192],
  [14, 193],
  [15.5, 194],
  [15.5, 205],
  [14, 206],
  [0, 206],
])
const label = new T.CylinderGeometry(0.03375, 0.03375, 0.064, 20, 1, true)
const spring = ['#155a96', '#b12729'].map(
  (color) =>
    new T.MeshStandardMaterial({
      map: texture(640, 192, (c) => {
        c.fillStyle = '#f8f9f4'
        c.fillRect(0, 0, 640, 192)
        c.fillStyle = color
        c.fillRect(0, 22, 640, 118)
        c.fillStyle = '#e4f1f5'
        c.font = 'bold 45px sans-serif'
        c.textAlign = 'center'
        c.fillText('天然矿泉水', 320, 93)
        c.font = '15px Arial'
        c.fillText('NATURAL MINERAL WATER', 320, 120)
        c.fillStyle = '#414c55'
        c.fillText('净含量   500 mL', 320, 165)
        for (const x of [38, 455]) {
          c.fillStyle = '#f4f8fb'
          c.fillRect(x, 39, 148, 83)
          c.fillStyle = '#243544'
          if (x === 38)
            for (let i = 0; i < 31; i++) c.fillRect(x + 6 + i * 4.4, 42, 1 + ((i * 17) % 3), 74)
          else for (let i = 0; i < 8; i++) c.fillRect(x + 6, 45 + i * 10, 97 + Math.sin(i) * 29, 3)
        }
      }),
      roughness: 0.43,
    }),
)
const caps = [steel(0x1b67a5, 0.05, 0.39), steel(0xc52f34, 0.02, 0.44)]
const cup = profile(
  [
    [0, 0],
    [30, 0],
    [31, 2],
    [32, 6],
    [31, 8],
    [42, 114],
    [44, 115],
    [44, 118],
    [0, 118],
  ],
  32,
)
const cuff = new T.CylinderGeometry(0.041, 0.034, 0.07, 32, 1, true)
const lid = profile(
  [
    [0, 115],
    [44, 115],
    [45.5, 116],
    [45.5, 120],
    [44, 122],
    [42, 122],
    [41, 128],
    [39, 131],
    [35, 131],
    [33, 129],
    [32, 124],
    [30, 124],
    [28, 126],
    [14, 126],
    [13, 124],
    [0, 124],
  ],
  40,
)
const dark = steel(0x17171b, 0, 0.34)
const opening = steel(0x09090a, 0, 0.8)
const sheet = steel(0xf3f0e8, 0.03, 0.72)
const print = ['#c7955e', '#e8e1d1', '#4a4641'].map(
  (col, i) =>
    new T.MeshStandardMaterial({
      roughness: 0.7,
      map: texture(768, 240, (c) => {
        c.fillStyle = col
        c.fillRect(0, 0, 768, 240)
        for (let x = 0; x < 768; x += 4) {
          c.fillStyle = x % 12 === 0 ? '#0000000f' : '#ffffff0a'
          c.fillRect(x, 0, 1.5, 240)
        }
        const color = i === 2 ? '#d6cab6' : '#242423'
        c.fillStyle = c.strokeStyle = color
        c.lineWidth = 3
        c.textAlign = 'center'
        c.font = 'bold 17px Arial'
        c.fillText('Q I N G D A O', 384, 55)
        c.font = 'bold 41px Georgia'
        c.fillText('COFFEE', 384, 133)
        c.font = '17px Arial'
        c.fillText('M O R N I N G    R O A S T', 384, 173)
        c.beginPath()
        c.moveTo(288, 77)
        c.lineTo(480, 77)
        c.stroke()
        c.fillStyle = '#f4f0e6'
        c.fillRect(47, 21, 162, 195)
        c.fillStyle = '#1b2431'
        c.font = 'bold 25px Arial'
        c.fillText('A 042', 128, 59)
        c.font = '17px Arial'
        c.fillText('美式咖啡 / 热', 128, 96)
        c.fillText('12 oz    × 1', 128, 125)
        c.fillText('12.19   09:45', 128, 158)
        for (let j = 0; j < 31; j++) c.fillRect(66 + j * 4, 170, (j % 3) + 1, 28)
      }),
    }),
)
const can = profile([
  [0, 0],
  [26, 0],
  [26, 3],
  [31, 8],
  [32, 12],
  [32, 113],
  [31, 118],
  [26, 124],
  [26, 126],
  [25, 127],
  [24, 125],
  [0, 125],
])
const sleeve = new T.CylinderGeometry(0.0322, 0.0322, 0.1, 20, 1, true)
const metal = steel(0xb3bcc4, 0.83, 0.3)
const canWrap = new T.MeshStandardMaterial({
  map: texture(640, 320, (c) => {
    c.fillStyle = '#863b2c'
    c.fillRect(0, 0, 640, 320)
    c.fillStyle = '#ffcf8c'
    c.beginPath()
    c.arc(310, 121, 90, 0, Math.PI * 2)
    c.fill()
    c.fillStyle = '#9c4738'
    c.font = 'bold 52px serif'
    c.textAlign = 'center'
    c.fillText('乌龙', 310, 138)
    c.fillStyle = '#ffeac8'
    c.font = 'bold 23px Arial'
    c.fillText('ROASTED OOLONG', 310, 247)
    c.font = '15px Arial'
    c.fillText('原叶茶     ·     330 mL', 310, 289)
    for (let j = 0; j < 24; j++) c.fillRect(476, 47 + j * 8, 108 + Math.cos(j * 17) * 30, 2)
  }),
  roughness: 0.28,
  metalness: 0.37,
})
export function drink(p: Parent, seed: number, hero: boolean) {
  p.rotation.y = Math.sin(seed * 8.43) * 1.49
  if (!hero && seed % 7 === 2) {
    mesh(p, can, metal)
    mesh(p, sleeve, canWrap, 0, 0.063, 0).rotation.y = Math.PI
    box(p, dark, 0, 0.1253, 0.009, 0.013, 0.0008, 0.015, true)
    box(p, metal, 0, 0.126, -0.003, 0.012, 0.0012, 0.019, true)
  } else if (!hero && seed % 2) {
    mesh(p, bottle, clearPET)
    const variety = seed % 6 === 1 ? 1 : 0
    mesh(p, label, spring[variety], 0, 0.093, 0).rotation.y = Math.PI
    mesh(p, bottleCap, caps[variety])
  } else {
    mesh(p, cup, sheet)
    mesh(p, cuff, print[hero ? 0 : seed % 3], 0, 0.057, 0).rotation.y = Math.PI
    mesh(p, lid, dark)
    box(p, opening, 0, 0.1314, 0.037, 0.014, 0.0012, 0.004, true)
    if (hero) p.rotation.y = -0.69
  }
}
