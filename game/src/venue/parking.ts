import * as T from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { box, group, mesh, texture, type Parent } from '../geometry'
import { trim } from './materials'
import { sizes, vehicles, type Body } from './forecourt'
import fleetUrl from './vehicles/parked.glb?url&no-inline'

// Local metres. Wheel paths align with the gaps cut in the side sheets.
const axles = {
  tourer: [-1.435, 1.363, 0.361, 0.803, 0],
  saloon: [-1.4, 1.515, 0.335, 0.798, 1],
  ev: [-1.363, 1.427, 0.344, 0.799, 2],
  fastback: [-1.401, 1.414, 0.355, 0.8, 1],
  executive: [-1.36, 1.513, 0.334, 0.801, 0],
} as const
const parts = new Map<string, { geometry: T.BufferGeometry; finish: string }[]>()
// Molded tire markings use a linear height field. UV coordinates are in
// wheel space, so tire embossing remains stable when the viewpoint moves.
const rubber = texture(1024, 1024, (c) => {
  c.fillStyle = '#b4b4b4'
  c.fillRect(0, 0, 1024, 1024)
  c.translate(512, 512)
  c.strokeStyle = '#d3d3d3'
  for (const r of [365, 391, 402, 439, 449, 463]) {
    c.lineWidth = r === 402 ? 4 : 2
    c.beginPath()
    c.arc(0, 0, r, 0, Math.PI * 2)
    c.stroke()
  }
  c.fillStyle = '#dbdbdb'
  for (let j = 0; j < 197; j++) {
    c.fillRect(-1, 443, 2, 23)
    c.rotate((Math.PI * 2) / 197)
  }
  c.textAlign = 'center'
  c.font = 'bold 29px sans-serif'
  for (const [n, word] of ['TOURING AS', 'TUBELESS RADIAL', '235 / 55 R 18', 'TRACTION A'].entries()) {
    c.save()
    c.rotate(n * Math.PI * 0.5 - word.length * 0.026)
    for (const ch of word) {
      c.fillText(ch, 0, -408)
      c.rotate(0.052)
    }
    c.restore()
  }
})
rubber.colorSpace = T.NoColorSpace
const surfaces: Record<string, T.MeshStandardMaterial> = {
  Cover: new T.MeshPhysicalMaterial({
    transparent: true,
    opacity: 0.198,
    color: 0x88a9b6,
    metalness: 0.35,
    roughness: 0.056,
    depthWrite: false,
    clearcoat: 1,
    clearcoatRoughness: 0.062,
  }),
  Rubber: new T.MeshStandardMaterial({
    map: rubber,
    bumpMap: rubber,
    bumpScale: 0.0023,
    roughness: 0.725,
  }),
  Matte: new T.MeshStandardMaterial({ roughness: 0.763 }),
  Metal: new T.MeshStandardMaterial({ metalness: 0.86, roughness: 0.193 }),
  Glass: new T.MeshPhysicalMaterial({
    color: 0x182421,
    roughness: 0.061,
    metalness: 0.29,
    transparent: true,
    opacity: 0.641,
    side: T.DoubleSide,
    depthWrite: false,
    clearcoat: 1,
    clearcoatRoughness: 0.041,
    ior: 1.51,
  }),
  Optic: new T.MeshPhysicalMaterial({
    roughness: 0.265,
    metalness: 0.43,
    clearcoat: 0.98,
    clearcoatRoughness: 0.09,
  }),
  Shine: new T.MeshStandardMaterial({ metalness: 0.38, roughness: 0.186, emissive: 0x211e1a }),
  Lens: new T.MeshPhysicalMaterial({
    roughness: 0.114,
    metalness: 0.72,
    clearcoat: 0.936,
    clearcoatRoughness: 0.046,
  }),
}
for (const material of Object.values(surfaces)) material.vertexColors = true
surfaces.Glass.userData.finish = 'Detail_laminated'
for (const name of ['Metal', 'Lens', 'Optic', 'Cover']) surfaces[name].userData.finish = 'Detail_nickel'
const fleet = (await new GLTFLoader().loadAsync(fleetUrl)).scene
for (const part of fleet.children) {
  if (!(part instanceof T.Mesh)) continue
  const [type, lod, finish] = part.name.split('_')
  if (finish === 'Rubber') {
    const positions = part.geometry.getAttribute('position')
    const uv = new Float32Array(positions.count * 2)
    for (let j = 0; j < positions.count; j++) {
      uv[2 * j] = 0.5 + positions.getZ(j) * 1.5
      uv[2 * j + 1] = 0.5 + positions.getY(j) * 1.5
    }
    part.geometry.setAttribute('uv', new T.BufferAttribute(uv, 2))
  }
  const key = type + '_' + lod
  if (!parts.has(key)) parts.set(key, [])
  parts.get(key)!.push({ geometry: part.geometry, finish })
}
const paints = new Map<number, T.MeshPhysicalMaterial>()
function paintFor(model: Body, color: number) {
  if (model === 'tourer' && color === 0xffffff) color = 0xb5a89a
  if (model === 'fastback') color = color === 0xfffdfa ? 0x313237 : 0x414446
  if (model === 'executive') color = color === 0xfffdfa ? 0x24282c : 0x424753
  const prev = paints.get(color)
  if (prev) return prev
  const m = new T.MeshPhysicalMaterial({
    vertexColors: true,
    color,
    roughness: 0.342,
    metalness: 0.299,
    clearcoat: 0.968,
    clearcoatRoughness: 0.101,
  })
  m.userData.finish = 'coachwork'
  paints.set(color, m)
  return m
}
// Pack one distinct plate per car into a single opaque atlas. Each tile is
// selected by the vehicle ordinal and never contains a real registration.
const cols = 4,
  rows = Math.ceil(vehicles.length / cols)
