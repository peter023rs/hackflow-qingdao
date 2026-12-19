import * as T from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { box, group, mesh, steel, texture, type Parent } from '../geometry'
import { scan, trim, alloy } from './materials'
import { sizes, vehicles, type Body } from './forecourt'

const urls = import.meta.glob<string>('./vehicles/*.glb', {
  query: '?url&no-inline',
  import: 'default',
  eager: true,
})
const loader = new GLTFLoader()
const bodies = new Map<Body, T.Mesh<T.BufferGeometry, T.MeshStandardMaterial>>()
await Promise.all(
  (Object.keys(sizes) as Body[]).map(async (model) => {
    const { scene } = await loader.loadAsync(urls['./vehicles/' + model + '.glb'])
    const source = scene.getObjectByName(model) as T.Mesh
    const shape = source.geometry
    shape.center()
    shape.computeBoundingBox()
    const dimensions = shape.boundingBox!.getSize(new T.Vector3())
    const [width, height, length] = sizes[model]
    shape.scale(width / dimensions.x, height / dimensions.y, length / dimensions.z)
    shape.translate(0, height / 2 - 0.011, 0)
    const color = scan('park_' + model),
      normal = scan('park_' + model + '_nor', 1, 1, true),
      orm = scan('park_' + model + '_arm', 1, 1, true)
    color.flipY = normal.flipY = orm.flipY = false
    const material = new T.MeshStandardMaterial({
      map: color,
      normalMap: normal,
      roughnessMap: orm,
      metalnessMap: orm,
      metalness: 1,
      roughness: 0.88,
    })
    material.userData.finish = 'coachwork'
    material.normalScale.set(0.5, 0.5)
    material.envMapIntensity = 0.84
    bodies.set(model, new T.Mesh(shape, material))
  }),
)
const chrome = steel(0xb5b7b4, 0.87, 0.18)
const smoked = steel(0x171a1d, 0.37, 0.27)
const redLens = steel(0xa70b0e, 0.49, 0.2)
const whiteLens = steel(0xaab1ad, 0.5, 0.21)
const led = steel(0xddded3, 0.65, 0.17)
const tints = new Map<string, T.MeshStandardMaterial>()
// Fictional event identifiers instead of the real vehicle registrations.
const plate = new T.MeshStandardMaterial({
  map: texture(1024, 1024, (c) => {
    for (let i = 0; i < 16; i++) {
      const green = i > 9,
        y = i * 64
      c.fillStyle = green ? '#7fcf81' : '#0b4596'
      c.fillRect(0, y, 248, 64)
      c.strokeStyle = green ? '#204433' : '#90b7dc'
      c.lineWidth = 2
      c.strokeRect(4, y + 3, 240, 58)
      c.fillStyle = green ? '#162e21' : '#dbe4ec'
      c.font = '700 39px "PingFang SC", sans-serif'
      c.textAlign = 'center'
      c.fillText('鲁B·HF' + (120 + i * 37), 124, y + 46, 221)
      for (const x of [35, 212])
        for (const d of [6, 58]) {
          c.fillStyle = '#839099'
          c.fillRect(x, y + d - 2, 6, 4)
        }
    }
  }),
  roughness: 0.39,
  metalness: 0.13,
})
const signs = Array.from({ length: 16 }, (_, i) => {
  const geo = new T.PlaneGeometry(0.444, 0.131)
  const uv = geo.getAttribute('uv')
  for (let j = 0; j < 4; j++)
    uv.setXY(j, (0.5 + uv.getX(j) * 247) / 1024, 1 - (i + 1 - 0.986 * uv.getY(j)) / 16)
  return geo
})
const lamp = new T.SphereGeometry(1, 14, 8)
function fittings(p: Parent, body: Body, id: number, close: boolean) {
  const ev = body === 'ev'
  const suv = body === 'tourer'
  const variant = body === 'fastback'
  const depth = sizes[body][2] / 2
  const sign = signs[ev ? 10 + (id % 6) : id % 10]
  for (const side of [-1, 1]) {
    const y = side > 0 ? (suv ? 0.491 : variant ? 0.397 : 0.362) : suv ? 0.542 : ev ? 0.47 : 0.55
    const bumper = group(p, 0, y, side * (depth + (side < 0 ? -0.009 : 0.004)))
    if (side < 0) bumper.rotation.y = Math.PI
    box(bumper, trim, 0, 0, -0.015, 0.491, 0.156, 0.058, true)
    mesh(bumper, sign, plate, 0, 0, 0.016)
  }
  if (!close) return
  for (const s of [-1, 1]) {
    const cluster = group(
      p,
      s * 0.617,
      suv ? 0.875 : 0.765,
      -depth + (suv ? 0.141 : variant ? 0.095 : 0.102),
    )
    cluster.rotation.y = -s * 0.298
    if (!ev) {
      mesh(cluster, lamp, redLens).scale.set(0.236, 0.064, 0.048)
      box(cluster, redLens, -s * 0.105, 0.013, -0.045, 0.29, 0.035, 0.019, true)
      box(cluster, whiteLens, -s * 0.083, -0.018, -0.04, 0.125, 0.014, 0.02)
    }
    box(p, smoked, 0.536 * s, 0.218, -depth + 0.043, 0.29, 0.042, 0.083, true)
    if (suv) {
      const lampUnit = group(p, 0.658 * s, 0.784, depth - 0.124)
      lampUnit.rotation.y = s * 0.296
      mesh(lampUnit, lamp, smoked).scale.set(0.222, 0.064, 0.046)
      box(lampUnit, led, 0, 0.028, 0.041, 0.394, 0.015, 0.012)
      for (const k of [-0.068, 0.025, 0.095])
        mesh(lampUnit, lamp, whiteLens, k * s, -0.007, 0.042).scale.set(0.025, 0.021, 0.01)
      box(p, alloy, 0.751 * s, 0.301, depth - 0.126, 0.27, 0.026, 0.04, true).rotation.y = s * 0.29
    }
  }
  if (suv) {
    box(p, trim, 0, 0.693, depth - 0.046, 0.922, 0.195, 0.051, true)
    for (let i = -1; i <= 1; i++) box(p, chrome, 0, 0.68 + i * 0.066, depth - 0.017, 0.943, 0.013, 0.021)
    mesh(p, lamp, chrome, 0, 0.695, depth + 0.009).scale.set(0.061, 0.061, 0.014)
    mesh(p, lamp, smoked, 0, 0.695, depth + 0.016).scale.set(0.053, 0.053, 0.014)
  }
}
export function carPark(parent: Parent) {
  vehicles.forEach(({ model, x, z, yaw, paint, level }, i) => {
    const g = group(parent, x, level, z)
    g.rotation.y = yaw
    const body = bodies.get(model)!
    const id = model + paint
    if (!tints.has(id)) {
      const tint = body.material.clone()
      tint.color.setHex(paint)
      tints.set(id, tint)
    }
    mesh(g, body.geometry, tints.get(id)!)
    fittings(g, model, i, z < 22 && Math.abs(x) < 21)
  })
  return [...tints.values()]
}
