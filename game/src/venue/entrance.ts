import * as T from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import typeUrl from './maps/entrance-type.glb?url&no-inline'
import { approach } from './forecourt'
import { doorFrame, doorLeaf, entranceEasel } from './arrivalHardware'
import { wingWindows } from './serviceLane'
import { batch, box, group, plane, steel, texture, type Parent } from '../geometry'
import { ducts, rod, door } from './architecture'
import { wayfinding, receptionArrow, signature, standee, messageWall, exit } from './graphics'
import {
  alloy,
  black,
  ceiling,
  diode,
  floor,
  graphite,
  paint,
  seam,
  steelRed,
  trim,
  shadow,
  scan,
  outdoorReflections,
} from './materials'
import { hall, lobby } from './layout'
import { chair, table } from './furniture'
import { actor } from './actor'
import { glass, streetDetails } from './street'
import { registrationProps, fireSafety, plant } from './reception'

const { left, right, near, far, tunnel, street } = lobby
const sand = steel(0xe3b77e, 0.08, 0.63)
const blueGrey = steel(0x999c9d, 0.24, 0.55)
blueGrey.userData.finish = 'cladding'
const bronze = steel(0xc29252, 0.61, 0.38)
const address = (await new GLTFLoader().loadAsync(typeUrl)).scene.getObjectByName('RaisedType') as T.Mesh
const lettering = steel(0xefebe2, 0.42, 0.34)
lettering.emissive.setRGB(0.051, 0.047, 0.04)
const join = steel(0x303039, 0.22, 0.82)
const panelEdge = steel(0x898d93, 0.73, 0.37)
const slats = steel(0xd4d1c7, 0.38, 0.412)
const cap = steel(0xaaa89f, 0.56, 0.36)
const screws = steel(0x605f5a, 0.49, 0.43)
const stays = steel(0x92979a, 0.41, 0.42)
const sill = steel(0x565355, 0.36, 0.56)
cap.userData.finish = 'Detail_nickel'
lettering.userData.finish = 'Detail_nickel'
slats.roughnessMap = scan('white_plaster_02', 0.25, 2, true)
outdoorReflections(bronze, blueGrey, lettering, panelEdge, slats, cap)
// A shared scan controls the small-scale stipple. Larger run marks emerge from
// the panel head, fixings and dirt caught along the lower return.
function cladding(index: number) {
  let seed = 1864 + index * 61
  const rand = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 4294967296
  }
  const m = blueGrey.clone()
  m.color.set([0x9ea3a3, 0x999fa2, 0x979c9e, 0x9ea1a0][index])
  m.map = texture(1024, 512, (c) => {
    const wash = c.createLinearGradient(0, 0, 0, 512)
    for (const [k, color] of [
      [0, '#bcbcbc'],
      [0.022, '#ddddde'],
      [0.16, '#f1f1f3'],
      [0.6, '#f7f7f9'],
      [0.96, '#f1f1ef'],
      [1, '#d8d8d8'],
    ] as const)
      wash.addColorStop(k, color)
    c.fillStyle = wash
    c.fillRect(0, 0, 1024, 512)
    for (let i = 0; i < 330; i++) {
      const x = rand() * 1024
      const run = c.createLinearGradient(0, 0, 0, 48 + rand() ** 4 * 310)
      run.addColorStop(0, rand() > 0.32 ? '#464c530b' : '#ffffff29')
      run.addColorStop(1, '#81838000')
      c.fillStyle = run
      c.fillRect(x, 0, rand() * 12 + 0.56, 512)
    }
    for (let i = 0; i < 1024; i++) {
      c.fillStyle = rand() > 0.35 ? '#43352720' : '#ffffff29'
      c.fillRect(rand() * 1024, 512 - 53 * rand() ** 3, rand() * 3, rand() * 1.47)
    }
  })
  m.normalMap = scan('concrete_floor_worn_001_nor', 1, 0.48, true)
  m.normalScale.setScalar(0.057)
  m.roughness = 0.68
  m.roughnessMap = scan('white_plaster_02', 1, 1, true)
  return m
}
const panels = [0, 1, 2, 3].map(cladding)
outdoorReflections(...panels)
const sandPaper = scan('white_plaster_02', 1, 1, true)
blueGrey.roughnessMap = sandPaper
sand.map = scan('desk_ply', 0.19, 1)
sand.color.set(0xffebc9)
sand.emissive.setHex(0x352319)
const visiblePaint = paint.clone()
visiblePaint.map = scan('white_plaster_02', 3, 1, true)
visiblePaint.color.setRGB(1.02, 1.03, 1.1)
visiblePaint.normalMap = scan('hangar_concrete_floor_nor', 3.8, 1, true)
visiblePaint.normalScale.setScalar(0.038)
const glowingEdge = new T.MeshBasicMaterial({
  transparent: true,
  depthWrite: false,
  blending: T.AdditiveBlending,
  map: texture(128, 4, (c) => {
    const gradient = c.createLinearGradient(0, 0, 128, 0)
    for (const [pos, opacity] of [
      [0, 0],
      [0.22, 0.017],
      [0.45, 0.084],
      [0.49, 0.24],
      [0.51, 0.24],
      [0.55, 0.084],
      [0.78, 0.017],
      [1, 0],
    ])
      gradient.addColorStop(pos, 'rgba(224,241,255,' + opacity + ')')
    c.fillStyle = gradient
    c.fillRect(0, 0, 128, 4)
  }),
})
function vinyl(art: T.MeshBasicMaterial) {
  return new T.MeshStandardMaterial({
    map: art.map,
    roughness: 0.61,
    metalness: 0.06,
    emissiveMap: art.map,
    emissive: new T.Color(0.46, 0.47, 0.52),
    bumpMap: scan('white_plaster_02', 2, 1, true),
    bumpScale: 0.0016,
  })
}
const signPrint = vinyl(signature)
const posterPrint = vinyl(standee)
const boardPrint = vinyl(messageWall)
const framedPrint = vinyl(wayfinding)
const paperPrint = vinyl(receptionArrow)

