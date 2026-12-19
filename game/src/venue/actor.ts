import * as T from 'three'
import { batch, box, group, mesh, texture, type Parent, V } from '../geometry'
import { desk } from './layout'
import type { StridePose } from './stride'
import { hair as hairstyle } from './hair'
import { down, finger, wardrobe } from './figure'
import team from './team.json'
import lines from './lines.json'
import { facialMeshes, complexion } from './portrait'

export type Member = keyof typeof team
export type Pose = {
  gait?: StridePose
  distance?: number
  moving?: boolean
  sit?: number
  wave?: number
  point?: number
  nod?: number
  look?: number
  talking?: boolean
  mouth?: number
  reach?: { point: T.Vector3; weight: number }
}

const fleece = texture(256, 256, (c) => {
  const pixels = c.createImageData(256, 256)
  let seed = 804
  for (let i = 0; i < pixels.data.length; i += 4) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    const shade = 211 + (seed >>> 27)
    pixels.data.set([shade, shade, shade, 255], i)
  }
  c.putImageData(pixels, 0, 0)
})
fleece.wrapS = fleece.wrapT = T.RepeatWrapping
fleece.repeat.set(2, 2)
const materials = new Map<string, T.MeshStandardMaterial>()
function pigment(color: string, kind: 'fabric' | 'plain' | 'solid' | 'shell' = 'plain') {
  const id = kind + color
  if (!materials.has(id)) {
    materials.set(
      id,
      new T.MeshStandardMaterial({
        color,
        vertexColors: kind !== 'plain',
        map: kind === 'fabric' || kind === 'shell' ? fleece : null,
        roughness: kind === 'fabric' ? 0.91 : kind === 'shell' ? 0.64 : 0.69,
      }),
    )
  }
  return materials.get(id)!
}

const up = new V(0, 1, 0)
const dark = pigment('#242532'),
  ivory = pigment('#ebe7df'),
  denim = pigment('#273041', 'fabric')
const shirt = pigment('#dadde3', 'fabric'),
  leather = pigment('#26262b', 'fabric')
const quilted = [down(false), down(true)]
const detailed = wardrobe(false),
  crowd = wardrobe(true)
const round = new T.SphereGeometry(1, 12, 8)
const simple = new T.SphereGeometry(1, 7, 5)
const frame = new T.TorusGeometry(0.027, 0.0018, 6, 32)

const straps = [-1, 1].map((s) => {
  const strap = new T.PlaneGeometry(1, 1, 1, 4)
  const profile = [
    [0.069, 0.51, -0.094],
    [0.067, 0.443, -0.123],
    [0.048, 0.352, -0.139],
    [0.029, 0.27, -0.136],
    [0.008, 0.218, -0.144],
  ]
  profile.forEach(([x, y, z], i) => {
    strap.attributes.position.setXYZ(i * 2, s * x + 0.005, y, z)
    strap.attributes.position.setXYZ(i * 2 + 1, s * x - 0.005, y, z)
  })
  strap.computeVertexNormals()
  return strap
})
export const badgeFor = (name: string) =>
  new T.MeshStandardMaterial({
    map: texture(192, 256, (c) => {
      const sky = c.createLinearGradient(0, 0, 0, 256)
      sky.addColorStop(0, '#142242')
      sky.addColorStop(0.5, '#5683ba')
      sky.addColorStop(0.8, '#ffa653')
      sky.addColorStop(1, '#29405d')
      c.fillStyle = sky
      c.fillRect(0, 0, 192, 256)
      c.fillStyle = '#fff'
      c.font = 'bold 25px Arial'
      c.fillText('HackFlows', 18, 63)
      c.font = '14px Arial'
      c.fillText('QINGDAO   S1', 20, 88)
      c.fillRect(18, 129, 156, 38)
      c.fillStyle = '#08162b'
      c.font = 'bold 20px Arial'
      c.fillText(name, 28, 155, 138)
    }),
  })
const tag = badgeFor('LocalMind')
function oval(
  parent: Parent,
  mat: T.Material,
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  d: number,
  guest = false,
) {
  const item = mesh(parent, guest ? simple : round, mat, x, y, z)
  item.scale.set(w, h, d)
  return item
}

