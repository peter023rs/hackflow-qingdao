import * as T from 'three'
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js'
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js'
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js'
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js'
import { V, place } from './geometry'
import { vault, companion } from './vault'
import { facility, stations, inFront, type Sequence } from './facility'

type View = 'title' | 'walk' | 'flight' | 'terminal' | 'shot' | 'end'
type Frame = (progress: number) => void
const smooth = (n: number) => T.MathUtils.smootherstep(n, 0, 1)
const center = new V(0, 3.4, -2.5)
const up = new V(0, 1, 0)
const focus = (eye: T.Vector3, target: T.Vector3) =>
  new T.Quaternion().setFromRotationMatrix(new T.Matrix4().lookAt(eye, target, up))

export class World {
  private renderer: T.WebGLRenderer
  private scene = new T.Scene()
  private camera = new T.PerspectiveCamera(58, 1, 0.045, 62)
  private composer: EffectComposer
  private building: ReturnType<typeof facility>
  private reactor: ReturnType<typeof vault>
  private bot: ReturnType<typeof companion>
  private keys = new Set<string>()
  private time = 0
  private last = 0
  private stride = 0
  private viewOffset = 0
  private poweringUp = false
  private shot: Sequence | null = null
  private anim?: { start: number; duration: number; frame: Frame; complete: () => void }
  private progress = 0

  private prevPointer?: T.Vector2
  view: View = 'title'
  quality = true
  reduced = matchMedia('(prefers-reduced-motion: reduce)').matches
  cleared = [false, false]
  paused = false
  near = -1

  onNear = () => {}
  footstep = () => {}

