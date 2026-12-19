import * as T from 'three'
import { box, group, mesh, plane, steel, texture, type Parent } from '../geometry'
import { exit } from './graphics'
import { hall } from './layout'
import { black, graphite, paint, scan, seam, trim } from './materials'

const folded = steel(0xb8b6b1, 0.67, 0.35)
const silver = steel(0xdbd9cf, 0.82, 0.236)
const satin = steel(0xadaca4, 0.45, 0.39)
const anodized = steel(0x4c4a46, 0.48, 0.41)
const inset = steel(0x665f5d, 0.11, 0.57)
const lacquer = steel(0xd3cfc1, 0.081, 0.39)
const enamel = steel(0xd6d3ce, 0.073, 0.43)
const charcoal = steel(0x4b4948, 0.21, 0.51)
const gasket = steel(0x202124, 0.018, 0.83)
const brushed = scan('white_plaster_02', 0.81, 3.61, true)
const mounting = steel(0x76716c, 0.34, 0.51)
for (const m of [silver, folded, anodized, satin]) {
  m.roughnessMap = brushed
  m.roughness *= 1.47
}
for (const m of [lacquer, enamel, charcoal, inset]) {
  m.normalMap = scan('concrete_floor_worn_001_nor', 0.39, 1.18, true)
  m.normalScale.setScalar(0.023)
}
const cylinder = new T.CylinderGeometry(1, 1, 1, 16)
function stud(p: Parent, m: T.Material, x: number, y: number, z: number, r: number, h: number) {
  const s = mesh(p, cylinder, m, x, y, z)
  s.scale.set(r, h, r)
  return s
}
function washer(p: Parent, x: number, y: number, z: number, r = 0.006) {
  stud(p, folded, x, y, z, r, r * 0.416).rotation.x = Math.PI * 0.5
  box(p, gasket, x, y, z + r * 0.234, r * 1.21, r * 0.186, 0.00089).rotation.z = 0.321 * x - 13 * y
}
const glass = new T.MeshStandardMaterial({
  color: 0x9fafb6,
  metalness: 0.26,
  roughness: 0.146,
  transparent: true,
  opacity: 0.295,
  depthWrite: false,
})
glass.userData.finish = 'booth'
const porcelain = steel(0xc9c9c8, 0.02, 0.58)
porcelain.map = scan('white_plaster_02', 1.25, 1)
porcelain.emissive.setRGB(0.134, 0.15, 0.155)
const paper = steel(0xe1dfd7, 0.016, 0.724)
const daylight = new T.MeshBasicMaterial({ color: new T.Color(0.847, 0.968, 1.032) })
const half = hall.halfWidth,
  gate = hall.gate
const boothWidth = 2.44,
  sill = 1.004,
  lintel = 2.29