export function makeHead(parent: Parent, member: Member, guest: boolean, variation: number) {
  const { cut, hair, skin, glasses } = team[member]
  const head = group(parent, 0, 0.647, -0.071)
  const hairCut = member === 'far' || (guest && variation % 4 === 2 && cut === 'crop') ? 'part' : cut
  const dye = variation % 6 === 4 ? '#4e3930' : variation % 9 === 3 ? '#1c1918' : hair
  hairstyle(head, hairCut, dye, guest)
  const style = { player: 0, aisle: 1, window: 2, near: 3, far: 4 }[member]
  const variants = style % 2 === 0 ? [0, 2, 4, 5] : [1, 3]
  const id = variation ? variants[(style + variation) % variants.length] : style
  const face = mesh(head, facialMeshes[Number(guest)][id], complexion)
  if (cut === 'bob' || cut === 'bun') {
    head.scale.set(0.93, 0.97, 0.963)
  }
  if (cut === 'bun') oval(head, pigment(hair), 0, 0.09, 0.098, 0.055, 0.052, 0.05, guest)

  if (variation) {
    head.scale.x *= 0.965 + (variation % 9) * 0.009
    head.scale.y *= 0.96 + (variation % 7) * 0.014
  }
  const detail = group(head)
  for (const s of [-1, 1]) {
    oval(detail, pigment(skin), s * 0.076, -0.017, -0.014, 0.013, 0.029, 0.018, guest)
    if (!guest) oval(detail, pigment('#935e48'), s * 0.085, -0.017, -0.014, 0.005, 0.018, 0.009)
    if (!guest && glasses) {
      mesh(detail, frame, dark, s * 0.033, 0.0004, -0.099).scale.y = 0.76
      box(detail, dark, s * 0.068, 0.005, -0.046, 0.003, 0.004, 0.122).rotation.y = s * 0.12
    }
  }
  if (!guest && glasses) box(detail, dark, 0, 0.004, -0.099, 0.017, 0.002, 0.003)
  if (!guest) batch(detail)
  return { head, face }
}

// Two-bone IK. The pole defines the direction of the elbow or knee.
// Solve from absolute targets on every frame, including a backwards scrub.
function limb(
  parent: Parent,
  material: T.Material,
  first: T.BufferGeometry,
  last: T.BufferGeometry,
  length: number,
) {
  const a = mesh(parent, first, material),
    b = mesh(parent, last, material)
  const axis = new V(),
    vertical = new V(),
    mid = new V(),
    delta = new V()
  function placeLink(link: T.Mesh, from: T.Vector3, to: T.Vector3) {
    delta.subVectors(to, from)
    link.position.copy(from)
    link.scale.y = delta.length()
    link.quaternion.setFromUnitVectors(up, delta.normalize())
  }
  return (start: T.Vector3, end: T.Vector3, pole: T.Vector3, clearance = 0) => {
    const side = Math.sign(pole.x)
    const distance = axis.subVectors(end, start).length()
    const height = Math.sqrt(Math.max(0, length * length - (distance * distance) / 4))
    axis.normalize()
    pole.addScaledVector(axis, -pole.dot(axis)).normalize()
    mid.lerpVectors(start, end, 0.5)
    if (clearance && mid.y + pole.y * height < clearance) {
      // Rotate around the shoulder-wrist axis until the sleeve clears the desk.
      // The elbow stays on its IK circle, preserving both bone lengths.
      vertical.copy(up).addScaledVector(axis, -axis.y)
      const extent = vertical.length() * height
      if (extent > 1e-6) {
        const rise = T.MathUtils.clamp((clearance - mid.y) / extent, -1, 1)
        pole
          .crossVectors(axis, up)
          .normalize()
          .multiplyScalar(side * Math.sqrt(1 - rise * rise))
        pole.addScaledVector(vertical.normalize(), rise)
      }
    }
    mid.addScaledVector(pole, height)
    placeLink(a, start, mid)
    placeLink(b, mid, end)
  }
}