  constructor(private canvas: HTMLCanvasElement) {
    this.renderer = new T.WebGLRenderer({ canvas, powerPreference: 'high-performance', antialias: true })
    this.renderer.toneMapping = T.ACESFilmicToneMapping
    this.renderer.toneMappingExposure = 0.83
    const { renderer, scene, camera } = this
    scene.background = new T.Color(0x0b2432)
    scene.fog = new T.FogExp2(0x092238, 0.029)
    const pmrem = new T.PMREMGenerator(renderer)
    const room = new RoomEnvironment()
    scene.environment = pmrem.fromScene(room, 0.025).texture
    scene.environmentIntensity = 0.58
    pmrem.dispose()
    room.dispose()
    scene.add(new T.HemisphereLight(0xc5eaff, 0x587092, 0.5))
    place(scene, new T.DirectionalLight(0xe0f1ff, 1.52), 6, 10, 5)
    place(scene, new T.DirectionalLight(0x53c4ff, 2.15), -5, 5, -6)
    camera.rotation.order = 'YXZ'
    this.reactor = vault(scene)
    this.building = facility(scene)
    this.bot = companion(scene)
    this.composer = new EffectComposer(renderer)
    this.composer.renderTarget1.samples = 2
    this.composer.addPass(new RenderPass(scene, camera))
    this.composer.addPass(new UnrealBloomPass(new T.Vector2(1, 1), 0.12, 0.27, 0.98))
    this.composer.addPass(new OutputPass())
    this.resize()
    addEventListener('resize', this.resize)
    addEventListener('keydown', (e) => {
      if (this.view !== 'walk' || this.paused || e.altKey || e.metaKey || e.ctrlKey) return
      if (
        [
          'ArrowLeft',
          'ArrowRight',
          'ArrowUp',
          'ArrowDown',
          'KeyW',
          'KeyA',
          'KeyS',
          'KeyD',
          'ShiftLeft',
        ].includes(e.code)
      ) {
        this.keys.add(e.code)
        e.preventDefault()
      }
    })
    addEventListener('keyup', (e) => this.keys.delete(e.code))
    addEventListener('blur', () => this.release())
    canvas.addEventListener('pointerdown', (e) => {
      if (this.view !== 'walk' || this.paused || e.pointerType === 'mouse' || !e.isPrimary) return
      this.prevPointer = new T.Vector2(e.clientX, e.clientY)
      canvas.setPointerCapture(e.pointerId)
    })
    canvas.addEventListener('lostpointercapture', (e) => {
      if (e.isPrimary && e.pointerType !== 'mouse') this.prevPointer = undefined
    })
    canvas.addEventListener('pointermove', (e) => {
      if (this.view !== 'walk' || this.paused || !e.isPrimary) return
      if (e.pointerType === 'mouse') this.look(e.movementX, e.movementY)
      else if (this.prevPointer && canvas.hasPointerCapture(e.pointerId)) {
        this.look(e.clientX - this.prevPointer.x, e.clientY - this.prevPointer.y)
        this.prevPointer.set(e.clientX, e.clientY)
      }
    })
    canvas.addEventListener('dblclick', () => {
      if (this.view === 'walk' && !this.paused) canvas.requestPointerLock?.()?.catch(() => {})
    })
    this.title()
    renderer.setAnimationLoop(this.tick)
  }
  release() {
    this.keys.clear()
    this.prevPointer = undefined
    if (document.pointerLockElement === this.canvas) document.exitPointerLock()
  }
  private look(x: number, y: number) {
    const rot = this.camera.rotation
    rot.y -= x * 0.003
    rot.x = T.MathUtils.clamp(rot.x - y * 0.003, -1.18, 1.32)
  }
  private resize = () => {
    const { innerWidth: w, innerHeight: h } = window
    const ratio = Math.min(
      devicePixelRatio,
      Math.sqrt((this.quality ? 2200000 : 940000) / (w * h)),
      this.quality ? 1.6 : 1,
    )
    this.renderer.setPixelRatio(ratio)
    this.renderer.setSize(w, h, false)
    this.composer.setPixelRatio(ratio)
    this.composer.setSize(w, h)
    this.building.mirror.visible = this.quality
    this.camera.aspect = w / h
    if (this.view === 'title') this.menuCamera()
    this.projection()
  }
  setQuality(value: boolean) {
    this.quality = value
    this.resize()
  }
  private projection() {
    const w = innerWidth,
      h = innerHeight
    this.camera.setViewOffset(w, h, -w * this.viewOffset, h * this.viewOffset * (w < h ? 0.92 : 0), w, h)
  }
  private menuCamera() {
    const tall = this.camera.aspect < 1
    this.viewOffset = tall ? 0.015 : Math.min(0.19, 0.32 / this.camera.aspect)
    this.camera.position.set(tall ? 0 : -3.5, 2.18, tall ? 9 : 7.45)
    this.camera.fov = tall
      ? Math.max(67, (2 * Math.atan(0.41 / this.camera.aspect) * 180) / Math.PI)
      : 54
    this.camera.lookAt(0, tall ? 0.65 : 3.46, -2.5)
  }
  title() {
    this.release()
    this.anim = undefined
    this.poweringUp = false
    this.view = 'title'
    this.shot = null
    this.cleared = [false, false]
    this.near = -1
    this.menuCamera()
    this.projection()
  }
  private animate(seconds: number, frame: Frame, complete: () => void) {
    this.anim = { start: this.time, duration: this.reduced ? 0.09 : seconds, frame, complete }
    frame(0)
  }
  skip() {
    const anim = this.anim
    if (anim) {
      this.anim = undefined
      anim.frame(1)
      anim.complete()
    }
  }
  private flight(
    eye: T.Vector3,
    target: T.Vector3,
    duration: number,
    done: () => void,
    waypoint?: T.Vector3,
  ) {
    this.release()
    this.poweringUp = false
    this.view = 'flight'
    this.shot = null
    const c = this.camera,
      start = c.position.clone(),
      rot = c.quaternion.clone(),
      end = focus(eye, target)
    const offset = this.viewOffset,
      fov = c.fov
    const path = waypoint ? new T.CatmullRomCurve3([start, waypoint, eye]) : null
    this.animate(
      duration,
      (n) => {
        const p = smooth(n)
        if (path) path.getPoint(p, c.position)
        else c.position.lerpVectors(start, eye, p)
        c.quaternion.slerpQuaternions(rot, end, p)
        c.fov = fov + (59 - fov) * p
        this.viewOffset = offset * (1 - p)
        this.projection()
      },
      done,
    )
  }
  intro(done: () => void) {
    this.flight(new V(0, 1.77, 10.6), center, 3.15, () => {
      this.poweringUp = false
      this.walk()
      done()
    })
    this.poweringUp = !this.reduced
  }
  walk() {
    this.release()
    this.view = 'walk'
    this.shot = null
    this.camera.fov = 59
    this.projection()
    this.camera.position.y = 1.77
    this.near = -1
    this.updateNear()
  }
  approach(i: number, done: () => void) {
    const eye = inFront(i, i === 2 ? 6.9 : 4.09, 1.77)
    const start = this.camera.position
    const long = start.distanceTo(eye) > 6
    const via = long
      ? new V((eye.x + start.x) * 0.5, 1.93, Math.max(4.75, (eye.z + start.z) * 0.5))
      : undefined
    this.flight(
      eye,
      i === 2 ? center : inFront(i, 0, 2.49),
      long ? 1.64 : 0.64,
      () => {
        this.walk()
        done()
      },
      via,
    )
  }
  dock(i: number, done: () => void) {
    this.flight(inFront(i, 1.67, 1.77), inFront(i, 0, 1.64), 0.76, () => {
      this.view = 'terminal'
      done()
    })
  }
  undock(i: number, done: () => void) {
    this.flight(inFront(i, 4.09, 1.77), inFront(i, 0, 2.49), 0.77, () => {
      this.walk()
      done()
    })
  }
  sequence(shot: Sequence, done: () => void) {
    this.release()
    const final = shot === 'finale'
    const i = final ? 2 : Number(shot === 'audit' || shot === 'correct')
    const duration = final
      ? 6.4
      : shot === 'mask' || shot === 'audit' || shot === 'simulation'
        ? 3.85
        : 2.65
    this.shot = shot
    this.view = 'shot'
    const eye = this.camera.position.clone(),
      rot = this.camera.quaternion.clone()
    this.animate(
      duration,
      (n) => {
        this.progress = n
        const c = this.camera
        const goal = inFront(i, final ? 11.6 - n * 3 : 5.55, final ? 2.27 : 2.49)
        goal.x += Math.sin(n * Math.PI) * (final ? 1.82 : 0.21)
        const target = final ? center : inFront(i, 0, 3)
        const mix = smooth(Math.min(1, n * 5))
        c.position.lerpVectors(eye, goal, mix)
        c.quaternion.slerpQuaternions(rot, focus(goal, target), mix)
        this.viewOffset =
          final && this.camera.aspect > 1.1 ? 0.18 * smooth((Math.max(n, 0.78) - 0.78) / 0.22) : 0
        c.fov = 59 + mix * Math.max(0, Math.min(53, 55 * (1 / c.aspect - 1)))
        this.projection()
      },
      () => {
        if (final) this.view = 'end'
        else {
          this.view = 'terminal'
          this.shot = null
        }
        done()
      },
    )
  }
  private updateNear() {
    const p = this.camera.position
    const near = stations.findIndex((s, i) => Math.hypot(s.x - p.x, s.z - p.z) < (i === 2 ? 7.2 : 4.35))
    if (near !== this.near) {
      this.near = near
      this.onNear()
    }
  }
  private move(dt: number) {
    const held = (key: string) => Number(this.keys.has(key))
    const c = this.camera
    this.look((held('ArrowRight') - held('ArrowLeft')) * dt * 620, 0)
    const velocity = new V(
      held('KeyD') - held('KeyA'),
      0,
      held('KeyS') + held('ArrowDown') - held('KeyW') - held('ArrowUp'),
    )
    if (!velocity.lengthSq()) {
      c.position.y = T.MathUtils.damp(c.position.y, 1.77, 14, dt)
      return
    }
    const step = dt * (held('ShiftLeft') ? 6.5 : 4.35)
    velocity.normalize().applyAxisAngle(up, c.rotation.y).multiplyScalar(step)
    const p = c.position.add(velocity)
    p.y = 0
    p.clampLength(0, 12.03)
    p.z = Math.max(p.z, 1.64)
    for (const station of stations.slice(0, 2)) {
      const delta = p.clone().sub(station)
      if (delta.length() < 2.39) p.copy(station).add(delta.setLength(2.39))
    }
    if (Math.floor((this.stride + step) / 1.69) !== Math.floor(this.stride / 1.69)) this.footstep()
    this.stride += step
    p.y = 1.77 + (this.reduced ? 0 : 0.035 * Math.sin(this.stride * 3.72))
    this.updateNear()
  }
  private tick = (now: number) => {
    if (document.hidden || now === this.last) return
    if ((this.view === 'terminal' || this.paused) && now - this.last < 30) return
    const dt = Math.min((now - this.last) / 1000, 0.08)
    this.last = now
    if (!this.paused) {
      this.time += dt
      if (this.anim) {
        const progress = (this.time - this.anim.start) / this.anim.duration
        if (progress >= 1) this.skip()
        else this.anim.frame(progress)
      }
      if (this.view === 'walk') this.move(dt)
    }
    const t = this.reduced ? 0 : this.time
    const power =
      this.poweringUp && this.anim ? smooth(Math.min(1, (this.time - this.anim.start) / 1.86)) : 1
    this.renderer.toneMappingExposure = 0.025 + power * 0.805
    if (this.view === 'title' && !this.reduced) {
      this.camera.position.y = 2.18 + Math.sin(t * 0.36) * 0.115
      this.camera.lookAt(0, this.camera.aspect < 1 ? 0.65 : 3.46, -2.5)
    }
    this.reactor(t, this.cleared.filter(Boolean).length, this.shot === 'finale' ? this.progress : 0)
    this.building.update(t, this.cleared, this.shot, this.progress)
    this.bot(t, this.camera, this.view === 'walk')
    if (this.quality) this.composer.render()
    else this.renderer.render(this.scene, this.camera)
  }
}
