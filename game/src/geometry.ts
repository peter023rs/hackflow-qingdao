import * as T from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'

export const tau = Math.PI * 2
export const V = T.Vector3
export const steel = (color: number, metalness = 0.6, roughness = 0.32) =>
  new T.MeshStandardMaterial({ color, metalness, roughness })
export const lit = (color: number, gain = 1) =>
  new T.MeshBasicMaterial({ color: new T.Color(color).multiplyScalar(gain) })
export const ceramic = steel(0xb3c6cd, 0.32),
  alloy = steel(0x668299),
  dark = steel(0x152933),
  rubber = steel(0x070f19, 0.12, 0.6)
export const chrome = steel(0x9eadb5, 0.95, 0.19),
  copper = steel(0xea6a22, 0.46)
export const cyan = lit(0x34edff, 2.7),
  white = lit(0xcbf7ff, 2.4),
  amber = lit(0xff8738, 2.6),
  mint = lit(0x39ffaa, 2)
export type Parent = T.Object3D
export function place<T extends Parent>(p: Parent, obj: T, x = 0, y = 0, z = 0): T {
  obj.position.set(x, y, z)
  p.add(obj)
  return obj
}
export function group(p: Parent, x = 0, y = 0, z = 0) {
  return place(p, new T.Group(), x, y, z)
}
const cube = new T.BoxGeometry()
const plate = new RoundedBoxGeometry(1, 1, 1, 1, 0.06)
const cyl = new T.CylinderGeometry(1, 1, 1, 64)
const ball = new T.SphereGeometry(1, 40, 28)
const panel = new T.PlaneGeometry()
export function mesh(p: Parent, geo: T.BufferGeometry, mat: T.Material, x = 0, y = 0, z = 0) {
  return place(p, new T.Mesh(geo, mat), x, y, z)
}
export function box(
  p: Parent,
  m: T.Material,
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  d: number,
  bevel = false,
) {
  const b = mesh(p, bevel ? plate : cube, m, x, y, z)
  b.scale.set(w, h, d)
  return b
}
export function disk(p: Parent, m: T.Material, x: number, y: number, z: number, r: number, h: number) {
  const b = mesh(p, cyl, m, x, y, z)
  b.scale.set(r, h, r)
  return b
}
export function sphere(p: Parent, m: T.Material, x: number, y: number, z: number, r: number) {
  const b = mesh(p, ball, m, x, y, z)
  b.scale.setScalar(r)
  return b
}
export function plane(p: Parent, m: T.Material, x: number, y: number, z: number, w: number, h: number) {
  const b = mesh(p, panel, m, x, y, z)
  b.scale.set(w, h, 1)
  return b
}
const hoops = new Map<string, T.TorusGeometry>()
export function hoop(p: Parent, m: T.Material, r: number, width: number, arc = tau) {
  const id = [r, width, arc].join()
  if (!hoops.has(id))
    hoops.set(id, new T.TorusGeometry(r, width, 8, Math.max(8, Math.ceil((110 * arc) / tau)), arc))
  return mesh(p, hoops.get(id)!, m)
}
export function pipe(p: Parent, m: T.Material, points: T.Vector3[], thickness: number) {
  return mesh(p, new T.TubeGeometry(new T.CatmullRomCurve3(points), 48, thickness, 8, false), m)
}
// Batch repeated structural parts in the coordinates of their moving parent.
export function batch(root: Parent) {
  const sets = new Map<string, T.Mesh[]>()
  root.updateWorldMatrix(true, true)
  const inv = root.matrixWorld.clone().invert()
  root.traverse((child) => {
    if (!(child instanceof T.Mesh) || child instanceof T.InstancedMesh || child.material.transparent)
      return
    const key = child.geometry.uuid + child.material.uuid
    if (!sets.has(key)) sets.set(key, [])
    sets.get(key)!.push(child)
  })
  for (const parts of sets.values()) {
    if (parts.length < 2) continue
    const first = parts[0]
    const instanced = new T.InstancedMesh(first.geometry, first.material, parts.length)
    parts.forEach((part, i) => {
      instanced.setMatrixAt(i, new T.Matrix4().multiplyMatrices(inv, part.matrixWorld))
      part.removeFromParent()
    })
    root.add(instanced)
  }
  const prune = (item: Parent) => {
    for (const child of [...item.children]) {
      if (child instanceof T.Group) {
        prune(child)
        if (!child.children.length) child.removeFromParent()
      }
    }
  }
  prune(root)
}

export function texture(w: number, h: number, paint: (ctx: CanvasRenderingContext2D) => void) {
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  paint(canvas.getContext('2d')!)
  const tex = new T.CanvasTexture(canvas)
  tex.colorSpace = T.SRGBColorSpace
  tex.anisotropy = 4
  return tex
}
const glowTex = texture(128, 128, (c) => {
  const gradient = c.createRadialGradient(64, 64, 0, 64, 64, 64)
  for (const [x, a] of [
    [0, 1],
    [0.1, 0.65],
    [0.28, 0.3],
    [0.55, 0.08],
    [1, 0],
  ]) {
    gradient.addColorStop(x, 'rgba(255,255,255,' + a + ')')
  }
  c.fillStyle = gradient
  c.fillRect(0, 0, 128, 128)
})
export function glow(
  p: Parent,
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  color = 0x23e8ff,
  opacity = 0.52,
) {
  const s = place(
    p,
    new T.Sprite(
      new T.SpriteMaterial({
        map: glowTex,
        transparent: true,
        blending: T.AdditiveBlending,
        depthWrite: false,
        color,
        opacity,
      }),
    ),
    x,
    y,
    z,
  )
  s.scale.set(w, h, 1)
  return s
}
export function label(
  p: Parent,
  text: string,
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  color = '#d7f5fc',
) {
  const tex = texture(1024, 192, (c) => {
    c.font = 'bold 135px Arial'
    c.fillStyle = color
    c.textAlign = 'center'
    c.fillText(text, 512, 144, 1000)
  })
  return plane(
    p,
    new T.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false }),
    x,
    y,
    z,
    w,
    h,
  )
}

export function dust(p: Parent, n: number, r: number, range: number) {
  const geometry = new T.BufferGeometry()
  const coords = new Float32Array(3 * n)
  for (let i = 0; i < n; i++) {
    const theta = Math.random() * tau
    const radius = r * (0.15 + Math.random() * 0.85)
    coords.set(
      [Math.cos(theta) * radius, (Math.random() - 0.5) * range, Math.sin(theta) * radius],
      3 * i,
    )
  }
  geometry.setAttribute('position', new T.BufferAttribute(coords, 3))
  return place(
    p,
    new T.Points(
      geometry,
      new T.PointsMaterial({
        map: glowTex,
        size: 0.07,
        opacity: 0.88,
        blending: T.AdditiveBlending,
        depthWrite: false,
        transparent: true,
        color: 0x95eeff,
      }),
    ),
  )
}
