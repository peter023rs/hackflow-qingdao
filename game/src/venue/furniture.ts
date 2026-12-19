import * as T from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { batch, box, group, mesh, plane, steel, texture, type Parent, V } from '../geometry'
import { heroCase, alloy as silver } from './hardware'
import { scan } from './materials'
import { desktop } from './graphics'
import { charging, trailingCable, pass, papers, mouse, phone, monitorLeads } from './accessories'
import { drink } from './provisions'
import { desk, lidHeight } from './layout'
import { keys, notes, screens } from './stationery'

// The whole room shares these shapes and finishes so the hall can instance
// hundreds of workstations, including the curved parts and electrical leads.
const tube = new T.CylinderGeometry(1, 1, 1, 8)
const up = new V(0, 1, 0)
const black = steel(0x202125, 0.24, 0.42)
const fabric = steel(0x292a30, 0, 0.94)
const trim = steel(0x45484e, 0.28, 0.44)
const white = steel(0xe5e4df, 0.04, 0.5)
const enamel = steel(0xcacbc9, 0.27, 0.4)
const glass = steel(0x0f131a, 0.32, 0.18)
const kraft = steel(0xb58353, 0, 0.85)
const blue = steel(0x28669a, 0.08, 0.52)

function cylinder(p: Parent, m: T.Material, x: number, y: number, z: number, r: number, h: number) {
  const part = mesh(p, tube, m, x, y, z)
  part.scale.set(r, h, r)
  return part
}
function bar(p: Parent, m: T.Material, a: T.Vector3, b: T.Vector3, r: number) {
  const center = a.clone().lerp(b, 0.5)
  const rod = cylinder(p, m, center.x, center.y, center.z, r, a.distanceTo(b))
  rod.quaternion.setFromUnitVectors(up, b.clone().sub(a).normalize())
}

const laminate = white.clone()
laminate.map = texture(1024, 320, (c) => {
  const image = c.createImageData(1024, 320)
  let state = 853
  for (let i = 0; i < image.data.length; i += 4) {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0
    const value = 236 + (state >>> 28)
    image.data[i] = image.data[i + 1] = image.data[i + 2] = value
    image.data[i + 3] = 255
  }
  c.putImageData(image, 0, 0)
  c.strokeStyle = '#81796230'
  c.lineWidth = 0.7
  for (let i = 0; i < 60; i++) {
    const x = 512 + 500 * Math.sin(i * 9.36)
    const y = 160 + 150 * Math.sin(i * 43.4)
    c.beginPath()
    c.moveTo(x, y)
    c.lineTo(x + Math.sin(i * 18) * 19, y + Math.cos(i * 3) * 5)
    c.stroke()
  }
})
laminate.roughnessMap = laminate.map
const grain = new T.MeshStandardMaterial({
  color: new T.Color(1.61, 1.81, 2.22),
  roughness: 0.49,
  map: scan('desk_ply', 1, 0.34),
  normalMap: scan('desk_ply_nor', 1, 0.34, true),
  normalScale: new T.Vector2(0.26, 0.26),
})
const weave = scan('chair_weave', 1, 1, true)
fabric.normalMap = weave
fabric.normalScale.setScalar(0.54)
export function table(parent: Parent, width: number, depth: number, wood = false) {
  const { height } = desk
  const half = width / 2 - 0.076
  const offset = depth / 2 - 0.062
  box(parent, wood ? grain : laminate, 0, height - 0.013, 0, width - 0.003, 0.026, depth - 0.003)
  box(parent, wood ? grain : enamel, 0, height - 0.024, depth / 2 - 0.001, 0.989 * width, 0.003, 0.002)
  box(parent, enamel, 0, height - 0.046, 0, width - 0.104, 0.04, 0.066)
  for (const s of [-1, 1]) {
    const x = s * half
    box(parent, enamel, x, (height + 0.025) / 2, 0, 0.042, height - 0.09, 0.074)
    box(parent, enamel, x, height - 0.052, 0, 0.045, 0.048, depth - 0.064)
    cylinder(parent, trim, x + s * 0.023, height - 0.075, 0.017, 0.006, 0.003).rotation.z = halfPi
    box(parent, trim, x, height - 0.082, 0, 0.045, 0.01, 0.08)
    box(parent, enamel, x, 0.066, 0, 0.046, 0.031, depth - 0.047)
    for (const t of [-1, 1]) {
      box(parent, trim, x, 0.046, t * offset, 0.024, 0.029, 0.016)
      cylinder(parent, black, x, 0.023, t * offset, 0.023, 0.028).rotation.z = Math.PI * 0.5
    }
  }
  for (const z of [-0.1, 0, 0.1])
    cylinder(parent, trim, 0, height - 0.162, z, 0.005, half * 2).rotation.z = Math.PI * 0.5
  box(parent, enamel, 0, height - 0.162, -0.108, width - 0.12, 0.035, 0.024)
  box(parent, enamel, 0, height - 0.162, 0.108, width - 0.12, 0.035, 0.024)
  // The desk's modesty panel faces the back-to-back aisle between two halves.
  box(parent, wood ? grain : enamel, 0, height - 0.307, -0.047, width - 0.19, 0.213, 0.014)
}