const mid = (sill + lintel) * 0.5
const openings = [-7.38, -4.56, 4.56, 7.38]
const aperture = boothWidth * 0.5
// Local +Z points into the hall. The glass has a real return and a room behind
// it so a walker sees furniture shift behind the window as the angle changes.
function controlBooth(p: Parent, x: number) {
  const c = group(p, x, 0, 0)
  const occupied = x > 0
  const high = x > 5 || x < -5
  const h = lintel - sill
  box(c, porcelain, 0, mid, -1.821, boothWidth + 0.12, h + 0.81, 0.097)
  box(c, porcelain, 0, lintel + 0.147, -0.993, boothWidth, 0.049, 1.69)
  box(c, anodized, 0, sill - 0.162, -0.96, boothWidth, 0.066, 1.672)
  for (const side of [-1, 1]) {
    box(c, porcelain, side * (aperture + 0.03), mid, -1.018, 0.063, h + 0.499, 1.705)
    box(c, satin, side * (aperture - 0.014), mid, -0.087, 0.035, h, 0.244)
    box(c, gasket, side * (aperture - 0.057), mid, -0.054, 0.016, h - 0.086, 0.043)
    box(c, folded, side * (aperture - 0.017), mid, 0.03, 0.067, h + 0.068, 0.026)
    box(c, silver, side * (aperture - 0.049), mid, 0.044, 0.006, h - 0.045, 0.009)
    for (const y of [sill + 0.094, lintel - 0.094]) washer(c, side * (aperture - 0.013), y, 0.044, 0.004)
    // Set some of the practicals further back. In the original footage only
    // a few white ceiling bars are visible above the equipment through the pane.
    const light = group(c, side * 0.494, lintel + 0.061, high ? -0.811 : -1.024)
    box(light, anodized, 0, 0.015, 0, 0.747, 0.066, 0.173)
    box(light, daylight, 0, -0.021, 0, 0.694, 0.009, 0.132)
  }
  for (const y of [sill, lintel]) {
    box(c, satin, 0, y, -0.079, boothWidth, 0.038, 0.256)
    box(c, gasket, 0, y + (y === sill ? 0.045 : -0.045), -0.052, boothWidth - 0.076, 0.018, 0.047)
    box(c, folded, 0, y, 0.03, boothWidth - 0.073, 0.076, 0.026)
    box(c, silver, 0, y + (y === sill ? 0.034 : -0.034), 0.041, boothWidth - 0.063, 0.009, 0.011)
  }
  box(c, folded, 0, sill + 0.029, 0.035, boothWidth + 0.064, 0.018, 0.079)
  box(c, seam, 0, sill - 0.042, 0.02, boothWidth + 0.041, 0.006, 0.019)
  plane(c, glass, 0, mid, -0.057, boothWidth - 0.053, h - 0.044)
  // Shallow production console, cable channels, binders and an equipment rack.
  box(c, lacquer, 0, 1.076, -0.762, 2.314, 0.046, 0.687)
  box(c, mounting, 0, 1.038, -0.432, 2.293, 0.051, 0.023)
  box(c, satin, 0, 1.371, -1.753, 2.421, 0.094, 0.047)
  for (let n = 0; n < 4; n++) {
    box(c, satin, -0.959 + n * 0.572, 1.386, -1.716, 0.106, 0.089, 0.031)
    for (const d of [-1, 1])
      box(c, graphite, -0.963 + n * 0.572 + d * 0.013, 1.396, -1.697, 0.009, 0.026, 0.004)
  }
  if (occupied) {
    const count = high ? 2 : 1
    for (let j = 0; j < count; j++) {
      const unit = group(c, high ? (j - 0.5) * 0.697 : 0.364, 1.12, -0.752)
      unit.rotation.y = j === 0 ? -0.089 : 0.117
      box(unit, graphite, 0, -0.009, 0, 0.242, 0.021, 0.179, true)
      box(unit, trim, 0, 0.103, -0.033, 0.052, 0.2, 0.053)
      box(unit, graphite, 0, 0.276, 0, 0.578, 0.341, 0.039, true).rotation.x = -0.061
      box(unit, trim, 0, 0.27, 0.021, 0.556, 0.318, 0.019, true).rotation.x = -0.061
      box(unit, anodized, 0, 0.172, 0.048, 0.025, 0.143, 0.023)
      for (let i = 0; i < 22; i++)
        box(unit, gasket, -0.184 + i * 0.017, 0.371, 0.028, 0.008, 0.031, 0.006)
      box(unit, satin, 0, 0.239, 0.048, 0.096, 0.042, 0.005)
      box(unit, black, 0.172, 0.02, -0.197, 0.411, 0.02, 0.116, true)
    }
    box(c, trim, -0.824, 1.219, -0.801, 0.362, 0.238, 0.416, true)
    for (let i = 0; i < 3; i++) {
      const y = 1.142 + 0.076 * i
      box(c, graphite, -0.824, y, -0.588, 0.342, 0.066, 0.026)
      for (let n = 0; n < 6; n++) box(c, black, -0.934 + 0.021 * n, y, -0.574, 0.008, 0.034, 0.004)
      stud(c, folded, -0.723, y, -0.569, 0.017, 0.023).rotation.x = Math.PI / 2
    }
  }
  const stack = group(c, occupied ? 0.896 : -0.691, 1.108, -0.685)
  stack.rotation.y = x * 0.135
  for (let i = 0; i < 4; i++) {
    box(stack, i % 2 ? paper : mounting, 0, 0.016 * i, 0, 0.295, 0.014, 0.218).rotation.y = 0.031 * i
  }
  for (let n = 0; n < (high ? 4 : 2); n++) {
    const file = group(c, occupied ? 0.906 + n * 0.043 : 0.65 + n * 0.057, 1.246, -0.947)
    box(file, n % 2 ? paper : satin, 0, 0, 0, 0.047, 0.29, 0.236)
    box(file, n % 2 ? anodized : graphite, 0, 0.035, 0.122, 0.015, 0.106, 0.004)
  }
}
const evacuation = new T.MeshBasicMaterial({
  map: texture(256, 110, (c) => {
    c.fillStyle = '#093626'
    c.fillRect(0, 0, 256, 110)
    c.fillStyle = '#8bffbf'
    c.fillRect(110, 11, 10, 83)
    c.fillRect(39, 11, 74, 9)
    c.fillRect(39, 11, 9, 83)
    c.beginPath()
    c.arc(76, 33, 8, 0, Math.PI * 2)
    c.fill()
    c.lineWidth = 8
    c.strokeStyle = '#8bffbf'
    c.lineCap = 'round'
    c.lineJoin = 'round'
    const path = new Path2D(
      'M92 57 L76 44 L66 61 L55 59 M76 46 L78 69 L67 88 M78 68 L100 72 L103 87 M216 54 L143 54 M170 27 L143 54 L170 80',
    )
    c.stroke(path)
  }),
})
function marker(p: Parent, x: number, y: number, z: number) {
  box(p, graphite, x, y, z, 0.338, 0.155, 0.037)
  box(p, folded, x, y, z + 0.017, 0.321, 0.147, 0.012)
  plane(p, evacuation, x, y, z + 0.024, 0.295, 0.129)
}
function doorCloser(p: Parent, x: number, y: number, z: number, hand: number) {
  const top = group(p, x, y, z)
  box(top, satin, 0, 0, 0, 0.254, 0.056, 0.049, true)
  stud(top, anodized, hand * 0.068, 0.032, 0, 0.012, 0.042)
  box(top, anodized, hand * 0.105, 0.058, 0.028, 0.227, 0.014, 0.016).rotation.y = hand * 0.386
  box(top, silver, -hand * 0.066, 0.066, 0.011, 0.298, 0.012, 0.021).rotation.y = -hand * 0.173
  for (const s of [-1, 1]) washer(top, s * 0.095, 0, 0.026)
}
function serviceDoor(parent: Parent, x: number, width: number, dark = false) {
  const p = group(parent, x, 0, 0.037)
  const skin = dark ? charcoal : lacquer
  const double = width > 1
  box(p, gasket, 0, 1.131, 0.009, width + 0.074, 2.262, 0.055)
  for (const side of [-1, 1]) {
    box(p, folded, side * (width / 2 + 0.026), 1.154, 0.043, 0.063, 2.307, 0.066)
    box(p, silver, side * (width / 2 + 0.048), 1.154, 0.078, 0.013, 2.31, 0.01)
    for (const y of [0.219, 1.15, 2.016]) {
      stud(p, folded, side * (width / 2 - 0.004), y, 0.079, 0.011, 0.114)
      for (const h of [-0.032, 0.032])
        stud(p, silver, side * (width / 2 - 0.004), y + h, 0.079, 0.0119, 0.007)
    }
  }
  box(p, folded, 0, 2.277, 0.043, width + 0.119, 0.065, 0.066)
  for (const side of double ? [-1, 1] : [1]) {
    const doorW = double ? width / 2 : width
    const cx = double ? (side * width) / 4 : 0
    box(p, skin, cx, 1.122, 0.049, doorW - 0.012, 2.222, 0.041)
    box(p, folded, cx, 0.079, 0.072, doorW - 0.028, 0.112, 0.006)
    doorCloser(p, cx + side * (doorW / 2 - 0.193), 2.18, 0.096, -side)
    const handle = cx - side * (doorW / 2 - 0.094)
    stud(p, anodized, handle, 1.027, 0.082, 0.033, 0.021).rotation.x = Math.PI / 2
    stud(p, silver, handle, 1.027, 0.109, 0.012, 0.051).rotation.x = Math.PI / 2
    stud(p, satin, handle + side * 0.068, 1.027, 0.136, 0.012, 0.143).rotation.z = Math.PI / 2
    stud(p, folded, handle, 0.949, 0.077, 0.019, 0.021).rotation.x = Math.PI / 2
    box(p, gasket, handle, 0.949, 0.089, 0.002, 0.015, 0.001)
  }
  if (dark || double) {
    box(p, graphite, 0, 2.497, 0.087, 0.383, 0.154, 0.052)
    plane(p, exit, 0, 2.497, 0.115, 0.359, 0.128)
  }
}
// The rounded reveal leans forward slightly at the head. Make one continuous
// extrusion so the corners remain smooth all the way down to the floor.
function arch(parent: Parent, x: number, open: boolean) {
  const g = group(parent, x, 0, 0)
  const halfOpening = open ? gate : 0.926
  const header = open ? 2.692 : 2.724
  function profile(
    outer: number,
    top: number,
    r: number,
    inside: number,
    insideH: number,
    ir: number,
    depth: number,
    projection: number,
    m: T.Material,
  ) {
    const s = new T.Shape()
    s.moveTo(-outer, 0)
    s.lineTo(-outer, top - r)
    s.quadraticCurveTo(-outer, top, -outer + r, top)
    s.lineTo(outer - r, top)
    s.quadraticCurveTo(outer, top, outer, top - r)
    s.lineTo(outer, 0)
    s.lineTo(inside, 0)
    s.lineTo(inside, insideH - ir)
    s.quadraticCurveTo(inside, insideH, inside - ir, insideH)
    s.lineTo(-inside + ir, insideH)
    s.quadraticCurveTo(-inside, insideH, -inside, insideH - ir)
    s.lineTo(-inside, 0)
    s.closePath()
    const geo = new T.ExtrudeGeometry(s, {
      depth,
      curveSegments: 18,
      bevelEnabled: true,
      bevelThickness: 0.004,
      bevelSize: 0.004,
      bevelSegments: 2,
    })
    const v = geo.getAttribute('position')
    for (let i = 0; i < v.count; i++) v.setZ(i, v.getZ(i) + projection + v.getY(i) * 0.043)
    geo.computeVertexNormals()
    mesh(g, geo, m)
  }
  profile(2.111, 3.548, 0.598, halfOpening, header, 0.108, 0.194, -0.032, charcoal)
  profile(2.162, 3.608, 0.65, 2.067, 3.503, 0.564, 0.257, -0.025, folded)
  profile(2.079, 3.517, 0.57, 2.069, 3.505, 0.564, 0.03, 0.202, silver)
  profile(halfOpening + 0.059, header + 0.064, 0.163, halfOpening, header, 0.108, 0.061, 0.119, anodized)
  for (const side of [-1, 1]) {
    const w = 2.064 - halfOpening - 0.059
    box(g, anodized, side * (halfOpening + 0.055 + w / 2), 0.073, 0.17, w, 0.146, 0.026)
    const gap = box(g, gasket, side * (halfOpening + 0.055 + w / 2), 1.802, 0.239, w, 0.007, 0.011)
    gap.rotation.x = 0.043
  }
  if (open) {
    const y = 3.023
    box(g, graphite, 0, y, 0.308, 0.481, 0.196, 0.057)
    plane(g, exit, 0, y, 0.338, 0.451, 0.163)
    box(g, inset, 0, 2.704, -0.151, gate * 2, 0.023, 0.737)
    for (const s of [-1, 1]) {
      box(g, anodized, s * (gate - 0.02), 1.341, -0.127, 0.051, 2.681, 0.544)
      box(g, folded, s * (gate - 0.048), 1.341, 0.078, 0.007, 2.635, 0.165)
      box(g, satin, s * (gate - 0.048), 0.117, -0.062, 0.011, 0.229, 0.478)
      stud(g, black, s * 0.835, 2.684, 0.043, 0.069, 0.012)
      stud(g, daylight, s * 0.835, 2.676, 0.043, 0.045, 0.009)
    }
  } else {
    box(g, inset, 0, 1.374, 0.021, 1.889, 2.749, 0.033)
    serviceDoor(g, 0, 1.79, true)
  }
}
const acoustic = steel(0xd7d5d1, 0.036, 0.728)
acoustic.map = texture(512, 512, (c) => {
  c.fillStyle = '#f7f7f7'
  c.fillRect(0, 0, 512, 512)
  // Fine perforated acoustic panels, visible close to the wall.
  for (let iy = 0; iy < 64; iy++)
    for (let ix = 0; ix < 64; ix++) {
      c.fillStyle = (ix + iy) % 3 ? '#a3a1a0' : '#9f9c99'
      c.beginPath()
      c.arc(ix * 8 + 4, iy * 8 + 4, 1.23, 0, Math.PI * 2)
      c.fill()
    }
})
acoustic.map.wrapS = acoustic.map.wrapT = T.RepeatWrapping
acoustic.map.anisotropy = 8
acoustic.normalMap = scan('concrete_floor_worn_001_nor', 0.19, 0.19, true)
acoustic.normalScale.setScalar(0.027)

