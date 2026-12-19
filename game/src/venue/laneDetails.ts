import * as T from 'three'
import { box, group, mesh, plane, steel, texture, type Parent, V } from '../geometry'
import { rod } from './architecture'
import { scan } from './materials'
import { line } from './serviceLane'
import { tower, asphalt } from './forecourt'

const black = steel(0x212222, 0.08, 0.73)
const aqua = steel(0x329bae, 0.45, 0.32)
const pewter = steel(0x999a93, 0.74, 0.28)
const umber = steel(0x745341, 0.23, 0.61)
const earth = steel(0x61534a, 0.02, 0.84)
const blue = steel(0x465969, 0.32, 0.67)
const chipped = steel(0x87837c, 0.11, 0.83)
const rim = new T.TorusGeometry(0.301, 0.022, 8, 40)
const thin = new T.TorusGeometry(0.275, 0.009, 6, 40)
const pedal = new T.TorusGeometry(0.083, 0.008, 5, 19)
function cycle(parent: Parent, x: number, z: number, angle: number) {
  const b = group(parent, x, 0, z)
  b.rotation.set(0.13, angle, 0, 'YXZ')
  const y = 0.324
  for (const side of [-1, 1]) {
    const hub = side * 0.517
    mesh(b, rim, black, hub, y, 0)
    mesh(b, thin, pewter, hub, y, 0)
    rod(b, pewter, hub, y, 0, 0.032, 0.126).rotation.x = Math.PI / 2
    for (let j = 0; j < 22; j++) {
      const a = (j * Math.PI) / 11
      line(
        b,
        pewter,
        [hub, y, j % 2 ? 0.043 : -0.043],
        [hub + 0.268 * Math.cos(a), y + 0.268 * Math.sin(a), 0],
        0.0027,
      )
    }
    for (const d of [-1, 1])
      line(b, aqua, [hub, y, 0.054 * d], [side * 0.296, side > 0 ? 0.99 : 0.757, 0.026 * d], 0.014)
  }
  for (const d of [-1, 1]) {
    line(b, aqua, [-0.517, y, 0.053 * d], [0, 0.299, 0.014 * d], 0.012)
    line(b, pewter, [0.304, 1.043, 0.01], [0.252, 1.06, 0.216 * d], 0.012)
    line(b, black, [0.252, 1.06, 0.216 * d], [0.171, 1.06, 0.242 * d], 0.017)
    line(b, pewter, [0, 0.306, 0.078 * d], [0.104 * d, 0.318 + 0.093 * d, 0.077 * d], 0.011)
    box(b, black, 0.104 * d, 0.318 + 0.093 * d, 0.133 * d, 0.074, 0.02, 0.096, true)
    line(b, black, [0.392, 0.863, 0.128 * d], [0.63, 0.863, 0.167 * d], 0.009)
  }
  box(b, black, 0.508, 0.899, 0, 0.252, 0.17, 0.344, true)
  line(b, aqua, [0, 0.305, 0], [-0.222, 0.853, 0], 0.026)
  line(b, pewter, [-0.196, 0.801, 0], [-0.271, 0.957, 0], 0.014)
  box(b, black, -0.247, 0.957, 0, 0.202, 0.052, 0.16, true).rotation.z = -0.04
  line(b, aqua, [-0.119, 0.519, 0], [0.326, 0.856, 0], 0.036)
  line(b, aqua, [0.318, 0.858, 0], [0.305, 1.046, 0], 0.027)
  mesh(b, pedal, pewter, 0, 0.305, 0.069)
  for (const h of [0.274, 0.399]) line(b, black, [-0.517, y, 0.069], [0, h, 0.069], 0.005)
}
function wrappedStack(p: Parent) {
  const stand = group(p, 2.87, 0, 1.118)
  box(stand, blue, 0, 0.662, 0, 2.21, 1.31, 1.316, true)
  const vinyl = steel(0x3b554d, 0.097, 0.54)
  vinyl.userData.finish = 'tarp'
  vinyl.map = scan('white_plaster_02', 1.4, 0.86)
  vinyl.color.setRGB(0.157, 0.272, 0.217)
  vinyl.normalMap = scan('hangar_concrete_floor_nor', 3.142, 1.387, true)
  vinyl.normalScale.setScalar(0.294)
  vinyl.side = T.DoubleSide
  // Drape over a narrower top than the stack. The hem hangs unevenly on all sides.
  const w = 46,
    h = 31,
    points = [],
    uv = [],
    faces = []
  for (let row = 0; row <= h; row++)
    for (let col = 0; col <= w; col++) {
      const x = (col * 2) / w - 1,
        z = (row * 2) / h - 1
      const edge = Math.max(Math.abs(x), Math.abs(z))
      const drop = Math.pow(edge, 6.3),
        fold = Math.sin(x * 31 + z * 24) * Math.sin(z * 6 - 2 * x)
      const corner = Math.abs(x * z)
      const wrinkles = 0.041 * fold + 0.021 * Math.sin(19 * x - 41 * z)
      points.push(
        1.192 * (x + 0.065 * Math.sin(Math.PI * x)) + 0.084 * fold * drop,
        1.591 -
          0.067 * edge +
          wrinkles -
          drop * (0.846 + 0.36 * corner + 0.093 * Math.cos(13 * x + 7 * z)),
        0.708 * (z + 0.098 * Math.sin(Math.PI * z)) + 0.064 * drop * fold,
      )
      uv.push(x, z)
      if (row && col) {
        const t = row * (w + 1) + col
        faces.push(t - w - 2, t - 1, t, t - w - 2, t, t - w - 1)
      }
    }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(points, 3))
  g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  g.setIndex(faces)
  g.computeVertexNormals()
  mesh(stand, g, vinyl)
  for (const h of [0.326, 0.56]) box(stand, pewter, 0, h, 0.662, 2.14, 0.018, 0.014)
  for (const x of [-0.87, 0.84]) line(stand, umber, [x, 0.158, 0.725], [x, 1.51, 0.705], 0.011)
}
const poster = new T.MeshStandardMaterial({
  map: texture(512, 722, (c) => {
    const sunset = c.createLinearGradient(0, 0, 0, 722)
    sunset.addColorStop(0, '#173568')
    sunset.addColorStop(0.49, '#426da5')
    sunset.addColorStop(0.83, '#f3b570')
    sunset.addColorStop(1, '#97544a')
    c.fillStyle = sunset
    c.fillRect(0, 0, 512, 722)
    c.fillStyle = '#f6f4e4'
    c.font = 'bold 30px sans-serif'
    c.fillText('HackFlows  /  S1', 34, 64)
    c.font = 'bold 66px sans-serif'
    c.fillText('青岛 · 会场', 34, 328)
    c.font = '24px sans-serif'
    c.fillText('QINGDAO    2026.12.18 - 20', 36, 385)
    c.lineWidth = 12
    c.strokeStyle = '#fff'
    c.beginPath()
    c.moveTo(38, 605)
    c.lineTo(455, 605)
    c.moveTo(386, 535)
    c.lineTo(455, 605)
    c.lineTo(386, 675)
    c.stroke()
  }),
  roughness: 0.73,
})
const conduit = new T.CylinderGeometry(1, 1, 1, 10)
function cable(p: Parent, a: T.Vector3, b: T.Vector3, sag: number, radius: number, mat = black) {
  let prev = a
  for (let i = 1; i <= 12; i++) {
    const t = i / 12,
      next = a.clone().lerp(b, t)
    next.y -= sag * 4 * t * (1 - t)
    const m = mesh(p, conduit, mat)
    m.scale.set(radius, prev.distanceTo(next) * 1.018, radius)
    m.position.lerpVectors(prev, next, 0.5)
    m.quaternion.setFromUnitVectors(new V(0, 1, 0), next.clone().sub(prev).normalize())
    prev = next
  }
}
const slate = steel(0x636771, 0.36, 0.68)
const stencil = steel(0xbfa761, 0.02, 0.79)
function serviceDoor(p: Parent) {
  const side = group(p, -36.52, 0, 10.65)
  side.rotation.y = Math.PI / 2
  for (const x of [-4.5, -0.2, 4.06]) {
    box(side, black, x, 1.948, 0.04, 3.91, 3.93, 0.18)
    for (let i = 0; i < 35; i++) {
      box(side, x > 1 ? blue : slate, x, 0.028 + i * 0.109, 0.159, 3.819, 0.105, 0.094).rotation.x =
        -0.104
    }
    for (const s of [-1, 1]) {
      box(side, pewter, x + s * 1.904, 1.919, 0.245, 0.071, 3.839, 0.083)
      box(side, black, x + s * 1.846, 0.399, 0.244, 0.114, 0.829, 0.078)
      for (let i = 0; i < 3; i++)
        box(side, stencil, x + s * 1.846, 0.191 + 0.23 * i, 0.295, 0.126, 0.123, 0.026).rotation.z =
          -0.31
    }
    box(side, black, x, 4.02, 0.294, 4.036, 0.352, 0.582)
    if (x === -0.2) plane(side, poster, x - 0.26, 1.841, 0.225, 1.94, 2.741)
  }
  for (let i = 0; i < 4; i++) {
    const h = 4.77 + 0.144 * i
    line(side, slate, [-5.634, h, 0.39], [4.63, h, 0.39], 0.045)
  }
  for (let n = 0; n < 3; n++) {
    const x = 2.124 + n * 0.834
    box(side, umber, x, 0.652, 1.039, 0.761, 1.282, 0.966)
    for (const dx of [-0.23, 0.23]) box(side, black, x + dx, 0.64, 1.533, 0.047, 1.32, 0.02)
  }
}
function fallenLeaf() {
  // A curled ginkgo fan catches light on a few distinct folds.
  const g = new T.BufferGeometry(),
    v: number[] = [],
    colors: number[] = [],
    faces: number[] = []
  const steps = 12
  for (let i = 0; i <= steps; i++) {
    const a = 2.267 * (i / steps - 0.5)
    for (const r of [0.064, 0.57, 1]) {
      const edge = r === 1 ? 1 - 0.031 * (i % 2) - 0.204 * Number(i === steps / 2) : r
      v.push(
        Math.sin(a) * edge,
        r * (0.214 * Math.sin(a * 9.26) + a * a * 0.227),
        Math.cos(a) * edge - 0.43,
      )
      const tint = 0.71 + 0.32 * r - 0.121 * (i % 2)
      colors.push(tint, 0.94 * tint, 0.76 * tint)
    }
    if (!i) continue
    const n = i * 3
    faces.push(n - 3, n - 2, n, n - 2, n + 1, n, n - 2, n - 1, n + 1, n - 1, n + 2, n + 1)
  }
  g.setAttribute('position', new T.Float32BufferAttribute(v, 3))
  g.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  g.setIndex(faces)
  g.computeVertexNormals()
  return g
}
function gutters(p: Parent) {
  // Concentrate grit at the drains, joints and curb rather than covering every surface.
  let seed = 128
  const rand = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 4294967296
  }
  const fleck = new T.IcosahedronGeometry(1, 0)
  const fan = fallenLeaf()
  const ginkgo = steel(0xb38e52, 0.01, 0.93)
  ginkgo.side = T.DoubleSide
  ginkgo.vertexColors = true
  for (const [x, z] of [
    [-19.75, 2.49],
    [-7.28, 2.49],
    [6.6, 2.49],
    [18.8, 2.49],
    [11.647, 5.53],
    [-2.55, 5.55],
    [-3.48, 5.53],
    [4.372, 2.53],
    [-5.12, 2.53],
  ]) {
    for (let i = 0; i < 36; i++) {
      const leaf = i % 9 === 1
      const piece = mesh(
        p,
        leaf ? fan : fleck,
        leaf ? ginkgo : i % 2 ? earth : chipped,
        x + (rand() - 0.5) * 3.86,
        asphalt + 0.005,
        z + (z > 3 ? -1 : 1) * rand() ** 3 * 0.37,
      )
      const size = leaf ? 0.026 : 0.003 + rand() ** 2 * 0.013
      piece.scale.set(size * 1.327, leaf ? 0.012 : 0.004, size * 1.24)
      piece.rotation.set(0.06, rand() * 5, 0.029)
    }
  }
}
export function utilities(p: Parent) {
  const t = group(p, tower.face, 0, tower.center)
  t.rotation.y = -Math.PI * 0.5
  wrappedStack(t)
  cycle(t, -0.872, 1.621, 0.39)
  cycle(t, 1.348, 0.863, -0.91)
  cycle(p, -13.28, 1.283, -0.08)
  for (const x of [-3.79, 3.918]) {
    line(t, pewter, [x, 0.036, 0.125], [x, 12.88, 0.125], 0.056)
    for (let k = 0; k < 6; k++) box(t, slate, x, 1.32 + k * 2.09, 0.119, 0.147, 0.036, 0.181)
  }
  for (const y of [3.33, 6.924]) {
    box(t, black, 0, y - 0.164, 1.873, 0.374, 0.037, 0.255)
    box(t, pewter, 0, y - 0.206, 1.873, 0.313, 0.023, 0.205)
  }
  for (const x of [-20.91, -18.311, -16.35, -11.61, -6.32, 7.899, 11.784, 18.559]) {
    rod(p, pewter, x, 1.71, 0.146, 0.022, 3.42)
    box(p, slate, x, 0.842, 0.158, 0.136, 0.203, 0.093, true)
  }
  cable(p, new V(19.31, 5.62, 0.45), new V(19.31, 5.72, 8.97), 0.634, 0.017)
  cable(p, new V(19.34, 5.62, 0.45), new V(19.34, 5.72, 8.97), 0.496, 0.011)
  cable(p, new V(4.993, 3.401, 0.328), new V(7.864, 3.525, 0.942), 0.119, 0.011)
  for (const x of [19.97, 21.11]) line(p, black, [x, 4.195, 0.11], [x, 4.195, 9.217], 0.057)
  const shed = group(p, 24.55, 0, 22.26)
  box(shed, chipped, 0, 1.791, 0, 8.071, 3.634, 5.58)
  box(shed, slate, 0, 3.638, 0, 8.266, 0.122, 5.69)
  for (let i = 0; i < 41; i++) box(shed, pewter, -4.06, 1.78, -2.732 + 0.137 * i, 0.046, 3.579, 0.017)
  for (const x of [-3.63, -2.433, -1.223, 0, 1.244, 2.422, 3.634]) {
    box(shed, slate, x, 2.386, 2.811, 1.047, 1.11, 0.079)
    box(shed, blue, x, 2.386, 2.862, 0.989, 1.041, 0.026)
  }
  serviceDoor(p)
  gutters(p)
  p.traverse((o) => {
    if (o instanceof T.Mesh && !o.material.userData.finish) o.material.userData.finish = 'utility'
  })
}