const webbing = new T.MeshStandardMaterial({
  roughness: 0.9,
  side: T.DoubleSide,
  opacity: 0.92,
  alphaToCoverage: true,
  map: texture(768, 512, (c) => {
    c.fillStyle = '#24242a'
    for (let x = 0; x < 768; x += 6) c.fillRect(x, 0, 3, 512)
    for (let y = 0; y < 512; y += 4) c.fillRect(0, y, 768, 1.5)
  }),
})
// Splayed, concave back with a small lumbar offset. The rails follow the same
// surface as the weave, avoiding a gap at the ends when viewed edge-on.
function back(x: number, y: number) {
  return new V(
    x * (0.191 + 0.037 * y),
    0.485 + y * 0.343,
    0.212 + 0.048 * y - 0.037 * x * x - 0.027 * Math.sin(Math.PI * y),
  )
}
const sling = new T.PlaneGeometry(1, 1, 6, 4)
for (let i = 0; i < sling.attributes.uv.count; i++) {
  const point = back(2 * sling.attributes.uv.getX(i) - 1, sling.attributes.uv.getY(i))
  sling.attributes.position.setXYZ(i, point.x, point.y, point.z)
}
sling.computeVertexNormals()
const cushion = new RoundedBoxGeometry(0.455, 0.064, 0.431, 1, 0.03)
const mitt = new RoundedBoxGeometry(0.057, 0.025, 0.263, 1, 0.011)
const coats = [0x292935, 0x425265, 0x968476].map(
  (color) =>
    new T.MeshStandardMaterial({
      color,
      roughness: 0.57,
      normalMap: weave,
      normalScale: new T.Vector2(0.28, 0.28),
      vertexColors: true,
    }),
)

// Quilted baffles pinch along the stitch lines. Offset the fabric around the
// curved chair back so gravity pulls the lower folds down and out to one side.
function quilting(sleeve: boolean) {
  const shape = new T.CylinderGeometry(1, 1, 1, sleeve ? 12 : 26, 30)
  const pos = shape.attributes.position
  const shades: number[] = []
  const bands = sleeve ? 6 : 5
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i),
      z = pos.getZ(i),
      t = pos.getY(i) + 0.5
    const puff = Math.abs(Math.sin(t * Math.PI * bands)) ** 0.4
    const fold = Math.sin(x * 15 + t * 7) * 0.005 + Math.sin(x * 8 - z * 7 + t * 17) * 0.003
    const tint = 0.5 + 0.46 * puff + fold * 8
    shades.push(tint, tint, tint)
    if (sleeve) {
      const r = 0.051 + 0.019 * t + 0.014 * puff + fold
      pos.setXYZ(i, x * r, (t - 0.5) * 0.528 + fold, z * r + 0.05 * Math.sin(t * Math.PI))
    } else {
      const hem =
        0.314 + t * 0.55 - 0.048 * x * x + 0.022 * x + fold + 0.026 * Math.sin(x * 3.6) * (1 - t)
      pos.setXYZ(
        i,
        x * (0.236 + 0.033 * t + 0.017 * puff) + 0.032 * (1 - t),
        hem,
        0.309 - 0.05 * x * x - 0.031 * t + z * (0.037 + 0.029 * puff + fold),
      )
    }
  }
  shape.setAttribute('color', new T.Float32BufferAttribute(shades, 3))
  shape.computeVertexNormals()
  return shape
}
const parka = quilting(false),
  sleeve = quilting(true)