const ribbing = new T.LatheGeometry(
  [
    [0.002, -0.47],
    [0.8, -0.48],
    [0.9, -0.4],
    [0.94, -0.25],
    [1, 0.3],
    [0.92, 0.46],
    [0.05, 0.5],
  ].map(([r, y]) => new T.Vector2(r, y)),
  28,
)

function makeHand(parent: Parent, side: number, color: string, guest: boolean) {
  const hand = group(parent)
  mesh(hand, guest ? crowd.palm : detailed.palm, pigment(color, 'solid'))
  if (guest) {
    hand.scale.z = 1.43
    return { hand, fingers: null }
  }
  const skin = pigment(color, 'solid')
  const cuff = mesh(hand, ribbing, dark, 0, 0, 0)
  cuff.scale.set(0.036, 0.028, 0.026)
  cuff.rotation.x = Math.PI / 2
  const fingers = group(hand, 0, 0, -0.074)
  for (let i = 0; i < 4; i++) {
    const digit = mesh(
      i === 0 ? hand : fingers,
      finger,
      skin,
      side * (i - 1.5) * 0.018,
      0,
      i === 0 ? -0.074 : 0,
    )
    digit.scale.y = [0.94, 1, 0.93, 0.73][i]
    digit.rotation.set(-1.69, -side * (i - 1.5) * 0.05, 0, 'YXZ')
  }
  const thumb = mesh(hand, finger, skin, -side * 0.024, -0.009, -0.025)
  thumb.scale.set(1.26, 0.86, 1.26)
  thumb.rotation.set(-1.77, side * 0.43, 0, 'YXZ')
  batch(fingers)
  batch(hand)
  return { hand, fingers }
}

