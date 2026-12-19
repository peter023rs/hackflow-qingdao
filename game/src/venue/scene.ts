import { approach as yard } from './forecourt'
import * as T from 'three'
import { V } from '../geometry'
import { actor, type Member } from './actor'
import { buildHall } from './hall'
import { attendee } from './attendee'
import lines from './lines.json'
import { shadow } from './materials'
import { desk, lobby, hinge, lidHeight, seat, startZ, blocked, turnZ } from './layout'
import { lighting } from './light'
import type { Visitor } from './projects'
import { pedestrians } from './pedestrians'
import type { LiveAction } from './living'
import { cameraPipeline } from './camera'
import { firstPerson } from './firstPerson'
import { bodyCamera } from './bodyCamera'
import { judgeStand } from './judgeStand'
import { desktop } from './graphics'

export const duration = 20.5,
  arrival = 9.6
const { clamp, smootherstep: smooth, lerp } = T.MathUtils
const origin = new V(0, 0, startZ),
  aisle = new V(0.26, 0, turnZ)
const atDesk = new V(seat.x, 0, seat.z - 0.16)
const end = new V(hinge.x, hinge.y, hinge.z)
const across = new V(1, 0, 0)
const track = (from: T.Vector3) =>
  new T.CatmullRomCurve3([from.clone(), new V(seat.x - 0.94, 0, seat.z - 0.09), atDesk])
const standard = track(aisle)
// Count only the ground covered on screen, omitting the gaps between shots.
function footsteps(t: number) {
  return (
    Math.min(t, 1.9) * 2.13 +
    clamp(t - 1.9, 0, 1.44) * 1.84 +
    clamp(t - 3.34, 0, 1.6) * 1.825 +
    clamp(t - 4.94, 0, 1.59) * (3.13 / 1.59) +
    clamp(t - 6.53, 0, arrival - 6.53) * (5.03 / (arrival - 6.53))
  )
}
const walkDistance = footsteps(arrival)
const chairDistance = 0.43