const hood = new T.TorusGeometry(0.095, 0.041, 8, 24, Math.PI * 1.68)
const seam = new T.TorusGeometry(0.047, 0.006, 6, 16)
const shellColors = [0x20202a, 0x323f50, 0x827063].map(
  (color) =>
    new T.MeshStandardMaterial({
      color,
      roughness: 0.66,
      normalMap: weave,
      normalScale: new T.Vector2(0.31, 0.31),
    }),
)
const bagBody = new RoundedBoxGeometry(0.302, 0.402, 0.15, 2, 0.061)
const pouch = new RoundedBoxGeometry(0.258, 0.201, 0.056, 2, 0.026)
const handle = new T.TorusGeometry(0.054, 0.008, 5, 12, Math.PI)
const backpackZip = new T.TubeGeometry(
  new T.CatmullRomCurve3([
    new V(-0.147, -0.095, 0.04),
    new V(-0.147, 0.098, 0.044),
    new V(-0.121, 0.171, 0.043),
    new V(0, 0.19, 0.047),
    new V(0.123, 0.171, 0.044),
    new V(0.147, 0.092, 0.044),
    new V(0.147, -0.094, 0.041),
  ]),
  24,
  0.005,
  5,
)
function bag(p: Parent) {
  mesh(p, bagBody, shellColors[1])
  mesh(p, handle, black, 0, 0.188, -0.035).rotation.x = -0.46
  mesh(p, backpackZip, black)
  mesh(p, pouch, shellColors[0], 0, -0.049, 0.085)
  box(p, trim, 0, 0.021, 0.114, 0.22, 0.008, 0.002)
  box(p, silver, 0.049, 0.006, 0.118, 0.009, 0.028, 0.004)
  box(p, kraft, 0, 0.102, 0.077, 0.061, 0.026, 0.004, true)
  for (const s of [-1, 1]) {
    box(p, black, s * 0.094, 0.028, -0.074, 0.035, 0.284, 0.026, true).rotation.z = -s * 0.19
    box(p, black, s * 0.092, -0.094, 0.109, 0.021, 0.085, 0.015, true)
    box(p, trim, s * 0.092, -0.093, 0.119, 0.029, 0.023, 0.009, true)
  }
}

export function chair(parent: Parent, x: number, z: number, yaw: number, coatIndex?: number) {
  const g = group(parent, x, 0, z)
  g.rotation.y = yaw
  mesh(g, cushion, fabric, 0, 0.425, -0.014)
  mesh(g, sling, webbing)
  for (const s of [-1, 1]) {
    const elbow = back(s, 0.5)
    cylinder(g, trim, s * 0.23, 0.009, -0.243, 0.016, 0.018)
    cylinder(g, trim, s * 0.248, 0.009, 0.235, 0.016, 0.018)
    bar(g, black, new V(s * 0.23, 0.006, -0.243), new V(s * 0.225, 0.44, 0.116), 0.012)
    bar(g, black, new V(s * 0.248, 0.006, 0.235), new V(s * 0.219, 0.439, -0.146), 0.012)
    bar(g, black, new V(s * 0.225, 0.412, 0.115), back(s, 0), 0.014)
    bar(g, black, back(s, 0), elbow, 0.014)
    bar(g, black, elbow, back(s, 1), 0.015)
    bar(g, black, new V(s * 0.224, 0.416, -0.127), new V(s * 0.248, 0.626, -0.091), 0.012)
    bar(g, black, new V(s * 0.249, 0.621, 0.118), elbow, 0.011)
    mesh(g, mitt, trim, s * 0.25, 0.637, 0)
    cylinder(g, trim, s * 0.237, 0.287, -0.011, 0.019, 0.027).rotation.z = Math.PI / 2
    bar(g, black, back(s, 0), back(0, 0), 0.019)
    bar(g, black, back(s, 1), back(0, 1), 0.015)
  }
  if (coatIndex === 3) {
    const hung = group(g, 0.044, 0.61, 0.319)
    hung.rotation.set(0.04, 0.13, -0.1)
    bag(hung)
  } else if (coatIndex !== undefined && coats[coatIndex]) {
    const mat = coats[coatIndex]
    const lining = shellColors[coatIndex]
    const jacket = group(g)
    jacket.rotation.z = 0.048 * Math.sin(x * 3.1 + z * 12)
    mesh(jacket, parka, mat)
    const collar = mesh(jacket, hood, lining, -0.016, 0.846, 0.296)
    collar.scale.set(1.6, 1, 0.97)
    collar.rotation.set(1.12, 0.04, -0.78)
    for (const side of [-1, 1]) {
      const arm = group(jacket, side * 0.253, 0.567, 0.175)
      arm.rotation.set(0.44 + side * 0.074, 0, side * 0.13)
      mesh(arm, sleeve, mat)
      mesh(arm, seam, lining, 0, -0.259, 0.001).rotation.x = halfPi
      cylinder(arm, lining, 0, -0.271, 0.005, 0.045, 0.033)
    }
  }
  return g
}