export function actor(
  scene: Parent,
  member: Member,
  guestColor?: string,
  visitor?: { coat: string; en: string },
) {
  const style = team[member]
  const guest = guestColor !== undefined,
    pattern = guest ? crowd : detailed
  const tint = new T.Color(visitor?.coat ?? guestColor ?? style.coat)
  if (visitor) tint.lerp(new T.Color('#4e5358'), 0.62).multiplyScalar(0.72)

  const root = group(scene),
    spine = group(root)
  const variation = parseInt((visitor?.coat ?? guestColor ?? '').slice(-2), 16) || 0
  const jacket =
    guest || visitor ? variation % 4 < 2 : member === 'player' || member === 'aisle' || member === 'near'
  const layers = jacket ? quilted[Number(guest)] : pattern
  const coat = pigment('#' + tint.getHexString(), jacket ? 'shell' : 'fabric')
  const width =
    { player: 1, aisle: 0.91, window: 1.04, near: 0.93, far: 0.97 }[member] + (variation % 7) * 0.015
  if (guest) spine.scale.y = 0.935 + (variation % 11) * 0.011
  mesh(spine, layers.coat, coat).scale.x = width
  if (jacket) {
    mesh(spine, quilted[Number(guest)].collar, coat).scale.x = width
    box(spine, dark, 0, 0.226, -0.146, 0.012, 0.401, 0.009)
    box(spine, dark, 0, 0.471, -0.131, 0.012, 0.092, 0.007).rotation.x = 0.31
    if (!guest) {
      box(spine, ivory, 0, 0.406, -0.155, 0.009, 0.032, 0.004)
      box(spine, ivory, 0.103, 0.351, -0.13, 0.043, 0.013, 0.003).rotation.y = -0.36
    }
    if (variation % 2 === 0 && member !== 'near')
      mesh(spine, pattern.hood, coat).scale.set(width, 1, 1.24)
  } else if (member !== 'far' && variation % 2 === 0) mesh(spine, pattern.hood, coat).scale.x = width
  mesh(spine, pattern.hips, denim)
  mesh(spine, pattern.neck, pigment(style.skin, 'solid'))
  const { head, face } = makeHead(spine, member, guest, variation)
  const phase = Object.keys(team).indexOf(member) * 1.97 + variation * 0.09
  for (const strap of straps) mesh(spine, strap, dark).scale.z = jacket ? 1.17 : 1
  const badge = box(
    spine,
    guest ? ivory : visitor ? badgeFor(visitor.en) : tag,
    0,
    0.174,
    jacket ? -0.168 : -0.141,
    0.076,
    0.101,
    0.005,
  )
  const sides = [-1, 1].map((s) => {
    const foot = group(root)
    mesh(foot, pattern.shoe, leather)
    mesh(foot, pattern.sole, shirt)
    if (!guest) {
      for (let i = 0; i < 4; i++) {
        box(foot, ivory, 0, -0.009 - i * 0.007, -0.066 - i * 0.011, 0.068, 0.003, 0.004).rotation.y =
          0.09 * (i % 2 ? 1 : -1)
      }
      batch(foot)
    }
    return {
      s,
      foot,
      ...makeHand(root, s, style.skin, guest),
      arm: limb(root, coat, layers.upper, layers.lower, 0.279),
      leg: limb(root, denim, pattern.thigh, pattern.shin, 0.421),
    }
  })
  const a = new V(),
    pole = new V(),
    target = new V()
  const inverse = new T.Quaternion()
  const lerp = T.MathUtils.lerp
  function pose(time: number, opts: Pose = {}) {
    const {
      distance = 0,
      moving,
      sit = 0,
      wave = 0,
      point = 0,
      reach,
      talking,
      look = 0,
      nod = 0,
    } = opts
    const step = distance / 0.72
    const gait = opts.gait
    const swing = gait?.swing ?? (moving ? Math.cos(step * Math.PI) : 0)
    const breath = 0.0035 * Math.sin(time * 2.14 + phase)
    const forward = reach?.weight ?? 0
    if (gait) {
      spine.position.set(gait.sway, gait.height + breath, 0)
      inverse.copy(root.quaternion).invert()
    } else spine.position.set(0.018 * swing, lerp(0.926 - 0.065 * swing * swing, 0.548, sit) + breath, 0)
    spine.rotation.set(
      -0.04 -
        (gait?.lean ?? 0) -
        (0.113 + 0.052 * Math.sin(phase)) * sit -
        0.135 * forward +
        0.08 * wave,
      -0.11 * swing + look * 0.16,
      -0.035 * swing + 0.032 * sit * Math.sin(phase * 2),
    )
    badge.rotation.set(0.04 + 0.15 * Math.abs(swing), 0, 0.084 * swing + 0.04 * Math.sin(phase))
    // Short, asymmetrical glances to the person speaking and back to a desk.
    const glance = Math.tanh(3.8 * Math.sin(time * 1.86 + phase)) * Math.sin(0.71 * time + phase)
    // Shape the gaze to each recorded cue without accumulating state when scrubbing.
    const age = time - lines[member].at
    const cue =
      guest || visitor
        ? 0
        : T.MathUtils.smootherstep(age, -0.34, 0.08) * (1 - T.MathUtils.smootherstep(age, 2.29, 2.96))
    const live = talking && (age < -0.34 || age > 2.96)
    const attention = 0.18 + 0.68 * Math.max(wave, cue, live ? 0.82 : 0)
    const bias = member === 'window' && !guest && !visitor ? 0.11 : 0
    head.rotation.y = look + bias + Math.sin(time * 1.3 + phase) * 0.033 + glance * 0.062
    head.rotation.z = (0.025 + 0.028 * attention) * Math.sin(time * 1.95 + phase)
    head.rotation.x =
      nod +
      (talking ? 0.035 * Math.sin(time * 8 + phase) : 0) +
      breath * 2 -
      (0.2 + 0.069 * Math.sin(phase) - attention * 0.24) * sit +
      0.115 * wave +
      0.13 * Math.abs(look) -
      0.09 * forward
    if (face.morphTargetInfluences) {
      const blink = (time + phase + 0.3) % (3.1 + 0.24 * phase)
      face.morphTargetInfluences[0] = talking
        ? (opts.mouth ?? Math.abs(Math.sin(time * 13.1 + phase)) * (0.68 + 0.27 * Math.cos(time * 5.4)))
        : 0
      face.morphTargetInfluences[2] = Math.min(
        1,
        wave * 0.87 + attention * (0.45 + 0.21 * Math.sin(time * 3.9)),
      )
      face.morphTargetInfluences[1] = 1 - T.MathUtils.smoothstep(Math.abs(blink - 0.1), 0.025, 0.094)
    }
    spine.updateMatrix()
    // Even if a teammate turns in the chair the keyboard stays square to
    // the table. Fold the yaw into the desk's two possible orientations.
    const deskYaw = (Math.round(root.rotation.y / Math.PI) * Math.PI - root.rotation.y) * sit
    for (const { s, foot, hand, fingers, leg, arm } of sides) {
      if (gait) {
        const ankle = s < 0 ? gait.feet.left : gait.feet.right
        foot.position.copy(ankle.position).sub(root.position).applyQuaternion(inverse)
        foot.quaternion.multiplyQuaternions(inverse, ankle.rotation)
      } else {
        // The guided tour is seekable, so its pose must depend only on the timeline.
        const cycle = (step + (s < 0 ? 1 : 0)) % 2
        const lift = moving && cycle > 1 ? Math.sin((cycle - 1) * Math.PI) : 0
        const stride = cycle <= 1 ? cycle : T.MathUtils.smootherstep(2 - cycle, 0, 1)
        foot.position.set(
          s * (0.105 + sit * 0.031),
          0.09 + 0.104 * lift,
          lerp(moving ? 0.72 * (stride - 0.5) : 0, -0.392 + 0.12 * Math.sin(phase + s), sit),
        )
        foot.rotation.set(-0.28 * lift, -s * 0.097, 0)
      }
      leg(a.set(0.092 * s, 0, 0).add(spine.position), foot.position, pole.set(0.087 * s, 0, -1))
      const typing =
        (guest || member !== 'player') && !talking ? sit * Math.sin(time * 14 + s * 6.9 + phase) : 0
      const rest = member === 'player' && !guest
      const wrist = hand.position
        .set(
          s * lerp(gait ? 0.249 : 0.278, rest ? 0.27 : 0.088, sit),
          lerp(
            gait ? gait.height - 0.124 + 0.044 * swing * swing : 0.819 + 0.08 * swing * swing,
            desk.height + 0.065 + 0.004 * typing,
            sit,
          ),
          lerp(
            -0.059 + s * (gait ? 0.19 : 0.257) * swing,
            -(desk.chair - desk.laptop - (rest ? 0.33 : 0.25)),
            sit,
          ),
        )
        .applyAxisAngle(up, deskYaw)
      hand.rotation.set(
        lerp(-1.44, -0.246 + 0.027 * typing, sit),
        deskYaw + 0.12 * s * sit * (rest ? forward : 1),
        -s * 1.33 * (1 - sit),
        'YXZ',
      )
      if (fingers) fingers.rotation.x = -0.073 * typing - (s === 1 ? 1.8 * point : 0)
      if (s === 1 && wave) {
        wrist.lerp(target.set(0.36 + 0.042 * Math.sin(time * 9), 1.381, -0.219), wave)
        hand.rotation.order = 'ZXY'
        hand.rotation.x = lerp(hand.rotation.x, 1.41, wave)
        hand.rotation.y = lerp(hand.rotation.y, -0.15, wave)
        hand.rotation.z = lerp(hand.rotation.z, -0.16 - 0.25 * Math.sin(time * 9 - 0.48), wave)
      }
      if (s === 1 && point) {
        wrist.lerp(target.set(0.19, 1.04, -0.56), point)
        hand.rotation.x = lerp(hand.rotation.x, -0.4, point)
      }
      if (s === 1 && reach) {
        const lip = target.set(0, -0.017, -0.154).applyEuler(hand.rotation)
        wrist.lerp(lip.negate().add(reach.point), forward)
      }
      a.set(s * 0.179 * width, 0.404, -0.008).applyMatrix4(spine.matrix)
      const clearance = sit * (desk.height + 0.031 + 0.047 * forward)
      // Bend relaxed elbows behind the body. A raised hand needs room to the side.
      if (gait && s * wave <= 0 && s * point <= 0) pole.set(s * 0.12, -0.38, 1)
      else pole.set(s * 0.33, -1, 0.31)
      arm(a, wrist, pole, clearance)
    }
  }
  pose(0)
  return { root, pose, head }
}
