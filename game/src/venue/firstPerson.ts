import * as T from 'three'
import { group, mesh, texture, type Parent, V } from '../geometry'
import { scan, shadow } from './materials'
import { createStride } from './stride'
import { runner } from './footwear'
import { yardElevation } from './forecourt'

const up = new V(0, 1, 0)
const outward = new V(1, 0, 0)
function woven(seams: number[], zipper = false) {
  return texture(768, 1024, (c) => {
    let seed = 41
    const rand = () => {
      seed = (Math.imul(1664525, seed) + 1013904223) >>> 0
      return seed / 4294967296
    }
    c.fillStyle = '#afaca9'
    c.fillRect(0, 0, 768, 1024)
    for (let j = 0; j < 1024; j++) {
      c.fillStyle = 'rgba(65,60,53,' + rand() * 0.157 + ')'
      c.fillRect(0, j, 768, 1)
    }
    for (let i = 0; i < 768; i++) {
      c.fillStyle = 'rgba(238,235,232,' + rand() * 0.198 + ')'
      c.fillRect(i, 0, 1, 1024)
    }
    c.lineWidth = 0.8
    for (let i = -340; i < 257; i++) {
      c.beginPath()
      c.moveTo(i * 3, 0)
      c.lineTo(i * 3 + 1024, 1024)
      c.strokeStyle = '#64636646'
      c.stroke()
    }
    for (const x of seams) {
      c.fillStyle = '#494742'
      c.fillRect(x - 1, 0, 3, 1024)
      for (let i = 0; i < 256; i++)
        for (const s of [-1, 1]) {
          c.fillStyle = '#d4cdc6'
          c.fillRect(x + s * 4, i * 4, 1.4, 2.8)
        }
    }
    if (zipper) {
      c.fillStyle = '#4d4643'
      c.fillRect(377, 0, 14, 1024)
      for (let n = 0; n < 260; n++) {
        c.fillStyle = '#d0c7b0'
        c.fillRect(381 + (n % 2) * 2, n * 4, 5, 3)
      }
    }
  })
}
const twill = new T.MeshStandardMaterial({
  color: 0x818388,
  roughness: 0.86,
  map: woven([192, 576]),
  vertexColors: true,
  normalMap: scan('chair_weave', 1.2, 2, true),
})
const shell = new T.MeshStandardMaterial({
  color: 0x545858,
  map: woven([293, 374, 394, 475], true),
  roughness: 0.74,
  normalMap: scan('leather_white_nor', 1.2, 1.2, true),
})
const teeth = new T.MeshStandardMaterial({ color: 0x726b58, metalness: 0.56, roughness: 0.34 })

