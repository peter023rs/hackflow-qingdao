import * as T from 'three'
import { Reflector } from 'three/addons/objects/Reflector.js'
import {
  V,
  group,
  batch,
  box,
  disk,
  hoop,
  glow,
  dust,
  mesh,
  pipe,
  plane,
  label,
  place,
  tau,
  steel,
  lit,
  alloy,
  dark,
  ceramic,
  rubber,
  chrome,
  copper,
  cyan,
  white,
  amber,
  mint,
  texture,
  type Parent,
} from './geometry'
import dossier from '../fixtures/case.json'

export const stations = [new V(-7.3, 0, 0.3), new V(7.3, 0, 0.3), new V(0, 0, -2.5)]
const positions = [0.4, -0.4]
export function inFront(index: number, distance: number, height: number) {
  const angle = positions[index] || 0
  return stations[index]
    .clone()
    .add(new V(Math.sin(angle) * distance, height, Math.cos(angle) * distance))
}
function room(scene: Parent) {
  const shell = group(scene)
  const ceiling = steel(0x152532)
  const glass = steel(0x22445a, 0.74, 0.18)
  const backdrop = lit(0x8db7cb, 0.57)
  // Radial bays, louvered observation windows and overhead trusses.
  for (let i = 0; i < 32; i++) {
    const bay = group(shell)
    bay.rotation.y = (tau * i) / 32
    box(bay, dark, 0, 5, -15.6, 3.13, 10, 0.65)
    box(bay, ceramic, 0, 2.15, -15.2, 2.95, 4.26, 0.32, true)
    box(bay, glass, 0, 5.9, -15.15, 2.95, 3.1, 0.22)
    box(bay, backdrop, 0, 6.17, -15, 2.9, 2.51, 0.025)
    for (let j = 0; j < 6; j++) box(bay, dark, 0, 5.05 + 0.42 * j, -14.96, 2.9, 0.105, 0.11)
    for (let j = 0; j < 7; j++) box(bay, rubber, 0, 1.22 + 0.12 * j, -15, 2.46, 0.06, 0.1)
    box(bay, alloy, 1.48, 4.9, -14.8, 0.27, 9.8, 0.63, true)
    box(bay, dark, 0, 0.32, -14.68, 3.1, 0.63, 0.68)
    box(bay, white, 0, 4.08, -14.84, 2.42, 0.081, 0.14)
    box(bay, ceramic, 0, 8.6, -15, 2.85, 1.96, 0.69, true)
    box(bay, rubber, 0, 9.12, -14.6, 2.15, 0.21, 0.19)
    box(bay, amber, 0.59, 9.12, -14.47, 0.6, 0.06, 0.05)
    box(bay, alloy, 0, 10, -9, 0.3, 0.6, 12)
    if (i % 2 === 0) {
      box(bay, ceramic, 0, 9.63, -9.7, 0.54, 0.45, 9, true)
      box(bay, white, 0, 9.38, -9.7, 0.18, 0.05, 5.7)
      const rib = group(bay, 0, 0, -13.7)
      box(rib, alloy, 0, 3.1, 0, 0.91, 6.2, 1.62, true)
      box(rib, dark, 0, 3.3, 0.87, 0.66, 5.8, 0.17)
      box(rib, white, 0, 3.9, 0.98, 0.14, 3.48, 0.08)
      box(rib, copper, 0, 2, 0.97, 0.67, 0.22, 0.1)
      box(rib, ceramic, 0, 7.64, 1.55, 0.81, 5.4, 1.4, true).rotation.x = 0.78
      box(rib, dark, 0, 7.6, 2, 0.84, 5.1, 0.68).rotation.x = 0.78
      box(rib, cyan, 0, 7.56, 2.53, 0.12, 4.4, 0.07).rotation.x = 0.78
      box(rib, rubber, 0, 0.58, 0.1, 1.34, 1.16, 2.42, true)
      for (let j = 0; j < 3; j++) box(rib, chrome, 0, 5.25 + j * 0.31, 0.2, 1.14, 0.115, 1.83)
    }
  }
  disk(shell, ceiling, 0, 10.55, 0, 18, 0.72)
  for (const [r, h, mat] of [
    [14, 0.35, dark],
    [12.2, 0.05, white],
    [10, 0.2, alloy],
    [6.9, 0.08, white],
    [5.8, 0.56, dark],
    [5.32, 0.12, cyan],
    [4.92, 0.18, chrome],
    [4.1, 0.05, white],
    [3.4, 0.1, alloy],
    [2.1, 0.24, rubber],
  ] as const) {
    const ring = hoop(shell, mat, r, h)
    ring.rotation.x = Math.PI / 2
    ring.position.y = 9.32
  }
  disk(shell, glass, 0, 9.81, 0, 5.9, 0.38)
  disk(shell, white, 0, 9.44, 0, 2.1, 0.13)
  // Expansion joints, runway lights and individual illuminated floor tracks.
  for (let i = -7; i <= 7; i++) {
    for (const side of [0, 1]) {
      const panel = group(shell)
      panel.rotation.y = (side * Math.PI) / 2
      box(panel, rubber, i * 2, 0.003, 0, 0.022, 0.006, 30)
      for (let j = -6; j <= 6; j++) box(panel, alloy, i * 2 + 0.065, 0.009, j * 2, 0.06, 0.007, 0.19)
    }
  }
  for (const dir of [-1, 1]) {
    const path = group(shell, dir * 1.76, 0, 1.6)
    path.rotation.y = dir * 0.67
    for (const offset of [-0.13, 0.13]) {
      box(path, rubber, offset, 0.009, 0, 0.19, 0.018, 13)
      box(path, alloy, offset, 0.022, 0, 0.16, 0.012, 13)
    }
    box(path, cyan, 0, 0.018, 0, 0.08, 0.018, 13)
    for (let j = 0; j < 18; j++) box(path, dark, 0, 0.04, j * 0.72 - 6.2, 0.53, 0.045, 0.089)
    box(shell, dark, dir * 2.43, 0.012, 7.85, 0.16, 0.022, 13.2)
    for (let j = 0; j < 12; j++)
      box(shell, j % 3 === 0 ? white : alloy, dir * 2.43, 0.03, 2 + j, 0.066, 0.022, 0.84)
    const conduit = [
      new V(dir * 3.63, 0.24, -2.5),
      new V(dir * 4.9, 0.28, -2.46),
      new V(dir * 5.86, 0.46, -0.68),
      new V(dir * 7.1, 0.49, 0.3),
    ]
    pipe(shell, dark, conduit, 0.23)
    pipe(
      shell,
      cyan,
      conduit.map((v) => v.clone().add(new V(0, 0.18, 0.115))),
      0.044,
    )
    for (let j = 0; j < 3; j++) {
      const riser = group(shell, dir * (4.87 + j * 0.17), 0, -5.6)
      disk(riser, j === 0 ? chrome : alloy, 0, 5, 0, 0.09, 10)
      for (let k = 0; k < 4; k++) disk(riser, dark, 0, 1.1 + k * 2.14, 0, 0.14, 0.24)
    }
    const balcony = group(shell, dir * 8, 0, -7)
    balcony.rotation.y = -dir * 0.58
    box(balcony, dark, 0, 4.03, 0, 9, 0.46, 2.8)
    box(balcony, ceramic, 0, 4.08, 1.38, 9, 0.29, 0.25)
    box(balcony, cyan, 0, 3.89, 1.49, 8.87, 0.05, 0.05)
    for (let i = -4; i <= 4; i++) box(balcony, chrome, i, 4.71, 1.3, 0.06, 1, 0.08)
    for (let i = 0; i < 3; i++)
      box(balcony, i === 2 ? chrome : dark, 0, 4.5 + 0.36 * i, 1.3, 9, 0.062, 0.062)
  }
  batch(shell)
  const floor = mesh(scene, new T.PlaneGeometry(36, 36), steel(0x304654, 0.43), 0, -0.02)
  floor.rotation.x = -Math.PI / 2
  const mirror = new Reflector(new T.PlaneGeometry(36, 36), {
    textureWidth: 768,
    textureHeight: 512,
    color: 0x465463,
    clipBias: 0.002,
    multisample: 0,
  })
  mirror.rotation.x = -Math.PI / 2
  const surface = mirror.material as T.ShaderMaterial
  surface.fragmentShader = surface.fragmentShader.replace(
    'vec4 base = texture2DProj( tDiffuse, vUv );',
    `
    vec2 p = vUv.xy/vUv.w;
    vec4 base=vec4(.0);
    for(int i=-3;i<=3;i++){
      base+=texture2D(tDiffuse,p+vec2(0.,float(i)*.003))/7.;
    }
    base.rgb = min(base.rgb,vec3(1.65))*.53+vec3(.028,.04,.055);`,
  )
  scene.add(mirror)
  const motes = dust(scene, 1450, 13, 9)
  motes.position.y = 4.3
  const shafts = group(scene)
  const shaft = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: T.AdditiveBlending,
    vertexShader: `varying vec2 v; void main(){v=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader: `varying vec2 v;void main(){gl_FragColor=vec4(.54,.84,1.,.105*pow(sin(v.x*3.14159),2.)*v.y*v.y);}`,
  })
  for (let i = -3; i < 4; i++) {
    const light = plane(shafts, shaft, i * 3.8, 5.45, -4, 3.25, 8)
    light.rotation.z = 0.163 * i
  }
  return { mirror, motes }
}

function monitor(p: Parent, i: number) {
  const tex = texture(640, 352, (c) => {
    c.fillStyle = '#051c28'
    c.fillRect(0, 0, 640, 352)
    c.fillStyle = i ? '#ffc176' : '#59f5ff'
    c.font = 'bold 36px monospace'
    c.fillText(i ? '02 / EVIDENCE' : '01 / PRIVACY', 38, 62)
    c.fillRect(38, 94, 562, 3)
    c.font = 'bold 120px Arial'
    c.fillText(i ? 'Aa' : 'ID', 42, 235)
    for (let j = 0; j < 9; j++) {
      c.fillStyle = j === 4 ? 'white' : i ? '#da8748' : '#45c3d4'
      c.fillRect(265, 136 + j * 15, 130 + ((j * 123) % 200), 6)
    }
    c.fillRect(42, 291, 562, 19)
  })
  box(p, dark, 0, 1.64, 0.17, 1.79, 1.05, 0.19, true)
  plane(p, new T.MeshBasicMaterial({ map: tex }), 0, 1.64, 0.273, 1.63, 0.9)
  box(p, chrome, 0, 1.02, 0.57, 1.76, 0.14, 0.78, true)
  for (let j = 0; j < 11; j++) box(p, j % 5 ? dark : cyan, -0.68 + j * 0.131, 1.1, 0.6, 0.09, 0.02, 0.14)
}

function chamber(scene: Parent, index: number) {
  const s = stations[index]
  const root = group(scene, s.x, 0, s.z)
  root.rotation.y = positions[index]
  const structure = group(root)
  const accent = lit(index ? 0xff8738 : 0x34edff, 2.5)
  const stage = group(structure)
  disk(stage, rubber, 0, 0.07, 0, 2.55, 0.14)
  disk(stage, accent, 0, 0.15, 0, 2.39, 0.04)
  disk(stage, alloy, 0, 0.19, 0, 2.32, 0.07)
  disk(stage, dark, 0, 0.47, 0, 1.12, 0.55)
  disk(stage, ceramic, 0, 0.78, 0, 1.2, 0.16)
  disk(stage, accent, 0, 0.89, 0, 0.95, 0.08)
  box(stage, alloy, 0, 1.13, 0, 1.17, 0.84, 0.38, true)
  monitor(stage, index)
  for (let j = -5; j <= 5; j++) {
    const bay = group(structure)
    bay.rotation.y = j * 0.265
    box(bay, dark, 0, 2.68, -3.28, 0.871, 5.36, 0.47, true)
    box(bay, alloy, 0, 2.86, -3.02, 0.81, 4.73, 0.14)
    if (index) {
      for (let h = 0; h < 8; h++) {
        box(bay, rubber, 0, 0.62 + h * 0.55, -2.82, 0.86, 0.078, 0.57)
        for (let k = 0; k < 6; k++) {
          const book = [chrome, alloy, dark, ceramic, copper][(j + 10 + k + h * h) % 5]
          box(
            bay,
            book,
            k * 0.122 - 0.314,
            0.85 + h * 0.55,
            -2.73,
            0.096,
            0.4 - ((k * j + h) % 3) * 0.027,
            0.29,
          )
          box(
            bay,
            k % 4 === 0 ? accent : rubber,
            k * 0.122 - 0.314,
            0.8 + h * 0.55,
            -2.57,
            0.085,
            0.034,
            0.04,
          )
        }
      }
    } else {
      box(bay, ceramic, 0, 3, -2.89, 0.78, 4.35, 0.22, true)
      box(bay, rubber, 0, 3, -2.76, 0.46, 3.58, 0.09, true)
      for (let h = 0; h < 13; h++)
        box(bay, h % 4 ? alloy : accent, 0, 1.5 + h * 0.25, -2.7, 0.39, 0.087, 0.04)
    }
    box(bay, accent, 0, 5.3, -2.85, 0.78, 0.067, 0.18)
    box(bay, ceramic, 0, 0.42, -2.72, 0.83, 0.84, 0.68, true)
  }
  for (const dir of [-1, 1]) {
    const fork = group(structure, dir * 2.88, 0, 0)
    box(fork, ceramic, 0, 2.65, 0, 0.47, 5.3, 0.84, true)
    box(fork, dark, 0, 2.63, 0.42, 0.24, 4.83, 0.074)
    box(fork, accent, 0, 2.63, 0.48, 0.097, 4.52, 0.05)
    for (let i = 0; i < 4; i++) box(fork, rubber, 0, 1.1 + i * 0.91, 0.39, 0.56, 0.11, 0.34)
    box(fork, alloy, -dir * 0.39, 5.63, 0, 0.56, 1.47, 0.8, true).rotation.z = dir * 0.81
    disk(fork, dark, 0, 0.45, 0, 0.49, 0.9)
    glow(root, dir * 2.88, 4, 0.59, 1.3, 2.5, index ? 0xff8738 : 0x39ecff, 0.28)
  }
  box(structure, ceramic, 0, 6, 0, 4.61, 0.96, 0.89, true)
  box(structure, rubber, 0, 6, 0.45, 4.27, 0.8, 0.09)
  label(
    root,
    index ? '02   EVIDENCE' : '01   PRIVACY',
    0,
    6,
    0.505,
    3.74,
    0.6,
    index ? '#ffb365' : '#6ef5ff',
  )
  const light = place(root, new T.PointLight(index ? 0xff9244 : 0x47dbff, 21, 6), 0, 3.6, 0.65)
  batch(structure)
  const symbol = group(root, 0, 3.66, 0)
  const inset = disk(symbol, lit(0x071f2c), 0, 0, -0.14, 0.97, 0.05)
  inset.rotation.x = Math.PI / 2
  for (const r of [1.02, 1.13]) hoop(symbol, accent, r, 0.023, 5.5).rotation.z = r * 33
  if (index) {
    for (let i = 0; i < 2; i++) {
      const book = group(symbol, i ? 0.33 : -0.33)
      box(book, accent, 0, 0, 0, 0.56, 0.83, 0.08)
      box(book, rubber, 0, 0, 0.044, 0.48, 0.74, 0.04)
      for (let l = 0; l < 4; l++) box(book, accent, 0, 0.23 - l * 0.125, 0.073, 0.33, 0.027, 0.01)
      book.rotation.y = i ? -0.43 : 0.43
    }
  } else {
    hoop(symbol, accent, 0.342, 0.067, Math.PI).position.y = 0.055
    box(symbol, accent, 0, -0.23, 0, 1, 0.65, 0.17, true)
    box(symbol, dark, 0, -0.22, 0.1, 0.127, 0.24, 0.03)
  }
  batch(symbol)
  const badge = glow(root, 0, 3.6, -0.05, 4.32, 4.32, index ? 0xff8338 : 0x22f8ff, 0.4)
  return {
    root,
    symbol,
    badge,
    update(t: number, active: boolean, done: boolean) {
      accent.color.copy(done ? mint.color : index ? amber.color : cyan.color)
      if (done) badge.material.color.setHex(0x2bffa8)
      light.intensity = active ? 18 : 9
      symbol.position.y = 3.48 + Math.sin(t * 1.56) * 0.089
      symbol.rotation.y = Math.sin(t * 0.71) * 0.45
      badge.material.opacity = (active ? 0.48 : 0.28) + Math.sin(t * 2) * 0.08
    },
  }
}

export type Sequence =
  'simulation' | 'mask' | 'send' | 'receive' | 'restore' | 'audit' | 'correct' | 'finale'
function sequenceProps(root: Parent, index: number) {
  const stage = group(root)
  const card = lit(0x0b2131)
  const paper = (title: string, subtitle: string, accent: T.Material) => {
    const page = group(stage)
    box(page, card, 0, 0, 0, 2.24, 1.48, 0.044, true)
    box(page, accent, 0, 0.7, 0.024, 2.15, 0.028, 0.017)
    label(page, title, 0, 0.411, 0.036, 1.79, 0.29)
    label(page, subtitle, 0, 0.027, 0.036, 1.9, 0.39)
    for (let j = 0; j < 3; j++)
      box(page, alloy, -j * 0.11, -0.27 - j * 0.113, 0.036, 1.82 - j * 0.22, 0.045, 0.017)
    return page
  }
  const document = paper(
    index ? 'MANUSCRIPT' : 'PRIVATE COPY',
    index ? '30%    /    80' : 'CASE NOTE',
    cyan,
  )
  const resolved = paper(index ? 'REVISED' : 'MASKED COPY', index ? '13%    /    80' : '[RV_...]', mint)
  const files = [paper('LIN   /   2025', '13%', amber), paper('REED   /   2024', '80', mint)]
  const capsule = dossier.identifiers.map(({ text }) => {
    const cell = group(stage)
    box(cell, card, 0, 0, 0, 1.54, 0.38, 0.14, true)
    box(cell, amber, 0, -0.16, 0.085, 1.35, 0.023, 0.018)
    label(cell, text, 0, 0, 0.08, 1.37, 0.23, '#ffb461')
    return cell
  })
  const scan = box(stage, cyan, 0, 0, 0, 2.61, 0.027, 0.19)
  const lines = [red, mint].map((m) => box(stage, m, 0, 0, 0, 1, 0.039, 0.025))
  const route = new T.CatmullRomCurve3([
    new V(0, 2.55, 0),
    new V(0, 3.5, 0),
    new V(0.4, 4.33, 0),
    new V(2.18, 4.48, -0.2),
  ])
  const travel = group(stage)
  const tube = new T.MeshBasicMaterial({
    color: 0x33ddee,
    transparent: true,
    opacity: 0.15,
    depthWrite: false,
    side: T.DoubleSide,
  })
  mesh(travel, new T.TubeGeometry(route, 48, 0.46, 28, false), tube)
  for (let i = 0; i < 9; i++) {
    const ring = hoop(travel, i % 3 === 0 ? cyan : alloy, 0.465, 0.023)
    route.getPoint(i / 8, ring.position)
    ring.quaternion.setFromUnitVectors(new V(0, 0, 1), route.getTangent(i / 8))
  }
  const envelope = paper('MASKED COPY', '[RV_...]', cyan)
  glow(envelope, 0, 0, -0.04, 5, 4, 0x36ffef, 0.87)
  const receiver = group(travel, 2.17, 4.48, -0.28)
  label(receiver, 'EDITOR', 0, 0.68, 0, 1.4, 0.31)
  return (seq: Sequence | null, p: number) => {
    stage.visible = !!seq && seq !== 'finale' && index === Number(seq === 'audit' || seq === 'correct')
    if (!stage.visible) return
    const sending = seq === 'send' || seq === 'receive' || seq === 'simulation'
    const q =
      seq === 'simulation' ? Math.sin(p * Math.PI) : seq === 'restore' || seq === 'receive' ? 1 - p : p
    const a = T.MathUtils.smoothstep(q, 0, 0.87)
    travel.visible = envelope.visible = sending
    const revised = index ? seq === 'correct' && p > 0.45 : q > 0.56
    document.visible = !sending && !revised
    resolved.visible = !sending && revised
    route.getPoint(a, envelope.position)
    envelope.scale.setScalar(0.35)
    envelope.rotation.z = -0.14 * Math.sin(a * Math.PI)
    document.position.set(0, 3.29, 0.44)
    document.scale.setScalar(index ? 0.74 : 0.92)
    resolved.position.copy(document.position)
    resolved.scale.copy(document.scale)
    scan.visible = !index && !sending
    scan.position.set(0, 4.15 - q * 1.72, 0.55)
    capsule.forEach((cell, i) => {
      cell.visible = !index && !sending
      const f = T.MathUtils.smoothstep(q, 0, 0.54)
      const sink = T.MathUtils.smoothstep(q, 0.63, 1)
      const side = i % 2 ? 1 : -1
      const row = i < 2 ? 1 : -1
      cell.position.set(side * (0.43 + 1.49 * f), 3.34 + row * (0.21 + 0.31 * f) - sink * 2.39, 0.52)
      cell.scale.setScalar((0.48 + f * 0.36) * (1 - sink * 0.92))
    })
    files.forEach((file, i) => {
      const side = i ? 1 : -1
      file.visible = lines[i].visible = !!index
      const f = seq === 'correct' ? 1 : T.MathUtils.smoothstep(p, 0, 0.65)
      file.position.set(side * (2.45 - 0.38 * f), 2.3 + i + f * (1.95 - i), -2.5 + f * 3.11)
      file.rotation.y = -side * (1.31 - f * 0.96)
      file.scale.setScalar(0.7)
      const line = lines[i]
      line.position.lerpVectors(document.position, file.position, 0.5)
      line.position.z = 0.17
      line.rotation.z = Math.atan2(file.position.y - document.position.y, file.position.x)
      line.scale.x = document.position.distanceTo(file.position)
      line.visible = !!index && f > 0.86
      if (!i) line.material = revised ? mint : red
    })
  }
}
const red = lit(0xff2531, 3)

export function facility(scene: Parent) {
  const building = room(scene)
  const chambers = [chamber(scene, 0), chamber(scene, 1)]
  const props = chambers.map((c, i) => sequenceProps(c.root, i))
  return {
    mirror: building.mirror,
    update(t: number, cleared: boolean[], seq: Sequence | null, progress: number) {
      building.motes.rotation.y = t * 0.021
      chambers.forEach((c, i) => {
        c.update(t, i === cleared.indexOf(false), cleared[i])
        c.symbol.visible = c.badge.visible =
          !seq || seq === 'finale' || i !== Number(seq === 'audit' || seq === 'correct')
        props[i](seq, progress)
      })
    },
  }
}