const plate = new T.MeshStandardMaterial({
  map: texture(256 * cols, 64 * rows, (c) => {
    vehicles.forEach(({ model }, i) => {
      const green = model === 'ev'
      c.save()
      c.translate(256 * (i % cols) + 4, Math.floor(i / cols) * 64)
      const bg = c.createLinearGradient(0, 1, 0, 63)
      bg.addColorStop(0, green ? '#c3efd1' : '#225dab')
      bg.addColorStop(1, green ? '#65bb6b' : '#113c87')
      c.fillStyle = bg
      c.fillRect(0, 0, 248, 64)
      c.strokeStyle = green ? '#204433' : '#b4cbe1'
      c.lineWidth = 2
      c.strokeRect(4, 3, 240, 58)
      c.fillStyle = green ? '#182f21' : '#dfebf0'
      c.textAlign = 'center'
      c.font = '700 39px "PingFang SC", sans-serif'
      c.fillText((green ? '鲁B·DHF' : '鲁B·HF') + (100 + ((20 + 37 * i) % 900)), 124, 46, 220)
      for (const x of [34, 214])
        for (const y of [6, 58]) {
          c.fillStyle = '#839099'
          c.beginPath()
          c.arc(x, y, 3, 0, 2 * Math.PI)
          c.fill()
        }
      c.restore()
    })
  }),
  roughness: 0.384,
  metalness: 0.116,
})
plate.userData.finish = 'RegistrationID'
function plates(p: Parent, model: Body, index: number) {
  const depth = sizes[model][2] / 2
  const geo = new T.PlaneGeometry(0.444, 0.131)
  const uv = geo.getAttribute('uv')
  for (let j = 0; j < 4; j++)
    uv.setXY(
      j,
      ((index % cols) + (4.5 + uv.getX(j) * 247) / 256) / cols,
      1 - (Math.floor(index / cols) + 1 - 0.986 * uv.getY(j)) / rows,
    )
  for (const side of [-1, 1]) {
    const y = side < 0 ? 0.511 : model === 'tourer' ? 0.417 : 0.381
    const carrier = group(p, 0, y, side * (depth + 0.012))
    if (side < 0) carrier.rotation.y = Math.PI
    box(carrier, trim, 0, 0, -0.019, 0.476, 0.149, 0.059, true)
    mesh(carrier, geo, plate, 0, 0, 0.0115)
  }
}
function install(p: Parent, id: string, paint: T.Material, scale: number) {
  // Positions in this file are normalized 16-bit coordinates in a 6 m box.
  for (const { geometry, finish } of parts.get(id)!) {
    mesh(p, geometry, finish === 'Paint' ? paint : surfaces[finish]).scale.setScalar(scale * 3)
  }
}
export function carPark(parent: Parent) {
  vehicles.forEach(({ model, x, z, yaw, paint, level }, i) => {
    const g = group(parent, x, level, z)
    g.rotation.y = yaw
    const body = paintFor(model, paint)
    const near = (x > -20 && x < 14 && z < 22) || (x > 17 && x < 28 && z < 8)
    const lod = near ? '_near' : '_far'
    install(g, model + lod, body, 1)
    plates(g, model, i)
    const [rear, front, radius, track, rims] = axles[model]
    for (const side of [-1, 1]) {
      for (const axle of [rear, front]) {
        const wheel = group(g, track * side, radius - 0.005, axle)
        if (side < 0) wheel.rotation.y = Math.PI
        install(wheel, 'rims' + rims + lod, body, radius)
      }
    }
  })
  return [
    ...paints.values(),
    surfaces.Glass,
    surfaces.Metal,
    surfaces.Optic,
    surfaces.Lens,
    surfaces.Cover,
  ]
}
