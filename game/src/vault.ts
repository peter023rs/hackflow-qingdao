import * as T from 'three'
import {
  V,
  group,
  batch,
  box,
  disk,
  sphere,
  hoop,
  glow,
  dust,
  mesh,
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
  type Parent,
} from './geometry'

// Two shells of moving filaments surround the rotating rotor. Coordinates are
// object-space so the currents move with the sphere, even during camera flights.
function plasma() {
  return new T.ShaderMaterial({
    uniforms: { time: { value: 0 }, power: { value: 0 } },
    vertexShader: `varying vec3 pos; varying float rim;
    void main(){
      vec4 view=modelViewMatrix*vec4(position,1.);
      pos=position;
      rim=1.-max(0.,dot(normalize(normalMatrix*normal),normalize(-view.xyz)));
      gl_Position=projectionMatrix*view;
    }`,
    fragmentShader: `
    varying vec3 pos; varying float rim;
    uniform float time, power;
    void main(){
      vec3 p=pos*4.;
      float t=time*.57;
      for(int i=1;i<=5;i++){
        float k=float(i);
        p+=.85/k*sin(p.yzx*k+t+vec3(1.,3.,0.));
        p+=.52/k*cos(p.zxy*k-t);
      }
      float arc=abs(sin(p.x+p.y*.43+p.z*1.3));
      float f=.045/(arc+.018)+.055/(abs(sin(p.z-p.y))+.03);
      vec3 col=mix(vec3(.025,.83,1.),vec3(.05,1.,.56),power);
      vec3 energy=col*(.14+f+pow(rim,1.6)*2.4)+vec3(.035,.12,.23)*f*f;
      gl_FragColor=vec4(energy,1.);
    }`,
  })
}

function rotor(p: Parent, r: number, index: number) {
  const frame = group(p)
  const strip = lit(0x26dcff, 2)
  const count = index === 0 ? 18 : 12
  const pitch = tau / count
  const thickness = index === 0 ? 0.17 : 0.105
  hoop(frame, rubber, r, thickness)
  hoop(frame, strip, r - thickness, 0.021)
  for (const k of [-1, 1])
    hoop(frame, chrome, r + thickness * 0.6, 0.035).position.z = k * thickness * 0.76
  const rail = new T.LatheGeometry(
    [
      new T.Vector2(r - thickness, -0.1),
      new T.Vector2(r + thickness, -0.1),
      new T.Vector2(r + thickness, 0.1),
      new T.Vector2(r + thickness * 0.65, 0.16),
      new T.Vector2(r - thickness * 0.8, 0.16),
      new T.Vector2(r - thickness, 0.1),
      new T.Vector2(r - thickness, -0.1),
    ],
    12,
    0,
    pitch * 0.93,
  )
  for (let i = 0; i < count; i++) {
    const section = group(frame)
    section.rotation.z = i * pitch
    const piece = mesh(section, rail, i % 3 === 0 ? dark : index === 0 ? ceramic : alloy)
    piece.rotation.x = Math.PI / 2
    const light = hoop(section, i % 3 === 0 ? white : strip, r, 0.024, pitch * 0.72)
    light.position.z = 0.169
    light.rotation.z = pitch * 0.08
    const tab = box(section, i % 3 === 0 ? copper : chrome, r, 0, 0, thickness * 2.4, 0.093, 0.4, true)
    tab.rotation.x = 0.15
    for (let j = 1; j < 9; j++) {
      const a = (j * pitch) / 10
      box(
        section,
        j % 5 === 0 ? white : dark,
        (r + 0.07) * Math.cos(a),
        (r + 0.07) * Math.sin(a),
        0.167,
        j % 5 === 0 ? 0.108 : 0.062,
        0.017,
        0.012,
      ).rotation.z = a
    }
  }
  batch(frame)
  return { frame, strip }
}