export function controlWall(parent: Parent) {
  const rear = group(parent, 0, 0, hall.entry)
  rear.rotation.y = Math.PI
  const vertices: number[] = [],
    uv: number[] = [],
    indices: number[] = []
  function skin(a: number, b: number, low: number, high: number) {
    if (b <= a) return
    box(rear, paint, (a + b) * 0.5, (low + high) * 0.5, -0.112, b - a, high - low, 0.22)
    const i = vertices.length / 3
    vertices.push(a, low, 0, b, low, 0, b, high, 0, a, high, 0)
    uv.push(
      a / 0.556,
      low / 0.556,
      b / 0.556,
      low / 0.556,
      b / 0.556,
      high / 0.556,
      a / 0.556,
      high / 0.556,
    )
    indices.push(i, i + 1, i + 2, i, i + 2, i + 3)
  }
  skin(-gate, gate, 2.7, 6.16)
  for (const side of [-1, 1]) {
    let a = side < 0 ? -half : gate
    for (const x of openings) {
      if (Math.sign(x) !== side) continue
      const b = x - aperture
      skin(a, b, 0, 6.16)
      skin(b, x + aperture, 0, sill)
      skin(b, x + aperture, lintel, 6.16)
      a = x + aperture
      controlBooth(rear, x)
    }
    skin(a, side < 0 ? -gate : half, 0, 6.16)
    const width = half - gate
    box(rear, satin, side * (half - width / 2), 0.103, 0.012, width, 0.206, 0.023)
    box(rear, folded, side * (half - width / 2), 0.209, 0.016, width, 0.008, 0.029)
    for (let i = 1; i <= 9; i++) {
      const x = (1.251 + i * 1.29) * side
      const glazed = openings.some((v) => Math.abs(v - x) < aperture)
      const seg = (a: number, b: number) => {
        box(rear, mounting, x, (a + b) / 2, 0.0017, 0.007, b - a, 0.003)
        box(rear, enamel, x + 0.005, (a + b) / 2, 0.0022, 0.004, b - a, 0.003)
      }
      if (glazed) {
        seg(0.212, sill)
        seg(lintel, 5.612)
      } else seg(0.212, 5.612)
    }
    serviceDoor(rear, side * 2.717, 0.891)
    marker(rear, side * 3.637, 0.454, 0.01)
    marker(rear, side * 8.296, 0.454, 0.01)
    for (const x of [4.14, 7.764]) {
      box(rear, porcelain, side * x, 2.644, 0.029, 0.13, 0.172, 0.055, true)
      for (const y of [2.588, 2.695]) washer(rear, side * x, y, 0.059, 0.004)
    }
    box(rear, gasket, side * 7.62, 5.274, 0.055, 12.68, 0.017, 0.104)
  }
  const surface = new T.BufferGeometry()
  surface.setAttribute('position', new T.Float32BufferAttribute(vertices, 3))
  surface.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  surface.setIndex(indices)
  surface.computeVertexNormals()
  mesh(rear, surface, acoustic)
  arch(rear, 0, true)
  arch(rear, -10.7, false)
  serviceDoor(rear, 10.7, 1.168)
}