// Contact occlusion from the fixed objects in the close-up. A single soft
// mask avoids per-item transparent planes on the moving camera's path.
function deskShadow(parent: Parent) {
  const map = texture(1350, 675, (c) => {
    c.scale(1500, 1500)
    c.translate(0.45, 0.103)
    const footprint = (x: number, z: number, w: number, d: number, yaw = 0) => {
      c.save()
      c.translate(x, z)
      c.rotate(-yaw)
      c.fillStyle = '#16151aab'
      c.shadowColor = '#13151aea'
      c.shadowBlur = 29
      c.fillRect(-w / 2, -d / 2, w, d)
      c.shadowBlur = 7
      c.fillRect(-w / 2, -d / 2, w, d)
      c.restore()
    }
    footprint(0, 0.139, 0.45, 0.268)
    footprint(0.151, -0.099, 0.168, 0.052)
    footprint(-0.338, 0.218, 0.13, 0.183, -0.13)
    footprint(0.342, 0.219, 0.151, 0.208, 0.137)
    footprint(-0.327, 0.017, 0.042, 0.042)
  })
  const material = new T.MeshBasicMaterial({ map, transparent: true, depthWrite: false })
  plane(parent, material, 0, 0.00065, 0.122, 0.9, 0.45).rotation.x = -Math.PI / 2
}

const halfPi = Math.PI / 2
const teamLabel = new T.MeshStandardMaterial({
  roughness: 0.57,
  map: texture(480, 180, (c) => {
    c.fillStyle = '#efece5'
    c.fillRect(0, 0, 480, 180)
    c.fillStyle = '#182e55'
    c.fillRect(12, 12, 456, 156)
    c.fillStyle = '#fff'
    c.font = 'bold 66px Arial'
    c.fillText('HackFlows S1', 31, 92, 415)
    c.font = '28px monospace'
    c.fillText('QINGDAO    /    2026', 34, 143)
  }),
})
const darkAlloy = silver.clone()
darkAlloy.color.setHex(0x434852)
darkAlloy.roughness = 0.61
const champagne = silver.clone()
champagne.color.setHex(0xbda694)
const chromeAccent = steel(0x969191, 0.9, 0.27)
const colors = [silver, trim, black, darkAlloy, champagne, darkAlloy]

function monitor(p: Parent, id: number) {
  const lid = group(p, 0, 0.285, -0.03)
  box(p, trim, 0, 0.009, -0.016, 0.21, 0.018, 0.137)
  box(p, black, 0, 0.148, -0.069, 0.038, 0.29, 0.028)
  box(lid, black, 0, 0, 0, 0.512, 0.313, 0.026)
  box(lid, trim, 0, 0, -0.021, 0.27, 0.182, 0.023)
  plane(lid, screens[(id >>> 5) % 3], 0, 0, 0.0134, 0.494, 0.289)
  box(p, black, 0, 0.009, 0.161, 0.39, 0.018, 0.14)
  plane(p, keys, 0, 0.0184, 0.161, 0.371, 0.133).rotation.x = -halfPi

  return lid
}
function computer(p: Parent, hero: boolean, seed: number, occupied: boolean) {
  const shellMat = colors[seed % colors.length]
  const lid = group(p, 0, 0.022, 0)
  if (hero) {
    heroCase(p, lid)
    const seal = group(lid, 0.155, 0.055, -0.00284)
    seal.rotation.z = -0.149
    plane(seal, teamLabel, 0, 0, 0, 0.089, 0.0334).rotation.y = Math.PI
  } else {
    box(p, shellMat, 0, 0.006, 0.139, 0.46, 0.012, 0.272, true)
    box(p, trim, 0, 0.0121, 0.21, 0.14, 0.0005, 0.085)
    box(lid, shellMat, 0, lidHeight / 2, 0.002, 0.46, lidHeight, 0.009, true)
    if (seed % 4 === 1) {
      const sticker = group(lid, ((seed >>> 5) % 2 === 1 ? 1 : -1) * 0.152, 0.061, -0.003)
      sticker.rotation.z = Math.sin(seed * 4) * 0.25
      plane(sticker, teamLabel, 0, 0, 0, 0.1, 0.0375).rotation.y = Math.PI
    } else if (seed % 3 === 1) {
      box(lid, silver, -0.181, 0.213, -0.0027, 0.041, 0.009, 0.0013)
      box(lid, black, -0.181, 0.213, -0.0035, 0.03, 0.003, 0.0006)
    } else if (seed % 3 === 2) {
      for (const dx of [-0.012, 0, 0.012])
        box(lid, chromeAccent, dx, 0.13, -0.0027, 0.007, 0.027, 0.0014).rotation.z = -0.37
    }
  }
  if (!hero) plane(p, keys, 0, 0.0124, 0.094, 0.371, 0.133).rotation.x = -halfPi
  box(lid, glass, 0, lidHeight / 2, 0.0076, 0.455, lidHeight - 0.002, 0.0028, !hero)
  plane(
    lid,
    hero ? desktop : screens[occupied ? (seed >>> 5) % 3 : 3],
    0,
    lidHeight / 2,
    0.0095,
    0.438,
    0.2464,
  )
  lid.rotation.x = hero ? halfPi : -0.13 - (seed % 9) * 0.02
  return lid
}