export function vault(scene: Parent) {
  const base = group(scene, 0, 0, -2.5)
  for (const [y, r, h, mat] of [
    [0.08, 3.55, 0.16, rubber],
    [0.19, 3.28, 0.08, chrome],
    [0.24, 3.13, 0.085, cyan],
    [0.36, 3.02, 0.2, dark],
    [0.47, 2.9, 0.06, alloy],
    [0.54, 2.32, 0.09, rubber],
    [0.61, 1.75, 0.06, white],
    [0.68, 1.45, 0.08, chrome],
  ] as const)
    disk(base, mat, 0, y, 0, r, h)
  for (let i = 0; i < 48; i++) {
    const part = group(base)
    part.rotation.y = (i * tau) / 48
    box(part, i % 6 === 0 ? ceramic : alloy, 0, 0.31, 3.12, 0.35, 0.24, 0.26, true)
    box(part, i % 3 === 0 ? white : rubber, 0, 0.32, 3.255, 0.19, 0.05, 0.015)
    box(part, i % 6 === 0 ? amber : rubber, 0, 0.51, 2.56, 0.07, 0.024, 0.46)
  }
  for (const r of [1, 1.23, 1.95, 2.88]) {
    const line = hoop(base, r === 1.23 ? white : cyan, r, 0.021)
    line.rotation.x = Math.PI / 2
    line.position.y = r < 1.5 ? 0.73 : 0.54
  }
  for (const sign of [-1, 1]) {
    const fork = group(base, sign * 3.65, 0.05, 0)
    fork.rotation.z = -sign * 0.13
    box(fork, dark, 0, 1.5, 0, 0.6, 3, 1.1, true)
    box(fork, ceramic, 0, 1.68, 0.48, 0.68, 2.84, 0.3, true)
    box(fork, rubber, 0, 2.1, 0.64, 0.28, 1.7, 0.06)
    box(fork, white, 0, 2.35, 0.675, 0.088, 1.13, 0.02)
    box(fork, alloy, 0, 3.1, 0, 0.75, 0.46, 1.27, true)
    box(fork, copper, 0, 3.18, 0.01, 0.8, 0.1, 1.31)
    for (let j = 0; j < 5; j++) box(fork, rubber, 0, 0.59 + j * 0.093, 0.65, 0.48, 0.04, 0.04)
  }
  label(base, 'VAULT   01', 0, 0.32, 3.3, 1.8, 0.21)
  batch(base)
  const core = group(base, 0, 3.88, 0)
  const field = plasma()
  const heart = sphere(core, field, 0, 0, 0, 1.31)
  const haze = glow(core, 0, 0, 0, 9, 9, 0x00cdff, 0.68)
  glow(core, 0, 0, 1.33, 4, 0.14, 0xcaedff, 0.52)
  const orbit = dust(core, 2400, 2.7, 4.6)
  const rings = [rotor(core, 3, 0), rotor(core, 2.54, 1), rotor(core, 2.09, 2)]
  const cage = group(core)
  const grid = new T.MeshBasicMaterial({
    color: 0x51f8ff,
    wireframe: true,
    transparent: true,
    opacity: 0.16,
  })
  mesh(cage, new T.IcosahedronGeometry(1.53, 3), grid)
  const outside = new T.IcosahedronGeometry(1.59, 2)
  place(cage, new T.Points(outside, new T.PointsMaterial({ size: 0.038, color: 0xdbffff })))
  const column = group(base)
  for (let i = 0; i < 32; i++) {
    const a = (tau * i) / 32
    const r = 0.55 + Math.random() * 0.6
    box(
      column,
      i % 4 === 0 ? white : cyan,
      Math.sin(a) * r,
      0,
      Math.cos(a) * r,
      0.009,
      0.3 + Math.random() * 1.3,
      0.009,
    )
  }
  batch(column)
  const doors = [-1, 1].map((sign) => {
    const shutter = group(base)
    box(shutter, dark, sign * 2, 4, -6, 4, 8, 0.5)
    box(shutter, alloy, sign * 1.92, 3.94, -5.72, 3.58, 7.65, 0.2, true)
    for (let i = 0; i < 7; i++) box(shutter, rubber, sign * 2, 1 + i, -5.58, 3.8, 0.03, 0.08)
    box(shutter, cyan, sign * 0.12, 4, -5.56, 0.07, 7.6, 0.05)
    batch(shutter)
    return shutter
  })
  const tunnel = group(base, 0, 4, -6.47)
  box(tunnel, lit(0x051321), 0, 0, -3, 12, 12, 0.1)
  for (let j = 0; j < 7; j++) {
    const ring = hoop(tunnel, j % 2 === 0 ? mint : alloy, 4.1 - 0.27 * j, 0.048)
    ring.position.z = -0.4 * j
  }
  batch(tunnel)
  const manuscript = group(base)
  box(manuscript, lit(0xdefcff), 0, 0, 0, 0.84, 1.12, 0.04, true)
  box(manuscript, lit(0x117d7b), 0, 0.446, 0.036, 0.58, 0.078, 0.01)
  box(manuscript, mint, 0, -0.39, 0.035, 0.58, 0.085, 0.012)
  for (let i = 0; i < 8; i++)
    box(manuscript, rubber, -0.04, 0.35 - i * 0.08, 0.03, i === 0 ? 0.4 : 0.55, 0.025, 0.01)
  glow(manuscript, 0, 0, -0.13, 5, 6, 0x6cffff, 0.32)
  const beam = mesh(
    base,
    new T.CylinderGeometry(1.1, 1.55, 11, 48, 1, true),
    new T.MeshBasicMaterial({
      transparent: true,
      opacity: 0.14,
      depthWrite: false,
      blending: T.AdditiveBlending,
      color: 0x30efff,
    }),
    0,
    5.5,
  )
  const lamp = place(base, new T.PointLight(0x19daff, 42, 9), 0, 2.3, 1.7)
  return (t: number, locks: number, opening: number) => {
    const release = T.MathUtils.smoothstep(opening, 0, 0.68)
    heart.rotation.y = 0.11 * t
    heart.scale.setScalar((1.34 + Math.sin(t * 2) * 0.026) * (1 - release))
    haze.material.opacity = 0.43 + 0.08 * Math.sin(t * 2) - release * 0.19
    cage.rotation.y = t * 0.09
    cage.rotation.z = t * 0.12
    orbit.rotation.y = -t * 0.15
    field.uniforms.time.value = t
    field.uniforms.power.value = locks * 0.43
    column.position.y = 1.38 + Math.sin(t * 3) * 0.18
    column.rotation.y = t * 0.21
    lamp.intensity = 32 + Math.sin(t * 2) * 5 - release * 10
    rings.forEach(({ frame, strip }, i) => {
      const active = i < locks
      strip.color.copy(active ? mint.color : cyan.color)
      frame.rotation.set(
        T.MathUtils.lerp([0.16, 0.76, -0.83][i] + 0.19 * Math.sin(t * 0.32 + i), Math.PI * 0.5, release),
        ([0.12, -0.64, 0.43][i] + 0.16 * Math.cos(t * 0.27 + i)) * (1 - release),
        (i === 1 ? -1 : 1) * (0.08 + i * 0.08) * t + release * tau,
      )
      frame.position.y = release * [-2.15, 0.68, 2.35][i]
    })
    doors.forEach((door, i) => (door.position.x = release * (i ? 4 : -4)))
    manuscript.visible = beam.visible = opening > 0
    manuscript.position.y = 0.87 + T.MathUtils.smoothstep(opening, 0.16, 0.89) * 3.18
    manuscript.rotation.y = tau * T.MathUtils.smootherstep(opening, 0, 0.75)
    manuscript.scale.setScalar(1 + release * 0.61)
    beam.material.opacity = release * 0.12
  }
}