// The repeated column jackets have folded edges. The camera brackets, cable
// returns and small access plates are attached to the north and south faces.
const ceramic = steel(0xd8d6ce, 0.051, 0.413)
const optic = steel(0x152429, 0.37, 0.127)
const iris = steel(0x101417, 0.13, 0.203)
const bell = new T.SphereGeometry(1, 20, 12, 0, Math.PI * 2, Math.PI * 0.5, Math.PI * 0.5)
const rubber = steel(0x343537, 0.009, 0.878)
function bracket(parent: Parent, side: number) {
  const b = group(parent, side * 0.441, 3.771, 0)
  b.rotation.y = side * Math.PI * 0.5
  box(b, ceramic, 0, 0, 0, 0.141, 0.163, 0.052, true)
  for (const x of [-0.054, 0.054]) for (const y of [-0.061, 0.061]) washer(b, x, y, 0.027, 0.0049)
  box(b, ceramic, 0, 0.032, 0.096, 0.066, 0.045, 0.171, true)
  stud(b, ceramic, 0, 0.013, 0.187, 0.043, 0.073)
  stud(b, enamel, 0, -0.027, 0.187, 0.084, 0.061)
  stud(b, anodized, 0, -0.06, 0.187, 0.081, 0.009)
  mesh(b, bell, optic, 0, -0.064, 0.188).scale.set(0.075, 0.068, 0.075)
  const sensor = group(b, 0, -0.092, 0.235)
  sensor.rotation.x = 0.491
  stud(sensor, iris, 0, 0, 0.016, 0.022, 0.014).rotation.x = Math.PI / 2
  stud(sensor, optic, 0, 0, 0.024, 0.016, 0.003).rotation.x = Math.PI / 2
}
function wallSocket(parent: Parent, x: number, y: number, z: number, angle: number) {
  const assembly = group(parent, x, y, z)
  assembly.rotation.y = angle
  box(assembly, satin, 0, 0, 0, 0.211, 0.114, 0.012, true)
  for (const sign of [-1, 1]) {
    const center = 0.047 * sign
    box(assembly, enamel, center, 0, 0.009, 0.089, 0.089, 0.009, true)
    for (const s of [-1, 1]) {
      box(assembly, rubber, center + s * 0.009, 0.02, 0.015, 0.0035, 0.009, 0.004)
      box(assembly, rubber, center + s * 0.01, -0.018, 0.015, 0.0035, 0.011, 0.004).rotation.z =
        -s * 0.51
    }
    box(assembly, rubber, center, -0.002, 0.015, 0.003, 0.011, 0.004)
  }
}
export function columnDetails(p: Parent, side: number, front: boolean) {
  for (const a of [-1, 1]) {
    for (const b of [-1, 1]) {
      box(p, folded, 0.435 * a, 2.781, 0.467 * b, 0.004, 5.19, 0.013)
      box(p, satin, 0.431 * a, 2.781, 0.471 * b, 0.011, 5.19, 0.003)
    }
    const wall = group(p, 0, 0, a * 0.473)
    if (a < 0) wall.rotation.y = Math.PI
    box(wall, anodized, 0, 0.18, 0, 0.881, 0.009, 0.011)
    box(wall, folded, 0, 0.068, 0.008, 0.23, 0.091, 0.012)
    for (const u of [-1, 1]) washer(wall, u * 0.089, 0.068, 0.015, 0.004)
    box(wall, satin, -0.319, 2.794, 0.001, 0.011, 5.202, 0.005)
    for (const h of [1.197, 2.611, 4.066]) washer(wall, -0.333, h, 0.005, 0.0045)
  }
  wallSocket(p, 0, 0.318, side * 0.475, ((1 - side) * Math.PI) / 2)
  const conduit = group(p, -side * 0.443, 0, -0.192)
  conduit.rotation.y = (-side * Math.PI) / 2
  box(conduit, ceramic, 0.091, 4.146, 0.006, 0.023, 2.708, 0.014)
  box(conduit, ceramic, 0.091, 2.86, 0.014, 0.152, 0.199, 0.032, true)
  for (const h of [2.79, 2.93]) washer(conduit, 0.091, h, 0.035, 0.004)
  if (front) bracket(p, -side)
  // Mounting yoke and cable loop on the back of the foldback speaker.
  box(p, trim, 0, 3.31, 0.534, 0.191, 0.218, 0.144, true)
  for (const k of [-1, 1]) {
    box(p, black, k * 0.159, 3.212, 0.547, 0.021, 0.289, 0.195)
    stud(p, seam, k * 0.174, 3.212, 0.596, 0.019, 0.015).rotation.z = Math.PI / 2
  }
  stud(p, black, 0, 3.789, 0.487, 0.007, 0.961)
}
const outlet = new T.TorusGeometry(0.166, 0.011, 6, 36)
function diffuser(g: Parent, x: number, z: number) {
  const f = group(g, x, hall.height + 0.135, z)
  stud(f, graphite, 0, 0.066, 0, 0.216, 0.137)
  stud(f, trim, 0, -0.004, 0, 0.19, 0.02)
  mesh(f, outlet, mounting, 0, -0.016, 0).rotation.x = Math.PI / 2
  for (let n = -4; n <= 4; n++) {
    const w = 2 * Math.sqrt(0.154 ** 2 - (n * 0.034) ** 2)
    box(f, anodized, n * 0.034, -0.024, 0, 0.013, 0.024, w).rotation.z = 0.286
  }
  stud(f, mounting, 0, -0.039, 0, 0.043, 0.016)
}
function hangSign(root: Parent, x: number, z: number, yaw: number) {
  const p = group(root, x, hall.height - 0.214, z)
  p.rotation.y = yaw
  box(p, graphite, 0, 0, 0, 0.46, 0.177, 0.061, true)
  for (const s of [-1, 1]) {
    plane(p, exit, 0, 0, s * 0.033, 0.409, 0.156).rotation.y = s < 0 ? Math.PI : 0
    stud(p, seam, s * 0.158, 0.358, 0, 0.005, 0.547)
  }
}
export function technicalCeiling(p: Parent) {
  const h = hall.height
  for (const side of [-1, 1]) {
    const gutter = group(p, side * 6.994, h - 0.088, 14.533)
    box(gutter, graphite, 0, 0, 0, 13.977, 0.18, 0.338)
    for (const height of [-0.145, -0.251]) {
      stud(gutter, anodized, 0, height, 0.115, 0.022, 13.866).rotation.z = Math.PI / 2
      for (let i = -5; i <= 5; i++) {
        stud(gutter, folded, i * 1.24, height, 0.115, 0.027, 0.061).rotation.z = Math.PI / 2
        box(gutter, ceilingClip, i * 1.24, -0.154, 0.124, 0.025, 0.236, 0.019)
      }
    }
    for (let i = -14; i <= 14; i++) {
      const dx = i * 0.46
      box(gutter, trim, dx, -0.107, -0.029, 0.409, 0.034, 0.22)
      for (const z of [-0.099, -0.051, -0.003, 0.045])
        box(gutter, mounting, dx, -0.13, z, 0.39, 0.011, 0.015)
    }
    for (const z of [-8.885, -1.417, 6.085, 11.111]) diffuser(p, side * 6.307, z)
    hangSign(p, side * 10.536, 12.04, Math.PI * 0.5)
    for (const x of [4.694, 8.621]) {
      const bracket = group(p, side * x, h - 0.217, 14.787)
      box(bracket, trim, 0, 0, 0, 1.18, 0.439, 0.254)
      box(bracket, graphite, 0, 0.019, -0.141, 1.095, 0.363, 0.046)
      for (let n = -5; n <= 5; n++)
        box(bracket, ceilingClip, 0, n * 0.031, -0.167, 1.08, 0.013, 0.029).rotation.x = -0.38
      for (const d of [-1, 1]) box(bracket, anodized, 0.526 * d, 0, -0.179, 0.013, 0.414, 0.039)
    }
  }
  for (const z of [-11.5, -6.5, -1.5, 3.5, 8.5, 13.5]) {
    for (const x of [-12, -8, -4, 0, 4, 8, 12]) {
      for (const side of [-1, 1]) {
        box(p, anodized, x, h + 0.096, z + side * 0.152, 0.054, 0.115, 0.014)
        stud(p, seam, x, h + 0.095, z + side * 0.164, 0.009, 0.009).rotation.x = Math.PI / 2
      }
    }
  }
}
const ceilingClip = steel(0x484848, 0.42, 0.61)