export function createVenue(canvas: HTMLCanvasElement) {
  let quality = localStorage.getItem('venue-quality') ?? localStorage.getItem('vault-quality') ?? 'high'

  const renderer = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' })
  const scene = new T.Scene()
  const camera = new T.PerspectiveCamera(56, 1, 0.053, 235)
  const { people, chairAtDesk, lid, animate, visibility, screenLight } = buildHall(scene)
  const player = actor(people, 'player')
  shadow(player.root, 0, 0, 0.89, 0.8)
  const crowd = pedestrians(people)
  const standScene = judgeStand(scene)
  const others = (
    [
      ['aisle', 0, -1],
      ['near', 1, 1],
      ['window', 1, -1],
      ['far', 2, -1],
    ] as const
  ).map(([id, i, side]) => {
    const a = attendee(people, id)
    a.root.position.set(seat.x + (i * desk.width) / 2, 0, seat.z + (side - 1) * desk.chair)
    // Keep the keyboard pose square to the desk. Turn the head toward each speaker.
    a.root.rotation.y = side < 0 ? Math.PI : 0
    return { id, ...a }
  })
  const body = firstPerson(scene)
  const { bounce, update, key } = lighting(scene, renderer)
  const render = cameraPipeline(renderer, scene, camera, key)
  function setQuality(value: string) {
    quality = value
    localStorage.setItem('venue-quality', quality)
    resize()
  }
  let approach = standard,
    joinAngle = -0.27,
    joinStep = walkDistance
  const position = player.root.position
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches
  const mount = bodyCamera(reduced)

  // A Retina window at 1920 × 1080 has the same backing store as a 4K
  // desktop at 100% scale. Size the canvas once, in physical pixels.
  const gl = renderer.getContext()
  const targetLimit = Math.min(
    renderer.capabilities.maxTextureSize,
    gl.getParameter(gl.MAX_RENDERBUFFER_SIZE),
  )
  const [maxWidth, maxHeight] = gl.getParameter(gl.MAX_VIEWPORT_DIMS)
  const coarse = matchMedia('(pointer: coarse)')
  function resize() {
    const w = Math.max(1, innerWidth),
      h = Math.max(1, innerHeight)
    camera.aspect = w / h
    const screenScale = Math.max(1, 1.19 / camera.aspect, camera.aspect / 2.5)
    desktop.map!.repeat.setScalar(screenScale)
    desktop.map!.offset.setScalar((1 - screenScale) / 2)
    const high = coarse.matches ? 2_550_000 : 4096 * 2160
    const budget = quality === 'native' ? Infinity : quality === 'low' ? 1_000_000 : high
    const ratio = Math.min(
      devicePixelRatio,
      Math.sqrt(budget / (w * h)),
      Math.min(targetLimit, maxWidth) / w,
      Math.min(targetLimit, maxHeight) / h,
    )
    renderer.setDrawingBufferSize(w, h, ratio)
  }
  resize()
  function shoot(eye: T.Vector3, target: T.Vector3, fov: number) {
    visibility(eye.x, eye.z)
    // Keep the local body out of cached lighting and environment captures.
    const walking = body.root.visible
    body.root.visible = false
    update(eye, quality)
    body.root.visible = walking
    camera.position.copy(eye)
    camera.lookAt(target)
    camera.fov = fov
    camera.updateProjectionMatrix()
  }

  function laptopScreen() {
    const center = new V(0, lidHeight / 2, 0.01).applyAxisAngle(across, lid.rotation.x).add(end)
    const normal = new V(0, 0, 1).applyAxisAngle(across, lid.rotation.x)
    const distance = (0.121 / Math.tan((21 * Math.PI) / 180)) * Math.min(1, 1.775 / camera.aspect)
    return { center, eye: center.clone().addScaledVector(normal, distance) }
  }

  // Match the recording's sequence of turns, compressing the long walks
  // between landmarks with cuts. Keep the seated handoff continuous.
  function cameraAt(t: number) {
    const narrow = clamp(1.3 - camera.aspect, 0, 1)
    const phase = (footsteps(t) * Math.PI) / 0.72
    const bob = reduced ? 0 : Math.sin(phase * 2) * 0.012
    const sway = reduced ? 0 : Math.cos(phase) * 0.017
    if (t < 1.9) {
      const a = smooth(t, 0, 2.55)
      shoot(
        new V(-14.49 + a * 0.43, 1.63 + bob, 52.48 - 2.13 * t),
        new V(-14.32 + a * 0.89, 3.03 - a * 1.11, 34.3),
        33 + narrow * 54,
      )
    } else if (t < 3.34) {
      shoot(
        new V(lobby.tunnel + sway, 1.58 + bob, 31.43 - (t - 1.9) * 1.84),
        new V(-12.96, 1.32, 18),
        61 + narrow * 17,
      )
    } else if (t < 4.94) {
      const a = (t - 3.34) / 1.6
      shoot(new V(-10.57 + a * 2.92, 1.61 + bob, 19.42 + sway), new V(-2, 1.62, 21.95), 63 + narrow * 14)
    } else if (t < 6.53) {
      const a = (t - 4.94) / 1.59
      shoot(
        new V(-0.12 + sway - 0.54 * a, 1.52 + bob - 0.24 * a, 16.38 - a * 3.13),
        new V(0.44 + smooth(a, 0, 1.38) * (11 - narrow * 6), 1.58, -5.2),
        61 + narrow * 15,
      )
    } else if (t < arrival) {
      const a = (t - 6.53) / (arrival - 6.53)
      shoot(
        new V(-0.48 + sway + 0.51 * a, 1.48 + bob - 0.19 * a, 8.14 - a * 5.03),
        new V(1.18 + a * 0.63, 1.18, 0.88),
        47 - a * 4 + narrow * 31,
      )
    } else if (t < 12.5) {
      const a = smooth(t, 9.6, 12.78)
      shoot(
        new V(
          -0.73 + 0.77 * a - narrow * 0.82,
          1.72 + 0.15 * a,
          seat.z + 1.48 - a * 0.56 + Math.max(0, approach.points[0].z - aisle.z) * (1 - a),
        ),
        new V(2.06 + a * 0.29, 1.05, seat.z - 0.77),
        46 - 2 * a + narrow * 42,
      )
    } else if (t < 15.5) {
      const a = smooth(t, 12.16, 15.95)
      shoot(
        new V(1.46 + a * 0.22, 1.204 + a * 0.046, seat.z - 0.19),
        new V(2.67 + a * 0.23, 1.145, seat.z - 1.7),
        33 + narrow * 38,
      )
    } else {
      const open = smooth(t, 15.5, 17.97),
        zoom = smooth(t, 18.02, duration)
      const { center, eye: dolly } = laptopScreen()
      const target = center.lerp(new V(seat.x - 0.038, 0.9, hinge.z + 0.07), 1 - zoom)
      const eye = new V(seat.x - 1.23 + open * 0.93, 1.27 - 0.135 * open, seat.z + 0.06 - open * 0.438)
      shoot(eye.lerp(dolly, zoom), target, 42 + (1 - zoom) * (14 + narrow * 35))
    }
  }

  function room(
    time: number,
    t: number,
    speaker?: Member,
    live?: LiveAction,
    walking = false,
    mouth = live?.mouth,
    tour = false,
  ) {
    body.root.visible = walking
    standScene.root.visible = walking
    standScene.judge.root.visible = people.visible
    if (walking && people.visible) standScene.judge.pose(time, {})
    crowd.layer.visible = walking
    const focus = others.find((a) => a.id === speaker)?.root.position ?? position
    for (const person of others) {
      const turn = smooth(t, 5.8, 7.1)
      const acting = live && person.id === speaker ? live : undefined
      const elapsed = t - lines[person.id].at
      const cue =
        tour && elapsed >= 0 && elapsed < 2.8
          ? {
              gesture:
                person.id === 'aisle'
                  ? ('wave' as const)
                  : person.id === 'window'
                    ? ('point' as const)
                    : ('talk' as const),
              elapsed,
              duration: 2.8,
              mouth: person.id === speaker ? mouth : 0,
            }
          : acting
      const target = acting ? position : focus
      const offset = person.root.position
      const angle = Math.atan2(offset.x - target.x, offset.z - target.z) - person.root.rotation.y
      const gaze = clamp(Math.atan2(Math.sin(angle), Math.cos(angle)), -0.86, 0.86)
      person.pose(time, {
        cue,
        timeline: tour,
        listening: !!live,
        look: live ? gaze : person.id === 'near' ? 0.82 * turn : -0.5 * turn,
      })
    }
    chairAtDesk.position.z = seat.z + chairDistance * (1 - smooth(t, 13.37, 14.67))
    lid.rotation.x = lerp(Math.PI / 2, -0.2, smooth(t, 16.52, 17.99))
    screenLight.intensity = 0.047 * smooth(t, 17.02, 17.76)
    animate(time, walking)
  }

  let chatBlend = 0
  const conversationTarget = new V()
  function reset() {
    chatBlend = 0
    for (const person of others) person.reset()
    position.copy(origin)
    player.root.visible = false
    player.root.rotation.y = 0
    mount.reset()
    body.reset()
    joinAngle = -0.27
    approach = standard
    joinStep = walkDistance
  }
  function join() {
    approach = track(position)
    joinAngle = Math.atan2(Math.sin(mount.yaw), Math.cos(mount.yaw))
    joinStep = mount.distance
  }
  function tour(t: number, time: number, speaker?: Member, mouth?: number) {
    player.root.visible = t >= arrival
    let distance: number
    if (t < arrival) {
      const progress = t / arrival
      position.lerpVectors(origin, aisle, progress)
      player.root.rotation.y = -0.02 - 0.25 * smooth(t, 8.85, arrival)
      distance = footsteps(t)
    } else {
      const p = clamp((t - arrival) / 2.57, 0, 1)
      approach.getPointAt(p, position)
      const turn = smooth(t, arrival, arrival + 0.64)
      player.root.rotation.y = lerp(joinAngle, -1.38, turn) * (1 - smooth(t, 11.13, 12.28))
      distance = joinStep + approach.getLength() * p
    }
    room(time, t, speaker, undefined, false, mouth, true)
    const sit = smooth(t, 12.14, 13.4)
    position.z += sit * (chairAtDesk.position.z - atDesk.z)
    const reach = smooth(t, 15.64, 16.47) * (1 - smooth(t, 18.01, 18.58))
    const point = new V(0.126, lidHeight, 0).applyAxisAngle(new V(1, 0, 0), lid.rotation.x)
    point.add(end).sub(position)
    player.pose(time, {
      distance,
      moving: t > 0 && t < 12.16,
      sit,
      reach: { point, weight: reach },
      look: -0.38 * smooth(t, 5.7, 6.9) * (1 - smooth(t, 9.34, 10.28)),
      talking: speaker === 'player',
      mouth,
    })
    cameraAt(t)
    const focus =
      t < 6.53
        ? t >= 4.94
          ? 13.5
          : t > 3.34
            ? 5.75
            : 0
        : t < arrival
          ? camera.position.distanceTo(others[0].root.position) * 0.92
          : t < 12.5
            ? 3.1
            : t < 15.5
              ? 1.84
              : camera.position.distanceTo(end)
    render(quality, t >= 18.24 ? 0 : focus)
    return distance
  }
  function stand() {
    reset()
    position.copy(aisle)
    mount.reset(0, -0.12)
  }
  function table(time: number, live?: LiveAction, zoom = 0) {
    const z = seat.z
    player.root.visible = true
    position.set(seat.x, 0, z)
    player.root.rotation.y = 0
    room(time, 18, live?.speaker === 'visitor' ? undefined : live?.speaker, live)
    player.pose(time, { sit: 1, look: -0.38 })
    const narrow = clamp(1.3 - camera.aspect, 0, 1)
    const eye = new V(seat.x - 2.1 - narrow, 2.42, z + 0.16)
    const target = new V(seat.x + 0.86, 0.77 + narrow * 0.18, z - desk.chair)
    const fov = 43 + narrow * 37
    if (zoom > 0) {
      const screen = laptopScreen()
      const p = smooth(zoom, 0, 1)
      eye.lerp(screen.eye, p)
      target.lerp(screen.center, p)
      shoot(eye, target, lerp(fov, 42, p))
    } else shoot(eye, target, fov)
    render(quality)
    const person = others.find((a) => a.id === live?.speaker)
    if (!person) return
    const pin = person.head.getWorldPosition(new V())
    pin.y += 0.18
    pin.project(camera)
    return { x: 50 + pin.x * 50, y: 50 - pin.y * 50 }
  }
  function teammate(x: number, y: number) {
    const ray = new T.Raycaster()
    ray.setFromCamera(new T.Vector2((2 * x) / innerWidth - 1, 1 - (2 * y) / innerHeight), camera)
    const hit = ray.intersectObjects(others.map((person) => person.root))[0]
    if (!hit) return
    return others.find((person) => person.root.getObjectById(hit.object.id))?.id
  }
  function title(time: number) {
    room(time, 18)
    position.copy(origin)
    player.root.visible = false
    const narrow = clamp(1.3 - camera.aspect, 0, 1)
    const drift = Math.sin(time * 0.13)
    const portrait = smooth(narrow, 0.06, 0.72)
    shoot(
      new V(-0.84 + drift * 0.09, 1.305 + 0.016 * drift, 3.66 + portrait * 1.39),
      new V(1.61 + portrait * 0.62, 1.2 - portrait * 0.34, 1.02),
      33 + portrait * 24,
    )
    render(quality, 3.57 + portrait * 1.17)
  }
  function walk(dx: number, dz: number, dt: number, time: number, visitor?: Visitor, live?: LiveAction) {
    room(time, people.visible ? 0 : 18, undefined, undefined, true)
    const { eye, stance, direction, roll, distance } = mount.advance(position, dx, dz, dt)
    body.update(stance, mount.yaw, dt)
    player.root.visible = false
    if (people.visible) crowd.move(time, dt, position, visitor, live)
    // Ease into eye contact and return to the player's own view after the chat.
    const step = reduced ? 1 : dt / 0.38
    chatBlend = clamp(chatBlend + (visitor ? step : -step), 0, 1)
    const blend = smooth(chatBlend, 0, 1)
    if (visitor) conversationTarget.copy(crowd.location(visitor)).setY(1.36)
    if (blend > 0) {
      const back = eye.clone().sub(conversationTarget).setY(0)
      const separation = back.length()
      if (separation < 1.55) {
        const offset = back.normalize().multiplyScalar((1.55 - separation) * blend)
        if (!blocked(eye.x + offset.x, eye.z + offset.z)) eye.add(offset)
      }
      direction.lerp(conversationTarget.clone().sub(eye).normalize(), blend).normalize()
    }
    const narrow = camera.aspect < 1
    // Keep a fixed wide lens when walking in either direction. Cinematic
    // focal lengths belong to the intro. Moving down the aisle must not zoom.
    const field = narrow ? 78 : 57.5
    shoot(eye, eye.clone().add(direction), lerp(field, narrow ? 59 : 49, blend))
    camera.rotateZ(roll * (1 - blend))
    render(quality, visitor && blend > 0.99 ? eye.distanceTo(conversationTarget) : 0)
    return {
      distance,
      nearby: visitor || !people.visible ? undefined : crowd.nearby(camera, position),
      near: position.distanceTo(aisle) < 1.42,
    }
  }
  function pickJudge(x: number, y: number) {
    const ray = new T.Raycaster()
    ray.setFromCamera(new T.Vector2((2 * x) / innerWidth - 1, 1 - (2 * y) / innerHeight), camera)
    ray.far = 6
    return ray.intersectObject(standScene.root).length > 0
  }
  function booth(time: number, elapsed: number, replying: boolean) {
    body.root.visible = false
    const { root, judge } = standScene
    root.visible = judge.root.visible = true
    crowd.layer.visible = false
    judge.pose(time, { listening: true, cue: { gesture: replying ? 'nod' : 'wave', elapsed } })
    const compact = innerWidth < 760
    const distance = compact
      ? Math.max(3.24, 1.54 / camera.aspect)
      : Math.max(2.85, 4.36 / camera.aspect)
    const eye = root.position.clone().add(new V(0, 1.54, distance))
    const offset = compact ? -0.36 : 0.115 * distance * camera.aspect
    shoot(
      eye,
      root.position.clone().add(new V(offset, compact ? 1.54 - distance * 0.405 : 1.28, 0)),
      compact ? 66 : 43,
    )
    render(quality, distance)
  }
  function street() {
    position.set(yard.x, 0, yard.z + yard.start)
    mount.reset(-Math.atan2(lobby.tunnel - yard.x, yard.start), 0.076)
  }
  reset()
  return {
    setPeople: (on: boolean) => {
      people.visible = on
    },
    resize,
    reset,
    join,
    tour,
    title,
    walk,
    look: mount.look,
    bounce,
    table,
    stand,
    booth,
    pickJudge,
    shuffle: crowd.reset,
    pickVisitor: crowd.pick,
    dismissVisitor: crowd.dismiss,
    teammate,
    street,
    camera,
    setQuality,
    get quality() {
      return quality
    },
  }
}