// A continuous tapered sleeve spans ankle, knee and hip. The side seams and
// the folds at the cuff follow the limb as the foot rolls through a step.
function trouser(p: Parent, side: number) {
  const around = 36,
    rings = 34
  const g = new T.BufferGeometry()
  const vertices = new T.BufferAttribute(new Float32Array(3 * around * (rings + 1)), 3)
  const uv = [],
    colors = [],
    indices = []
  const widths = [
    0.069, 0.071, 0.072, 0.068, 0.064, 0.066, 0.071, 0.074, 0.073, 0.072, 0.071, 0.073, 0.074, 0.072,
    0.073, 0.079, 0.078, 0.079, 0.078, 0.08, 0.083, 0.087, 0.091, 0.093, 0.095, 0.096, 0.097, 0.098,
    0.101, 0.103, 0.105, 0.106, 0.108, 0.109, 0.11,
  ]
  const sections: [number, number][] = []
  for (let i = 0; i <= rings; i++) {
    const t = i / rings
    for (let k = 0; k < around; k++) {
      const a = (2 * Math.PI * k) / around
      const seam = k % (around / 2) === 0
      const gathers = Math.exp(-t * 6) + 0.4 * Math.exp(-((t - 0.51) ** 2) / 0.017)
      const fold = Math.sin(t * 106 + Math.sin(2 * a + side) * 2.4 + side)
      const wrinkle = 0.003 * Math.sin(7 * a + 34 * t) + 0.0018 * Math.cos(13 * a + 18 * t)
      const r = widths[i] + fold * gathers * 0.0078 + wrinkle + (seam ? 0.0021 : 0)
      sections.push([Math.cos(a) * r, Math.sin(a) * r * (0.99 + 0.26 * t)])
      const c =
        (seam ? 0.72 : 1) +
        0.38 * fold * (gathers + 0.21) -
        (i < 2 ? 0.32 : 0) -
        0.32 * Math.max(0, t - 0.63) * 2 +
        0.041 * Math.sin(a * 6 + side + t * 27)
      colors.push(c, c, c)
      uv.push(((k + 9) % around) / around, t)
      if (!i) continue
      const j = (i - 1) * around + k,
        l = (i - 1) * around + ((k + 1) % around)
      indices.push(j, j + around, l, l, j + around, l + around)
    }
  }
  // Close the waist above both thigh panels, including while pivoting.
  for (let k = 1; k < around - 1; k++) {
    const top = rings * around
    indices.push(top, top + k + 1, top + k)
  }
  g.setAttribute('position', vertices.setUsage(T.DynamicDrawUsage))
  g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  g.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  g.setIndex(indices)
  mesh(p, g, twill)
  // The bounds are constant relative to the camera root, including toe-off.
  g.boundingSphere = new T.Sphere(new V(0, 0.47, 0), 1.1)
  const axis = new V(),
    pole = new V(),
    knee = new V(),
    hem = new V()
  const center = new V(),
    tangent = new V(),
    ex = new V(),
    ez = new V()
  const curve = new T.CatmullRomCurve3([hem, knee, new V()])
  return (ankle: T.Vector3, hip: T.Vector3, yaw: number) => {
    const length = axis.subVectors(ankle, hip).length()
    axis.normalize()
    pole.set(side * 0.115, 0, -1).applyAxisAngle(up, yaw)
    pole.addScaledVector(axis, -axis.dot(pole)).normalize()
    const bend = Math.sqrt(Math.max(0, 0.417 ** 2 - (length * 0.5) ** 2))
    knee.lerpVectors(hip, ankle, 0.5).addScaledVector(pole, bend)
    hem.lerpVectors(ankle, knee, 0.104)
    curve.points[2].copy(hip)
    ex.copy(outward).applyAxisAngle(up, yaw)
    for (let i = 0; i <= rings; i++) {
      curve.getPoint(i / rings, center)
      curve.getTangent(i / rings, tangent)
      ez.crossVectors(ex, tangent).normalize()
      ex.crossVectors(tangent, ez).normalize()
      for (let k = 0; k < around; k++) {
        const j = i * around + k,
          [x, z] = sections[j]
        vertices.setXYZ(
          j,
          center.x + x * ex.x + z * ez.x,
          center.y + x * ex.y + z * ez.y,
          center.z + x * ex.z + z * ez.z,
        )
      }
    }
    vertices.needsUpdate = true
    g.computeVertexNormals()
  }
}
function jacket(p: Parent) {
  const torso = group(p)
  const g = new T.CylinderGeometry(0.182, 0.218, 0.63, 72, 46)
  const positions = g.getAttribute('position')
  for (let i = 0; i < positions.count; i++) {
    const t = positions.getY(i) / 0.63 + 0.5,
      x = positions.getX(i),
      z = positions.getZ(i)
    const theta = Math.atan2(x, z)
    const pinch = 0.045 * Math.cos(13 * theta + 9 * t) + 0.037 * Math.sin(7 * theta + 36 * t)
    const r =
      1 +
      pinch * (1 - t * 0.4) * Math.min(1, Math.abs(x) * 28) +
      0.036 * Math.sin(47 * t + 0.61 * Math.sin(theta * 7)) -
      0.044 * Math.exp(-((t - 0.067) ** 2) / 0.001)
    positions.setXYZ(i, x * r, positions.getY(i), z * r * 0.743)
  }
  g.computeVertexNormals()
  mesh(torso, g, shell, 0, 0.275, 0.006)
  const binding = new T.TorusGeometry(0.22, 0.008, 7, 58)
  binding.rotateX(Math.PI / 2).scale(1, 1, 0.75)
  mesh(torso, binding, shell, 0, -0.037, 0.006)
  const tab = new T.TorusGeometry(0.011, 0.0023, 7, 16)
  tab.scale(0.49, 1, 0.8).rotateX(-0.31)
  mesh(torso, tab, teeth, 0.003, 0.039, -0.165)
  mesh(torso, new T.BoxGeometry(0.009, 0.013, 0.008), teeth, 0, 0.051, -0.16)
  return torso
}