export function companion(scene: Parent) {
  const bot = group(scene)
  const pearl = steel(0xecf4f5, 0.4, 0.19)
  sphere(bot, pearl, 0, 0, 0, 0.224)
  sphere(bot, rubber, 0, 0.006, 0.068, 0.189).scale.set(0.213, 0.17, 0.185)
  for (const i of [-1, 1]) {
    const cap = disk(bot, chrome, 0.211 * i, 0, 0, 0.115, 0.082)
    cap.rotation.z = Math.PI / 2
    disk(bot, cyan, 0.256 * i, 0, 0, 0.08, 0.012).rotation.z = Math.PI / 2
    box(bot, cyan, 0.067 * i, 0.02, 0.24, 0.031, 0.078, 0.017, true)
    glow(bot, 0.066 * i, 0.026, 0.254, 0.19, 0.17)
  }
  disk(bot, dark, 0, -0.204, 0, 0.141, 0.088)
  disk(bot, cyan, 0, -0.251, 0, 0.09, 0.018)
  glow(bot, 0, -0.26, 0, 0.58, 0.38)
  batch(bot)
  const target = new V()
  return (t: number, camera: T.Camera, visible: boolean) => {
    bot.visible = visible
    if (!visible) return
    target
      .set(Math.min(1.13, (camera as T.PerspectiveCamera).aspect * 0.83), 0.15, -2.62)
      .applyQuaternion(camera.quaternion)
      .add(camera.position)
    target.y += 0.105 * Math.sin(2 * t)
    if (bot.position.distanceTo(target) > 2.7) bot.position.copy(target)
    bot.position.lerp(target, 0.084)
    bot.lookAt(camera.position)
    bot.rotateZ(0.075 * Math.sin(2.8 * t))
  }
}
