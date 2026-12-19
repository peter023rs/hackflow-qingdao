import * as T from 'three'
import { group, mesh, steel, texture, type Parent, V } from '../geometry'
import { rod } from './architecture'
const bark = steel(0x4e4540, 0.055, 0.89)
const whitewash = steel(0xb6aca0, 0.01, 0.83)
const twig = new T.CylinderGeometry(0.54, 1, 1, 5)
const shaft = new T.CylinderGeometry(0.69, 1, 1, 9)
const vertical = new V(0, 1, 0)
const card = new T.PlaneGeometry(1, 1, 2, 2)
function seeded(seed: number) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 4294967296
  }
}
// Thin terminal shoots and needles are alpha-tested. Each cluster grows out
// of a modeled parent branch, including those on the far side of the crown.
function spray(leafy: boolean, seed: number) {
  const rand = seeded(seed)
  const map = texture(512, 512, (c) => {
    function grow(x: number, y: number, a: number, length: number, w: number, depth: number) {
      const bend = (rand() - 0.5) * 0.34,
        dx = Math.sin(a) * length,
        dy = -Math.cos(a) * length
      const nx = x + dx,
        ny = y + dy
      c.strokeStyle = leafy ? '#544935' : '#443b34'
      c.lineWidth = w
      c.lineCap = 'round'
      c.beginPath()
      c.moveTo(x, y)
      c.quadraticCurveTo(x + 0.52 * dx + dy * bend, y + 0.48 * dy - dx * bend, nx, ny)
      c.stroke()
      if (leafy && depth <= 2) {
        for (let j = 0; j < 68; j++) {
          const pos = rand()
          const kx = x + dx * pos + (rand() - 0.5) * 23,
            ky = y + dy * pos + (rand() - 0.5) * 16
          c.fillStyle = ['#1f3027', '#31402e', '#384d36', '#403e26', '#586343', '#282d20'][
            Math.floor(rand() * 6)
          ]
          c.beginPath()
          c.ellipse(kx, ky, 2 + 3 * rand(), 6 + rand() * 15, a + rand() * 1.7 - 0.85, 0, 2 * Math.PI)
          c.fill()
        }
      }
      if (!depth) return
      const n = leafy ? 5 : 3
      for (let k = 0; k < n; k++) {
        const u = k === 0 ? 1 : 0.34 + 0.62 * rand()
        const turn = k === 0 ? (rand() - 0.5) * 0.55 : (k % 2 ? 1 : -1) * (0.28 + 0.64 * rand())
        grow(
          x + dx * u + 2 * u * (1 - u) * dy * bend,
          y + dy * u - 2 * u * (1 - u) * dx * bend,
          a + turn,
          length * (0.55 + 0.265 * rand()),
          w * 0.72,
          depth - 1,
        )
      }
    }
    grow(255, 512, 0, leafy ? 182 : 147, leafy ? 8 : 5, leafy ? 3 : 5)
  })
  const m = new T.MeshStandardMaterial({ map, alphaTest: 0.34, roughness: 0.91, side: T.DoubleSide })
  m.userData.finish = leafy ? 'needles' : 'twig'
  return m
}
const pine = spray(true, 125),
  shoots = spray(false, 592)
function branch(parent: Parent, base: T.Vector3, end: T.Vector3, r: number, mat = bark) {
  const obj = mesh(parent, r > 0.069 ? shaft : twig, mat)
  obj.position.lerpVectors(base, end, 0.5)
  obj.scale.set(r, end.distanceTo(base) * 1.031, r)
  obj.quaternion.setFromUnitVectors(vertical, end.clone().sub(base).normalize())
}
export function tree(parent: Parent, x: number, z: number, seed: number) {
  const rng = seeded(seed)
  const root = group(parent, x, 0, z)
  const crown = new V((rng() - 0.5) * 0.19, 2.66 + 1.04 * rng(), (rng() - 0.5) * 0.24)
  const heel = new V(0, -0.08, 0),
    mid = heel.clone().lerp(crown, 0.434)
  branch(root, heel, mid, 0.143, whitewash)
  branch(root, mid, crown, 0.107)
  function limb(a: T.Vector3, b: T.Vector3, width: number, depth: number) {
    branch(root, a, b, width)
    if (depth === 0) {
      const direction = b.clone().sub(a).normalize()
      for (let j = 0; j < 2; j++) {
        const tip = mesh(root, card, shoots)
        tip.position.copy(b).addScaledVector(direction, 0.74)
        tip.quaternion.setFromUnitVectors(vertical, direction)
        tip.rotateY(Math.PI * 0.5 * j + rng() * 0.6)
        tip.scale.set(1.43 + rng() * 0.76, 1.74 + rng() * 0.88, 1)
      }
      return
    }
    const count = depth === 2 ? 4 : 3
    for (let n = 0; n < count; n++) {
      const phi = ((n + rng() * 0.98) * Math.PI * 2) / count
      const from = b.clone().lerp(a, n === 0 ? 0 : 0.25 + 0.67 * rng())
      const d = b.clone().sub(a).normalize()
      d.addScaledVector(new V(Math.sin(phi), 0.12 + 0.56 * rng(), Math.cos(phi)), 0.4 + 1.59 * rng())
      limb(
        from,
        from.clone().add(d.setLength(a.distanceTo(b) * (0.49 + rng() * 0.34))),
        width * (0.452 + rng() * 0.3),
        depth - 1,
      )
    }
  }
  const spread = 0.3 + 0.69 * rng()
  for (let i = 0; i < 5; i++) {
    const yaw = (i + rng() * 0.85) * 1.2566
    const base = crown.clone().lerp(mid, 0.38 * rng())
    const r = spread * (0.45 + 1.18 * rng())
    const end = base.clone().add(new V(r * Math.sin(yaw), 1.23 + rng() * 1.31, r * Math.cos(yaw)))
    limb(base, end, 0.058 + rng() * 0.017, 2)
  }
}
export function hedge(parent: Parent, x: number, z: number, seed: number, conifer = false) {
  const p = group(parent, x, 0, z)
  const rng = seeded(seed)
  const height = conifer ? 4.89 + 1.97 * rng() : 1.72 + 0.39 * rng()
  if (conifer) rod(p, bark, 0, height / 2, 0, 0.077, height)
  for (let i = 0; i < (conifer ? 91 : 18); i++) {
    const yaw = i * 2.4 + rng() * 0.43
    const v = rng()
    const radius = conifer ? (0.26 + 1.24 * (1 - v)) * (0.53 + 0.38 * rng()) : rng() * 0.76
    const part = mesh(p, card, pine)
    part.position.set(
      radius * Math.sin(yaw),
      conifer ? 1.11 + v * (height - 1.42) : height - 0.41 + 0.58 * rng(),
      radius * Math.cos(yaw),
    )
    part.rotation.order = 'YXZ'
    part.rotation.set((conifer ? 0.9 : 0.3) + rng() * 0.76, yaw + 0.72 + rng() * 1.78, rng() - 0.5)
    const sz = conifer ? 1.47 - v * 0.7 : 0.79
    part.scale.set(sz * 1.55, sz * 1.74, 1)
  }
}
