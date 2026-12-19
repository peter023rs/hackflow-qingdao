import * as T from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { box, group, mesh, texture, type Parent } from '../geometry'
import { scan, trim } from './materials'
import trimUrl from './maps/vehicle-trim.glb?url&no-inline'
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
// Glass, brightwork, panel joins, light clusters and seals conform to the
// surface of their body style. Share the geometry across the nearest cars.
const details = (await loader.loadAsync(trimUrl)).scene
const trimByBody = new Map<Body, T.Mesh[]>()
const order: Body[] = ['tourer', 'executive', 'saloon', 'ev', 'fastback']
const reflections = new Set<T.MeshStandardMaterial>()
for (const child of details.children) {
  if (!(child instanceof T.Mesh)) continue
  const model = order[Number(child.name.split('_')[0])]
  if (!trimByBody.has(model)) trimByBody.set(model, [])
  const m = child.material as T.MeshStandardMaterial
  if (!m.userData.finish) m.color.convertSRGBToLinear()
  m.userData.finish = 'Detail_' + m.name
  if (m.name === 'laminated' || m.name === 'nickel') reflections.add(m)
  if (m.name === 'running') m.emissive.setRGB(0.085, 0.092, 0.113)
  trimByBody.get(model)!.push(child)
}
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
plate.userData.finish = 'RegistrationID'
const signs = Array.from({ length: 16 }, (_, i) => {
  const geo = new T.PlaneGeometry(0.444, 0.131)
  const uv = geo.getAttribute('uv')
  for (let j = 0; j < 4; j++)
    uv.setXY(j, (0.5 + uv.getX(j) * 247) / 1024, 1 - (i + 1 - 0.986 * uv.getY(j)) / 16)
  return geo
})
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
  if (close) for (const piece of trimByBody.get(body)!) p.add(piece.clone())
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
  return [...tints.values(), ...reflections]
}