// The lens sits inside the head. Keep the upper silhouette in the sun's
// depth pass without writing geometry into the view through that lens.
function upperShadow(torso: Parent) {
  const invisible = new T.MeshBasicMaterial({ colorWrite: false, depthWrite: false })
  const form = new T.SphereGeometry(1, 16, 12)
  function shape(p: Parent, x: number, y: number, z: number, w: number, h: number, d: number) {
    const part = mesh(p, form, invisible, x, y, z)
    part.scale.set(w, h, d)
    part.castShadow = true
  }
  shape(torso, 0, 0.515, -0.005, 0.244, 0.085, 0.133)
  shape(torso, 0, 0.604, -0.021, 0.076, 0.104, 0.078)
  shape(torso, 0, 0.722, -0.045, 0.097, 0.133, 0.113)
  const arms = [-1, 1].map((side) => {
    const upper = group(torso, side * 0.214, 0.504, 0)
    shape(upper, 0, -0.138, 0, 0.066, 0.202, 0.073)
    const elbow = group(upper, 0, -0.309, 0)
    shape(elbow, 0, -0.114, 0, 0.053, 0.169, 0.061)
    shape(elbow, 0, -0.298, -0.012, 0.041, 0.087, 0.047)
    return { side, upper, elbow }
  })
  return (swing: number) => {
    for (const { side, upper, elbow } of arms) {
      upper.rotation.z = side * 0.138
      upper.rotation.x = 0.107 + side * swing * 0.32
      elbow.rotation.x = -0.28 + side * swing * 0.09
    }
  }
}

export function firstPerson(scene: T.Scene) {
  const root = group(scene)
  root.userData.firstPerson = true
  root.visible = false
  const torso = jacket(root)
  const arms = upperShadow(torso)
  const right = runner()
  const legs = (['left', 'right'] as const).map((name, index) => {
    const side = index * 2 - 1
    const foot = group(root)
    const shoe = side > 0 ? right : right.clone()
    shoe.scale.x = side
    shoe.rotation.y = -side * 0.098
    foot.add(shoe)
    const trouserLeg = trouser(root, side)
    const shade = shadow(root, 0, 0, 0.274, 0.497)
    shade.material = shade.material.clone()
    return { name, side, foot, trouserLeg, shade }
  })
  root.traverse((o) => (o.userData.movable = true))
  const gait = createStride(1.23)
  const previous = new V(),
    sample = new V(),
    hip = new V()
  let active = false
  function reset() {
    active = false
    root.visible = false
  }
  function update(at: T.Vector3, yaw: number, dt: number) {
    if (!active) {
      previous.copy(at)
      gait.reset(at, yaw)
      active = true
    }
    root.position.copy(at)
    const steps = Math.max(1, Math.ceil(dt * 60))
    for (let i = 1; i <= steps; i++)
      gait.advance(sample.lerpVectors(previous, at, i / steps), dt / steps, yaw)
    previous.copy(at)
    const floor = yardElevation(at.x, at.z)
    const { feet, height, sway, movement } = gait.pose
    torso.position.set(sway, height + floor - 0.02, 0.038).applyAxisAngle(up, yaw)
    torso.rotation.y = yaw
    arms(gait.pose.swing)
    for (const { name, side, foot, trouserLeg, shade } of legs) {
      const { position, rotation } = feet[name]
      const ground = yardElevation(position.x, position.z)
      foot.position.subVectors(position, at)
      foot.position.y += ground
      foot.quaternion.copy(rotation)
      hip.set(side * 0.097, height + floor + 0.007 * (1 - movement), 0.043).applyAxisAngle(up, yaw)
      hip.x += sway * Math.cos(yaw)
      hip.z -= sway * Math.sin(yaw)
      trouserLeg(foot.position, hip, yaw)
      shade.position.set(0, 0, -0.056).applyQuaternion(rotation).add(foot.position)
      shade.position.y = ground + 0.005
      shade.rotation.set(-Math.PI / 2, 0, yaw)
      shade.material.opacity = 1 - T.MathUtils.smoothstep(position.y, 0.094, 0.187)
    }
  }
  return { root, reset, update }
}