function notebook(p: Parent, hero: boolean) {
  box(p, blue, 0, 0.009, 0, 0.135, 0.018, 0.19, true)
  box(p, white, 0, 0.012, 0, 0.132, 0.015, 0.187)
  for (let k = 0; k < 5; k++) box(p, trim, -0.063, 0.018, -0.066 + k * 0.033, 0.014, 0.006, 0.003, true)
  if (hero) box(p, kraft, 0.026, 0.014, 0.095, 0.009, 0.001, 0.019)
  if (hero) plane(p, notes, 0, 0.0198, 0, 0.13, 0.184).rotation.x = -halfPi
  cylinder(p, black, 0.043, 0.025, 0.006, 0.004, 0.143).rotation.x = halfPi
  cylinder(p, silver, 0.043, 0.025, 0.077, 0.004, 0.018).rotation.x = halfPi
}

// Origin is the hinge projected onto the table. Keep every object inside its
// 90 cm station, with room for both screens to tip back between the desks.
export function station(parent: Parent, seed: number, hero: boolean, occupied: boolean) {
  const id = Math.abs(Math.imul(seed + 57, 0x45d9f3b) ^ (seed << 13))
  const p = group(parent)
  if (!hero) {
    p.scale.setScalar(0.735 + (id % 7) * 0.02)
    p.rotation.y = ((id % 11) - 5) * 0.022
    p.position.x = ((id % 5) - 2) * 0.012
    p.position.z = (id % 4) * 0.022
  }
  const external = !hero && occupied && id % 13 === 5
  const lid = external ? monitor(parent, id) : computer(p, hero, id, occupied)
  if (external) monitorLeads(parent)
  else if (hero || id % 5 !== 0) charging(p, id, hero)
  const hanging = !external && !hero && occupied && (id % 9 === 4 || id % 9 === 1)
  if (hanging) trailingCable(parent, p)
  if (hero || id % 4 !== 0)
    drink(
      group(parent, hero ? -0.327 : id % 2 ? -0.364 : 0.372, 0, hero ? 0.017 : 0.008 + (id % 7) * 0.006),
      id,
      hero,
    )
  if (hero || (!hanging && id % 5 === 0)) {
    const book = group(parent, -0.338, 0, 0.218)
    book.rotation.y = hero ? -0.13 : ((id % 5) - 2) * 0.095
    notebook(book, hero)
  } else if (!hanging && id % 4 === 3) {
    const stack = group(parent, -0.329, 0.00021, 0.211)
    stack.rotation.y = (((id >>> 2) % 7) - 3) * 0.038
    papers(stack, id, false)
  } else if (!hanging && id % 4 === 2) {
    const badge = group(parent, -0.312, 0, 0.244)
    badge.rotation.y = 0.175
    pass(badge)
  }
  const phoneYaw = -0.16 + ((id >>> 3) % 5) * 0.06
  if (hero) {
    deskShadow(parent)
    const stack = group(parent, 0.342, 0.00061, 0.219)
    stack.rotation.y = 0.137
    papers(stack, id, true)
  }
  if (hero || (id >>> 7) % 4 === 0) {
    const mobile = group(parent, 0.314, hero ? 0.0046 : 0, 0.214)
    mobile.rotation.y = phoneYaw
    phone(mobile, hero || id % 3 === 1)
  } else if (occupied && (id >>> 5) % 5 !== 1) {
    mouse(group(parent, 0.333, 0, 0.232), id)
  }
  if (!hero && !occupied && id % 4 === 2) lid.rotation.x = halfPi
  if (!hero && occupied && id % 8 === 0) {
    const pack = group(parent, 0.277, 0.199 - desk.height, 0.182)
    pack.rotation.y = 0.15
    bag(pack)
  }
  if (hero) {
    // Keep the hinge independent from the desk, and combine the remaining
    // ports, hardware and accessories in the stationary seat's local frame.
    lid.removeFromParent()
    batch(parent)
    parent.add(lid)
  }
  return lid
}