function easel(p: Parent, x: number, z: number, yaw: number) {
  const stand = group(p, x, 0, z)
  stand.rotation.y = yaw
  for (const s of [-1, 1]) {
    box(stand, sand, 0.164 * s, 0.764, 0, 0.035, 1.56, 0.04).rotation.set(-0.13, 0, 0.16 * s)
    box(stand, alloy, 0.185 * s, 0.588, 0.063, 0.015, 0.015, 0.011)
  }
  box(stand, sand, 0, 0.7, -0.226, 0.033, 1.46, 0.036).rotation.x = 0.3
  box(stand, sand, 0, 1.04, -0.085, 0.041, 1.38, 0.04).rotation.x = -0.124
  box(stand, sand, 0, 0.581, 0.04, 0.634, 0.039, 0.15)
  box(stand, sand, 0, 1.423, -0.041, 0.24, 0.05, 0.14)
  const indoor = z < 19 && x < -5
  const width = indoor ? 0.416 : 0.6,
    height = indoor ? 0.588 : 0.812
  box(stand, indoor ? paint : trim, 0, 1.006, 0.018, width, height, 0.021).rotation.x = -0.13
  plane(
    stand,
    indoor ? paperPrint : framedPrint,
    0,
    1.006,
    0.031,
    width - 0.004,
    height - 0.006,
  ).rotation.x = -0.13
  for (const side of [-1, 1]) {
    rod(stand, alloy, 0.18 * side, 0.586, 0.126, 0.008, 0.018).rotation.x = Math.PI / 2
    shadow(stand, 0.289 * side, 0.1, 0.28, 0.24)
  }
  shadow(stand, 0, 0, 1.11, 1.12)
}
function facade(p: Parent) {
  const front = group(p, approach.x, 0, street)
  streetDetails(front)
  wingWindows(front, glass)
  // The pier is offset from the centre of the five-panel frontage.
  const seams = [-6.186, -3.967, -1.723, 0.51, 2.754, 4.949]
  const height = 6.316,
    row = height / 6
  for (let column = 0; column < 5; column++) {
    for (let level = 0; level < 6; level++) {
      const low = level < 3
      const a = seams[column],
        b = seams[column + 1]
      const left = low && b > 0 ? Math.max(a, 2.619) : a
      const right = low && a < 0 ? Math.min(-2.619, b) : b
      if (right - left < 0.02) continue
      const x = (left + right) / 2,
        w = right - left
      box(front, join, x, (level + 0.5) * row, 0.874, w + 0.002, row + 0.003, 0.29)
      box(
        front,
        panels[(column * 3 + level * 5) % 4],
        x,
        (level + 0.5) * row,
        0.977,
        w - 0.01,
        row - 0.01,
        0.238,
      )
      // Folded stainless returns catch a very narrow strip of skylight.
      box(front, panelEdge, x, (level + 1) * row - 0.0065, 1.096, w - 0.013, 0.003, 0.006).rotation.x =
        0.21
      for (const side of [-1, 1]) {
        box(
          front,
          panelEdge,
          x + side * (w / 2 - 0.011),
          (level + 0.5) * row,
          1.095,
          0.008,
          row - 0.013,
          0.005,
        )
        if (level > 0) {
          const px = x + side * (w / 2 - 0.032)
          rod(front, screws, px, level * row + 0.027, 1.098, 0.005, 0.004).rotation.x = Math.PI / 2
          box(front, join, px, level * row + 0.027, 1.1, 0.0046, 0.001, 0.0007).rotation.z =
            (x + level) * 0.63
        }
      }
    }
  }
  for (const edge of [seams[0], seams[5]]) {
    box(front, blueGrey, edge, height / 2, 0.516, 0.081, height, 1.141)
    box(front, panelEdge, edge, height / 2, 1.109, 0.059, height + 0.066, 0.097)
  }
  box(front, panelEdge, -0.617, height + 0.054, 0.971, 11.27, 0.081, 0.412)
  box(front, join, -0.618, height - 0.022, 1.1, 11.17, 0.042, 0.026)
  box(front, blueGrey, 0, 3.054, 0.491, 5.266, 0.21, 1.146)
  for (const s of [-1, 1]) {
    box(front, blueGrey, s * 2.616, 1.575, 0.505, 0.096, 3.15, 1.182)
    box(front, blueGrey, s * 2.497, 1.489, 0.011, 0.238, 2.976, 0.18)

    for (let k = 1; k <= 2; k++) {
      box(front, join, s * 2.566, k * row, 0.51, 0.012, 0.011, 1.164)
      if (s === 1) box(front, join, 0, k * row, 0.098, 0.78, 0.009, 0.008)
    }
  }
  const name = address.clone()
  name.material = lettering
  front.add(name)
  for (const x of [-1.723, 0.51]) box(front, join, x, 2.947, 0.541, 0.01, 0.006, 1.031)
  for (const side of [-1, 1]) {
    box(front, sill, side * 2.567, 0.027, 0.539, 0.012, 0.054, 1.102)
    box(front, panelEdge, side * 2.607, 1.579, 1.106, 0.089, 3.157, 0.034)
    box(front, join, side * 2.655, 1.571, 1.103, 0.009, 3.132, 0.009)
    for (let k = 1; k <= 2; k++) box(front, join, side * 2.607, k * row, 1.124, 0.083, 0.009, 0.004)
  }
  // Both plaque textures are isolated crops of the supplied façade footage.
  for (const [i, name] of ['lower', 'upper'].entries()) {
    const y = 1.59 + i * 0.689
    box(front, bronze, -3.45, y, 1.115, 0.774, 0.587, 0.061)
    for (const side of [-1, 1]) {
      box(front, bronze, -3.45 + side * 0.379, y, 1.148, 0.014, 0.584, 0.007)
      box(front, bronze, -3.45, y + side * 0.288, 1.148, 0.771, 0.011, 0.007)
      for (const dy of [-0.269, 0.269]) {
        rod(front, bronze, -3.45 + side * 0.362, y + dy, 1.152, 0.007, 0.007).rotation.x = Math.PI / 2
        box(front, screws, -3.45 + side * 0.362, y + dy, 1.156, 0.007, 0.0013, 0.001).rotation.z =
          side * dy
      }
    }
    const inscription = new T.MeshStandardMaterial({ map: scan(name), roughness: 0.33, metalness: 0.21 })
    plane(front, inscription, -3.45, y, 1.149, 0.752, 0.566)
  }
  // Silver brise-soleil with a clear view of the sky between the diagonal stays.
  for (let i = -70; i <= 61; i++) {
    const x = i * 0.354
    const main = x > seams[0] && x < seams[5]
    const bottom = main ? 6.262 : 3.578
    const top = main ? 9.318 : 8.846
    const h = top - bottom
    box(front, slats, x, bottom + h / 2, 0.536, 0.079, h, 0.43)
    box(front, cap, x, bottom + h / 2, 0.755, 0.082, h, 0.013)
    box(front, cap, x, bottom + 0.006, 0.543, 0.082, 0.012, 0.439)
    for (const y of [6.38, top - 0.397]) {
      box(front, stays, x, y, 0.241, 0.063, 0.071, 0.182)
      rod(front, screws, x, y, 0.318, 0.014, 0.121).rotation.z = Math.PI / 2
    }
    if (!main) box(front, stays, x, 3.919, 0.31, 0.066, 0.061, 0.193)
    if (i % 3 === 0)
      box(front, slats, x, main ? 7.546 : 7.31, 0.119, 0.047, main ? 3.18 : 2.656, 0.064).rotation.z =
        i % 2 ? 0.534 : -0.534
  }
  // The middle screen is taller than the screens over the side bays.
  for (const [x, w, y] of [
    [-15.66, 18.42, 8.45],
    [-0.617, 11.27, 8.921],
    [13.22, 16.38, 8.45],
  ]) {
    box(front, slats, x, y, 0.181, w, 0.079, 0.124)
    box(front, stays, x, 6.131, 0.181, w, 0.094, 0.138)
    for (const side of [-1, 1])
      box(
        front,
        stays,
        x,
        6.16 + (y - 6.16) * 0.5,
        0.171,
        0.014,
        Math.hypot(w * 0.64, y - 6.16),
        0.016,
      ).rotation.z = side * Math.atan2(w * 0.64, y - 6.16)
  }
  for (const x of [-15.66, 13.22])
    box(front, panelEdge, x, 3.904, 0.263, x < 0 ? 18.42 : 16.38, 0.113, 0.118)
  box(front, blueGrey, 0, 1.49, 0, 0.772, 2.98, 0.19)
  const hinges: T.Group[] = []
  for (const s of [-1, 1]) {
    const frame = group(front, s * 1.39, 0, 0.037)
    doorFrame(frame, glass)
    for (const side of [-1, 1]) {
      const door =
        s === 1 ? group(p, tunnel + side * 0.998, 0, street + 0.037) : group(frame, side * 0.998, 0, 0)
      if (s === 1) {
        door.name = side < 0 ? 'ArrivalLeft' : 'ArrivalRight'
        hinges.push(door)
      }
      doorLeaf(door, side, glass)
    }
  }
  // The second pair of doors looks down the neighboring vestibule.
  const reflected = group(front, -1.39, 0, -3.97)
  box(reflected, graphite, 0, 1.51, -3.96, 2.32, 3.1, 0.15)
  box(reflected, blueGrey, 0, 1.22, -3.865, 1.48, 2.44, 0.062)
  for (const side of [-1, 1]) {
    box(reflected, trim, side * 0.742, 1.234, -3.82, 0.065, 2.468, 0.084)
    box(reflected, trim, side * 0.19, 1.142, -3.827, 0.03, 0.36, 0.035)
    box(reflected, trim, side * 0.349, 1.65, -3.811, 0.19, 0.432, 0.018)
  }
  box(reflected, trim, 0, 1.196, -3.818, 0.012, 2.392, 0.025)
  floor(reflected, 0, 0, 2.26, 8.02, 'granite_tile_04', 4.5, 0.0005)
  box(reflected, graphite, 0, 3.046, 0, 2.28, 0.14, 8.05)
  for (const side of [-1, 1]) {
    box(reflected, visiblePaint, side * 1.09, 1.52, 0, 0.055, 3.08, 7.94)
    for (let i = -3; i < 4; i++) box(reflected, diode, side * 1.058, 1.534, i * 1.19, 0.026, 2.91, 0.023)
  }
  for (let i = -3; i < 4; i++) box(reflected, diode, 0, 2.958, i * 1.19, 2.111, 0.021, 0.026)
  entranceEasel(front)
  return hinges
}
function passage(p: Parent) {
  const g = group(p, tunnel, 0, (street + far) / 2)
  const d = street - far
  floor(g, 0, 0, 2.8, d, 'granite_tile_04', 4.5)
  box(g, paint, 0, 3.04, 0, 2.93, 0.125, d)
  for (const s of [-1, 1]) {
    box(g, visiblePaint, s * 1.424, 1.51, 0, 0.087, 3.02, d)
    box(g, seam, s * 1.36, 0.044, 0, 0.042, 0.088, d)
  }
  for (let z = -5.1; z <= 5.3; z += 1.7) {
    for (const s of [-1, 1]) {
      box(g, alloy, s * 1.363, 1.53, z, 0.036, 2.91, 0.053)
      box(g, diode, s * 1.343, 1.53, z, 0.012, 2.89, 0.035)
      plane(g, glowingEdge, s * 1.337, 1.53, z, 0.91, 2.88).rotation.y = (-s * Math.PI) / 2
    }
    box(g, alloy, 0, 2.969, z, 2.728, 0.036, 0.053)
    box(g, diode, 0, 2.943, z, 2.728, 0.018, 0.035)
    rod(g, alloy, 0, 2.975, z + 0.46, 0.065, 0.029)
    rod(g, trim, 0, 2.958, z + 0.46, 0.046, 0.008)
    rod(g, paint, 0, 2.954, z + 0.46, 0.033, 0.004)
  }
}
function registration(p: Parent, hosts: Parent) {
  const mid = (near + far) / 2
  const center = (left + right) / 2
  floor(p, center, mid, right - left, far - near, 'granite_tile_04', 4.5)
  floor(p, 0, (hall.entry + near) / 2, 2.69, near - hall.entry, 'granite_tile_04', 4.5)
  const roof = group(p, center, 3.61, mid)
  roof.rotation.y = Math.PI / 2
  ducts(roof, far - near, right - left)
  box(p, paint, left - 0.05, 2.3, mid, 0.1, 4.6, far - near)
  box(p, paint, right + 0.05, 2.3, mid, 0.1, 4.6, far - near)
  for (const s of [-1, 1]) {
    const base = s < 0 ? left : right
    const edge = hall.gate * s
    box(p, visiblePaint, (base + edge) / 2, 2.28, near - 0.07, Math.abs(base - edge), 4.56, 0.14)
    box(p, seam, (base + edge) / 2, 0.059, near + 0.019, Math.abs(base - edge), 0.118, 0.04)
    box(p, graphite, edge, 1.416, near + 0.093, 0.145, 2.83, 0.32)
    box(p, paint, s * 1.291, 1.48, 16.24, 0.096, 2.96, 2.48)
    box(p, alloy, s * 1.235, 0.079, 16.24, 0.024, 0.158, 2.48)
    const end = tunnel + s * 1.377
    box(p, visiblePaint, (base + end) / 2, 2.28, far + 0.059, Math.abs(end - base), 4.56, 0.118)
    box(p, paint, center, 3.669, mid + s * 2.393, 20, 0.2, 0.71)
    for (let i = 0; i < 16; i++) rod(p, diode, i * 1.24 - 15.31, 3.565, mid + s * 2.54, 0.063, 0.026)
  }
  for (const s of [-1, 1]) {
    box(p, alloy, s * 1.133, 1.342, near + 0.157, 0.049, 2.684, 0.19)
    const leaf = group(p, s * 1.82, 1.335, near + 0.134)
    leaf.rotation.y = -s * 0.21
    box(leaf, paint, 0, 0, 0, 1.19, 2.633, 0.063)
    box(leaf, alloy, s * 0.506, -0.302, 0.056, 0.056, 0.265, 0.026)
    box(leaf, graphite, s * 0.413, 1.181, 0.052, 0.279, 0.091, 0.051, true)
    box(leaf, alloy, s * 0.175, 1.186, 0.075, 0.32, 0.02, 0.018)
    for (let i = 0; i < 3; i++) rod(leaf, seam, -s * 0.554, -1.037 + i * 0.992, 0.051, 0.014, 0.132)
    box(leaf, seam, s * 0.445, -0.272, 0.078, 0.18, 0.023, 0.036)
    box(leaf, alloy, 0, -1.218, 0.034, 1.174, 0.185, 0.009)
  }
  box(p, trim, 0, 0.003, near + 0.167, 2.363, 0.005, 0.082)
  box(p, alloy, 0, 0.008, near + 0.142, 2.343, 0.003, 0.017)
  door(p, 1.222, 16.18, 1.036, -Math.PI / 2)
  box(p, paint, 0, 2.79, 16.24, 2.58, 0.18, 2.48)
  box(p, paint, tunnel, 3.71, far, 2.85, 1.47, 0.19)
  box(p, visiblePaint, 0, 3.657, near - 0.07, 2.52, 1.69, 0.136)
  box(p, graphite, 0, 2.819, near + 0.09, 2.61, 0.237, 0.325)
  plane(p, exit, 0, 2.82, near + 0.26, 0.366, 0.132)
  for (let x = left + 0.84; x < right; x += 2.11) {
    box(p, ceiling, x, 3.716, mid, 0.228, 0.172, 2.43)
    box(p, diode, x, 3.62, mid, 0.195, 0.033, 2.39)
    box(p, trim, x, 3.598, mid, 0.2, 0.018, 0.022)
  }
  // Suppression cabinet, camera mounts and wall controls seen from registration.
  for (const x of [-11.2, -1.91, 2.78]) {
    const g = group(p, x, 0, near + 0.017)
    box(g, paint, 0, 2.87, 0.11, 0.09, 0.112, 0.22)
    rod(g, paint, 0, 2.808, 0.195, 0.069, 0.087)
    rod(g, black, 0, 2.763, 0.195, 0.051, 0.038)
    box(g, steelRed, 0, 1.43, 0.032, 0.092, 0.092, 0.064, true)
  }
  box(p, alloy, -10.36, 1.27, near + 0.031, 0.725, 1.06, 0.062)
  box(p, paint, -10.36, 1.27, near + 0.07, 0.684, 1.023, 0.038)
  box(p, steelRed, -10.39, 1.33, near + 0.093, 0.29, 0.082, 0.011)
  box(p, trim, -10.082, 1.119, near + 0.105, 0.024, 0.156, 0.023)
  box(p, graphite, tunnel, 0.054, 18.034, 0.85, 0.108, 0.367)
  box(p, graphite, tunnel, 1.179, 18.03, 0.81, 2.29, 0.066)
  plane(p, posterPrint, tunnel, 1.179, 18.07, 0.804, 2.28)
  easel(p, tunnel + 0.826, 18.088, -0.06)
  easel(p, 1.38, 18.4, -1.18)
  const board = group(p, right - 0.192, 0, mid)
  board.rotation.y = -Math.PI / 2
  box(board, trim, 0, 1.22, 0, 5.255, 2.44, 0.155)
  plane(board, boardPrint, 0, 1.22, 0.079, 5.24, 2.435)
  box(p, graphite, -5.21, 1.25, 22.787, 6.31, 2.5, 0.33)
  plane(p, signPrint, -5.21, 1.25, 22.611, 6.25, 2.5).rotation.y = Math.PI
  const positions = [
    [-10.4, 21.37],
    [-8.6, 21.37],
    [2.38, 21.58],
  ]
  positions.forEach(([x, z], i) => {
    const t = group(p, x, 0, z)
    table(t, 1.8, 0.55, true)
    chair(t, -0.496, 0.771, 0.12 * i - 0.24, i === 1 ? 0 : undefined)
    chair(t, 0.446, 0.746, -0.106)
    registrationProps(t, i)
    if (i !== 1) {
      const host = actor(hosts, i === 2 ? 'near' : 'far', i === 0 ? '#586477' : '#545863')
      host.root.position.set(x + 0.446, 0, z + 0.746)
      host.pose(x + 11, { sit: 1, look: 0.19 })
    }
  })
  fireSafety(p)
  plant(p, -14.77, 18.113)
  plant(p, -2.97, 18.008)
  plant(p, -1.291, 22.428)
}
export function entrance(scene: T.Scene) {
  const outside = group(scene),
    foyer = group(scene)
  const doors = facade(outside)
  // Keep the two moving leaves out of the fixed architecture batch.
  for (const door of doors) door.removeFromParent()
  passage(foyer)
  const hosts = group(scene)
  registration(foyer, hosts)
  batch(hosts)
  batch(outside)
  for (const door of doors) {
    batch(door)
    outside.add(door)
  }
  batch(foyer)
  function openDoors(x: number, z: number) {
    const distance = Math.hypot(x - tunnel, z - street)
    const swing = (1 - T.MathUtils.smootherstep(distance, 1.67, 3.76)) * Math.PI * 0.49
    doors[0].rotation.y = -swing
    doors[1].rotation.y = swing
  }
  return { outside, foyer, hosts, openDoors }
}
