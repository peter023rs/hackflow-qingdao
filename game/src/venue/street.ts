import * as T from 'three'
import { box, group, mesh, plane, steel, texture, type Parent, V } from '../geometry'
import { sky } from './daylight'
import { alloy, black, graphite, plaster, seam, shadow, trim, scan } from './materials'

// The sky and the windows share one exposure and horizon. Compressing the
// elevation below the horizon keeps rooftop details out of the street view.
const panorama = `
  varying vec3 world, axis;
  varying vec2 coord;
  uniform sampler2D sky, grain;
  vec3 streetSky(vec3 dir) {
    float u = atan(dir.z,dir.x)*.15915494+.224;
    float v = asin(clamp(dir.y,-1.,1.))*.31830989+.50;
    vec3 skyColor=texture2D(sky,vec2(u,v)).rgb;
    float alignment=max(0.,dot(dir,normalize(vec3(-.55,.38,.75))));
    vec3 glare=vec3(1.,.596,.276)*(.37*pow(alignment,9.)+1.1*pow(alignment,92.)+24.*pow(alignment,3500.));
    return skyColor*vec3(1.55,1.35,1.26)+glare;
  }
`
const projection = `
  varying vec3 world, axis;
  varying vec2 coord;
  void main(){
    mat4 model=modelMatrix;
    #ifdef USE_INSTANCING
      model*=instanceMatrix;
    #endif
    axis=normalize(mat3(model)*normal);
    coord=uv;
    vec4 p=model*vec4(position,1.);
    world=p.xyz;
    gl_Position=projectionMatrix*viewMatrix*p;
  }
`
const skyMaterial = new T.ShaderMaterial({
  side: T.BackSide,
  depthWrite: false,
  uniforms: { sky },
  vertexShader: projection,
  fragmentShader:
    panorama +
    `
    void main(){
      vec3 d=normalize(world-cameraPosition);
      vec3 color=streetSky(normalize(vec3(d.x,max(.12, d.y*.93+.04),d.z)));
      gl_FragColor=vec4(color,1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }
  `,
})
export const glass = new T.ShaderMaterial({
  transparent: true,
  side: T.DoubleSide,
  depthWrite: false,
  forceSinglePass: true,
  uniforms: { sky, grain: { value: plaster } },
  vertexShader: projection,
  fragmentShader:
    panorama +
    `
    void main(){
      vec3 ray=normalize(world-cameraPosition);
      vec3 N=normalize(axis);
      vec2 uv=world.xy+world.zy*.33;
      vec2 dust=texture2D(grain,uv*vec2(.88,.25)).rg;
      vec3 r=reflect(ray,N);
      // Finite depth in the glazing gives the opposite buildings parallax.
      r=normalize(r+vec3(.023*(world.x+14.),-.066+world.y*.014,.0)
                    +vec3(dust-.39,.0)*.008);
      vec3 color=streetSky(r)*vec3(.64,.76,.82);
      float incidence=abs(dot(ray,N));
      float fresnel=pow(1.-incidence,4.);
      vec2 edge=min(coord,1.-coord);
      float gasket=1.-smoothstep(.002,.041,min(edge.x,edge.y*1.9));
      color=mix(color,vec3(.041,.064,.068),.17+gasket*.47);
      gl_FragColor=vec4(color*(.84+.42*dust.r),.58+.33*fresnel);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }
  `,
})

const steelGrate = new T.MeshStandardMaterial({
  color: 0x645245,
  metalness: 0.62,
  roughness: 0.62,
  bumpScale: 0.005,
  bumpMap: texture(512, 512, (c) => {
    c.fillStyle = '#888'
    c.fillRect(0, 0, 512, 512)
    c.strokeStyle = '#161616'
    c.lineWidth = 7
    for (let i = -16; i <= 16; i++) {
      c.beginPath()
      c.moveTo(i * 32, 0)
      c.lineTo(512 + i * 32, 512)
      c.stroke()
      c.beginPath()
      c.moveTo(512 + i * 32, 0)
      c.lineTo(i * 32, 512)
      c.stroke()
    }
    for (let i = 0; i < 4; i++) {
      c.beginPath()
      c.arc(256, 256, 243 - i * 11, 0, Math.PI * 2)
      c.stroke()
    }
  }),
})
const bark = steel(0x453a32, 0.04, 0.95)
bark.bumpMap = scan('concrete_floor_worn_001', 1.3, 0.44, true)
bark.bumpScale = 0.025
const twig = steel(0x665042, 0.02, 0.83)
const leaves = [0x8f7135, 0xb28843, 0xbb8233, 0x857141].map((v) => steel(v, 0.03, 0.88))
const stick = new T.CylinderGeometry(0.62, 1, 1, 6)
const bent = new T.CylinderGeometry(0.58, 1, 1, 9, 6)
const knots = bent.attributes.position
for (let i = 0; i < knots.count; i++) {
  const height = knots.getY(i) + 0.5
  knots.setX(i, knots.getX(i) + Math.sin(height * Math.PI) * Math.sin(height * 5.66) * 0.38)
  knots.setZ(i, knots.getZ(i) + Math.sin(height * Math.PI) * Math.cos(height * 4.06) * 0.34)
}
bent.computeVertexNormals()
const leaf = new T.SphereGeometry(1, 7, 4)
const up = new V(0, 1, 0)

function tree(p: Parent, x: number, z: number, seed: number) {
  const g = group(p, x, 0, z)
  const rand = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 4294967296
  }
  function branch(start: T.Vector3, dir: T.Vector3, width: number, depth: number) {
    const end = start.clone().add(dir)
    const stem = mesh(g, depth > 2 ? bent : stick, depth > 2 ? bark : twig)
    stem.position.lerpVectors(start, end, 0.5)
    stem.scale.set(width, dir.length() * 1.019, width)
    stem.quaternion.setFromUnitVectors(up, dir.clone().normalize())
    if (depth === 0) {
      for (let i = 0; i < 4; i++) {
        const l = mesh(g, leaf, leaves[Math.floor(rand() * 4)])
        l.position.lerpVectors(start, end, rand() * 1.2)
        l.position.x += rand() * 0.088 - 0.044
        l.scale.set(0.042 + rand() * 0.027, 0.007, 0.024 + rand() * 0.024)
        l.rotation.set(rand() * 3, rand() * 5, rand() * 3)
      }
      return
    }
    for (let i = 0; i < (depth === 4 ? 4 : 3); i++) {
      const yaw = (i + rand() * 0.86) * 2.094
      const lift = 0.18 + rand() * 0.74
      const next = dir.clone().normalize().multiplyScalar(0.63)
      next.add(new V(Math.sin(yaw), lift, Math.cos(yaw)).multiplyScalar(0.5 + rand() * 0.91))
      next.setLength(dir.length() * (0.53 + rand() * 0.32))
      const t = 0.5 + 0.5 * rand()
      branch(
        start.clone().lerp(end, i === 0 ? 0.99 : t),
        next,
        width * (0.45 + rand() * 0.28),
        depth - 1,
      )
    }
  }
  branch(new V(0, -0.03, 0), new V(rand() * 0.2, 2.98 + rand() * 0.88, 0.062), 0.104, 5)
  box(g, trim, 0, 0.006, 0, 1.12, 0.014, 1.12)
  for (let i = -14; i <= 14; i++) box(g, seam, i * 0.037, 0.014, 0, 0.022, 0.012, 1.07)
  shadow(g, 0, 0, 2.48, 2.48).position.y = 0.022
  for (let j = 0; j < 84; j++) {
    const px = 1.83 * (rand() - 0.5),
      pz = 1.28 * (rand() - 0.5)
    const l = mesh(g, leaf, leaves[j % 4], px, 0.03, pz)
    l.scale.set(0.051, 0.005, 0.025)
    l.rotation.set(0.086, rand() * 6, 0.07)
  }
}
export function streetDetails(p: Parent) {
  const dome = mesh(p, new T.SphereGeometry(51, 32, 20), skyMaterial, 0, 0, 2)
  dome.renderOrder = -10
  dome.frustumCulled = false
  // Winter street trees frame the entry without obstructing either door.
  for (const [x, z, n] of [
    [-6.14, 2.72, 48],
    [6.47, 2.58, 614],
    [-11.89, 2.75, 135],
    [12.75, 2.69, 28],
  ]) {
    tree(p, x, z, n)
  }
  const cover = mesh(p, new T.CylinderGeometry(0.423, 0.423, 0.012, 48), steelGrate, 4.315, 0.006, 2.07)
  cover.rotation.y = 0.52
  const curb = steel(0x928f8b, 0.08, 0.86)
  for (let i = -18; i <= 18; i++) {
    box(p, curb, i * 0.939, -0.025, 3.471, 0.931, 0.088, 0.156, true)
    if (i % 3 === 0) box(p, trim, i * 0.939, -0.008, 3.575, 0.395, 0.015, 0.058)
  }
  for (const s of [-1, 1]) {
    for (let i = 0; i < 5; i++) {
      const x = s * (5 + i * 2.3)
      box(p, graphite, x, 0.515, 3.21, 0.092, 0.96, 0.092, true)
      box(p, alloy, x, 0.79, 3.21, 0.101, 0.032, 0.101)
      box(p, alloy, x, 0.874, 3.21, 0.101, 0.026, 0.101)
      box(p, black, x, 0.04, 3.21, 0.165, 0.08, 0.165, true)
      shadow(p, x, 3.21, 0.59, 0.57)
    }
    for (let j = 0; j < 15; j++) {
      const x = s * (6.91 + j * 0.713)
      box(p, seam, x, 0.8, 0.648, 0.643, 0.026, 0.249)
      box(p, alloy, x, 1.057, 0.363, 0.639, 0.026, 0.088)
      box(p, alloy, x, 1.366, 0.363, 0.639, 0.026, 0.088)
    }
  }
  for (let i = -5; i <= 5; i++) {
    box(p, curb, i * 3.5 + 1.75, -0.045, 11.6, 0.083, 0.005, 5.31)
  }
}

// Cross-sections run from the bumper to the tail. Use separate profiles for the
// painted shell and glass, both narrowing towards the roof.
function bodywork(sections: number[][]) {
  const positions: number[] = [],
    faces: number[] = []
  const segments = 36
  const sq = (n: number) => Math.sign(n) * Math.pow(Math.abs(n), 0.56)
  sections.forEach(([z, w, b, t, taper], i) => {
    for (let j = 0; j < segments; j++) {
      const a = (Math.PI * 2 * j) / segments
      const y = (1 + sq(Math.cos(a))) * 0.5
      positions.push(w * sq(Math.sin(a)) * (1 - y * taper), b + (t - b) * y, z)
      if (i === 0) continue
      const k = i * segments + j,
        next = i * segments + ((j + 1) % segments)
      faces.push(k - segments, k, next, k - segments, next, next - segments)
    }
  })
  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.Float32BufferAttribute(positions, 3))
  geo.setIndex(faces)
  geo.computeVertexNormals()
  return geo
}
const base = bodywork([
  [-2.197, 0.016, 0.462, 0.47, 0],
  [-2.192, 0.53, 0.302, 0.62, 0.02],
  [-2.167, 0.726, 0.248, 0.661, 0.012],
  [-2.088, 0.851, 0.207, 0.711, 0.003],
  [-1.88, 0.908, 0.162, 0.784, 0.004],
  [-1.53, 0.916, 0.157, 0.862, 0.013],
  [-1.04, 0.909, 0.156, 0.92, 0.029],
  [-0.583, 0.904, 0.155, 0.927, 0.023],
  [0.33, 0.901, 0.156, 0.934, 0.02],
  [0.99, 0.916, 0.161, 0.955, 0.022],
  [1.58, 0.915, 0.18, 0.947, 0.041],
  [1.933, 0.882, 0.226, 0.918, 0.026],
  [2.077, 0.808, 0.28, 0.849, 0.047],
  [2.153, 0.627, 0.329, 0.769, 0.081],
  [2.161, 0.01, 0.598, 0.61, 0],
])
const canopy = bodywork([
  [-1.14, 0.67, 0.733, 0.82, 0.08],
  [-0.944, 0.767, 0.798, 0.919, 0.064],
  [-0.58, 0.789, 0.816, 1.166, 0.128],
  [-0.19, 0.789, 0.836, 1.365, 0.163],
  [0.09, 0.784, 0.831, 1.425, 0.16],
  [0.69, 0.784, 0.838, 1.457, 0.153],
  [1.02, 0.784, 0.858, 1.412, 0.169],
  [1.37, 0.774, 0.85, 1.206, 0.124],
  [1.79, 0.749, 0.797, 0.914, 0.06],
])
const roof = bodywork([
  [-0.19, 0.536, 1.346, 1.375, 0.01],
  [0.09, 0.582, 1.398, 1.433, 0.017],
  [0.69, 0.583, 1.431, 1.465, 0.016],
  [1.02, 0.515, 1.397, 1.424, 0.02],
])
const tire = new T.CylinderGeometry(0.312, 0.312, 0.179, 24)
const wheel = new T.CylinderGeometry(0.204, 0.204, 0.182, 24)
const steelTrim = steel(0x9a9fa2, 0.65, 0.27)
const windscreen = new T.ShaderMaterial({
  uniforms: { sky },
  vertexShader: projection,
  fragmentShader:
    panorama +
    `
    void main(){
      vec3 d=normalize(world-cameraPosition);
      vec3 N=normalize(axis);
      vec3 r=reflect(d,N);
      float f=pow(1.-abs(dot(N,d)),3.);
      vec3 c=streetSky(r)*vec3(.25,.31,.32)*(.23+.71*f);
      gl_FragColor=vec4(c+vec3(.018,.025,.031),1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }
  `,
})
const headlamp = steel(0x97a4ac, 0.79, 0.21)
const trimEdge = steel(0x252b34, 0.37, 0.35)
const bluePlate = new T.MeshStandardMaterial({
  map: texture(320, 96, (c) => {
    c.fillStyle = '#214579'
    c.fillRect(0, 0, 320, 96)
    c.strokeStyle = '#aec6d9'
    c.lineWidth = 3
    c.strokeRect(5, 5, 310, 86)
    c.fillStyle = '#dfebf0'
    c.textAlign = 'center'
    c.font = 'bold 48px monospace'
    c.fillText('鲁 B · H F', 160, 65)
  }),
  roughness: 0.43,
})
const rearLight = steel(0x902a20, 0.35, 0.23)
const tireRubber = steel(0x17191d, 0, 0.74)
const drl = steel(0xdce2e1, 0.34, 0.27)
drl.emissive.set(0x46433a)
const finishes = [0xbfc4cb, 0x30383f, 0xe4e3de, 0x61676e, 0x363e4b].map((i) => steel(i, 0.347, 0.225))
const grille = steel(0x121719, 0.04, 0.71)
const groundContact = new T.MeshBasicMaterial({
  transparent: true,
  depthWrite: false,
  map: texture(128, 256, (c) => {
    c.filter = 'blur(8px)'
    c.fillStyle = '#0b0910e6'
    c.fillRect(19, 21, 90, 216)
  }),
})
function vehicle(parent: Parent, i: number) {
  const g = group(parent, i * 3.5, -0.04, 13.19 + 0.6 * Math.sin(i * 3.82))
  g.rotation.y = 0.066 * Math.sin(8.42 * i) + (i % 3 === 0 ? Math.PI : 0)
  g.scale.set(
    1 + 0.054 * Math.sin(i * 4.22),
    1 + 0.081 * Math.sin(i * 3.4),
    1 + 0.085 * Math.sin(i * 6.72),
  )
  const m = finishes[(i + 5) % finishes.length]
  box(g, trim, 0, 0.438, 2.156, 0.516, 0.16, 0.022, true)
  box(g, bluePlate, 0, 0.438, 2.172, 0.44, 0.13, 0.012, true)
  box(g, black, 0, 0.254, 1.965, 1.438, 0.091, 0.23, true)
  box(g, trimEdge, 0, 0.593, 2.16, 1.15, 0.024, 0.016, true)
  box(g, steelTrim, 0, 0.682, 2.151, 0.143, 0.045, 0.024, true)
  mesh(g, base, m)
  mesh(g, canopy, windscreen)
  mesh(g, roof, m)

  box(g, grille, 0, 0.396, -2.196, 0.894, 0.225, 0.043, true)
  for (let j = 0; j < 5; j++) box(g, trimEdge, 0, 0.323 + j * 0.037, -2.222, 0.872, 0.012, 0.012)
  box(g, trimEdge, 0, 0.433, -2.244, 0.49, 0.158, 0.036, true)
  box(g, bluePlate, 0, 0.433, -2.263, 0.455, 0.137, 0.011, true)
  box(g, steelTrim, 0, 0.573, -2.194, 0.153, 0.044, 0.031, true)
  box(g, trim, 0, 0.216, -2.027, 1.43, 0.087, 0.244, true)
  for (const side of [-1, 1]) {
    const lamp = group(g, side * 0.602, 0.603, -2.135)
    lamp.rotation.y = -side * 0.39
    box(lamp, trimEdge, 0, 0, 0.01, 0.466, 0.141, 0.06, true)
    box(lamp, headlamp, 0, 0, -0.012, 0.44, 0.115, 0.056, true)
    box(lamp, drl, 0, 0.035, -0.041, 0.413, 0.016, 0.012, true)
    box(lamp, black, 0, -0.014, -0.046, 0.298, 0.036, 0.011, true)
    box(lamp, grille, 0.087 * side, -0.241, -0.016, 0.218, 0.12, 0.085, true)
    box(g, trimEdge, side * 0.671, 1.135, -0.559, 0.049, 0.043, 0.942).rotation.set(
      -0.544,
      -side * 0.158,
      0,
    )
    box(g, m, side * 0.627, 1.129, 1.36, 0.102, 0.044, 0.862).rotation.set(0.583, side * 0.149, 0)
    box(g, trimEdge, side * 0.715, 1.146, 0.24, 0.068, 0.552, 0.075).rotation.z = side * 0.225
    box(g, trimEdge, side * 0.842, 0.938, -0.627, 0.198, 0.055, 0.055)
    box(g, m, side * 0.965, 0.989, -0.639, 0.198, 0.099, 0.126, true)
    box(g, rearLight, side * 0.599, 0.737, 2.087, 0.408, 0.116, 0.087, true).rotation.y = side * 0.28
    box(g, rearLight, side * 0.473, 0.713, 2.14, 0.226, 0.022, 0.022)
    box(g, black, side * 0.529, 0.257, 2.081, 0.264, 0.052, 0.061, true)
    for (const d of [-1, 1]) {
      const z = d * 1.418
      mesh(g, tire, tireRubber, side * 0.852, 0.319, z).rotation.z = Math.PI / 2
      mesh(g, wheel, steelTrim, side * 0.854, 0.319, z).rotation.z = Math.PI / 2
      for (let j = 0; j < 6; j++) {
        const a = (Math.PI * j) / 3
        box(
          g,
          trim,
          side * 0.948,
          0.319 + Math.cos(a) * 0.113,
          z + Math.sin(a) * 0.113,
          0.012,
          0.131,
          0.045,
          true,
        ).rotation.x = a
      }
      box(g, steelTrim, side * 0.872, 0.777, 0.455 + d * 0.438, 0.024, 0.032, 0.161, true)
    }
  }
  plane(g, groundContact, 0, 0.006, 0, 2.88, 5.68).rotation.x = -Math.PI / 2
}

const offices = texture(1024, 1024, (c) => {
  let seed = 132
  const rand = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 4294967296
  }
  c.fillStyle = '#455262'
  c.fillRect(0, 0, 1024, 1024)
  for (let y = 0; y < 8; y++)
    for (let x = 0; x < 12; x++) {
      const w = 1024 / 12,
        h = 128
      const open = rand() < 0.21
      const gradient = c.createLinearGradient(x * w, y * h, x * w, (y + 1) * h)
      gradient.addColorStop(0, open ? '#f6c391' : '#768a9b')
      gradient.addColorStop(1, open ? '#765645' : '#243447')
      c.fillStyle = gradient
      c.fillRect(x * w + 2, y * h + 2, w - 4, h - 6)
      if (open || rand() < 0.3) {
        c.fillStyle = open ? '#ffeed6' : '#25334266'
        c.fillRect(x * w + 7, y * h + 12, w - 14, 4)
        for (let j = 0; j < 5; j++) c.fillRect(x * w + 7, y * h + 20 + j * 7, w - 14, 1.5)
      }
      c.fillStyle = '#1a2437a6'
      for (let j = 0; j < 3; j++)
        c.fillRect(x * w + rand() * 60, y * h + 71 + rand() * 40, rand() * 28, 12)
      c.fillStyle = '#171e2b'
      c.fillRect(x * w, y * h + 94, w, 16)
      c.fillStyle = '#89929a'
      c.fillRect(x * w, y * h + 108, w, 7)
    }
})
const windows = new T.MeshStandardMaterial({
  map: offices,
  metalness: 0.21,
  roughness: 0.38,
  emissiveMap: offices,
  emissive: new T.Color(0.31, 0.26, 0.22),
})
const granite = steel(0x87878a, 0.18, 0.69)
export function oppositeBlock(p: Parent) {
  for (let k = -3; k <= 3; k++) {
    const wing = group(p, k * 11.75, 0, 24 + Math.sin(k * 7.85) * 2.71)
    const height = 15.1 + 4.74 * Math.cos(3.68 * k)
    box(wing, granite, 0, height / 2, 0, 10.8, height, 9)
    for (const s of [-1, 1]) {
      plane(wing, windows, s * 5.403, height / 2, 0, 8.8, height - 0.25).rotation.y = (s * Math.PI) / 2
      box(wing, trim, s * 5.092, height / 2, -4.514, 0.24, height, 0.322)
    }
    const elevations = offices.clone()
    elevations.wrapS = T.RepeatWrapping
    elevations.offset.x = (k + 3) * 0.213
    const curtain = windows.clone()
    curtain.map = curtain.emissiveMap = elevations
    plane(wing, curtain, 0, height / 2, -4.509, 10.5, height - 0.25).rotation.y = Math.PI
    box(wing, trim, 0, 1.248, -4.841, 3.21, 2.496, 0.422)
    box(wing, steelTrim, 0, 2.614, -5.102, 3.72, 0.145, 1.08)
    plane(wing, glass, 0, 1.199, -5.061, 2.94, 2.311).rotation.y = Math.PI
    box(wing, graphite, 0, 1.208, -5.081, 0.087, 2.416, 0.031)
    for (let n = -4; n <= 4; n++) box(wing, granite, n * 1.123, height / 2, -4.62, 0.059, height, 0.234)
    for (let n = 0; n <= 8; n++)
      box(wing, steelTrim, 0, 0.115 + ((height - 0.235) * n) / 8, -4.609, 10.765, 0.12, 0.264)
    box(wing, trim, 0, 0.19, -4.661, 10.849, 0.38, 0.612)
    box(wing, graphite, 1.22, height + 0.42, 0, 3.46, 0.84, 3.55)
  }
  for (let i = -5; i <= 5; i++) if (i !== 2 && i !== -3) vehicle(p, i)
  for (const s of [-1, 1]) {
    box(p, granite, s * 24, 1.47, 6, 1.6, 3.04, 24)
    for (let i = 0; i < 4; i++) {
      const h = 8.1 + 2.62 * (i % 2)
      const z = 3 + i * 4.82
      box(p, granite, s * 24, 4.8, z, 1.5, h, 4.8)
      plane(p, windows, s * 23.14, h / 2 + 0.2, z, 4.61, h).rotation.y = (-s * Math.PI) / 2
    }
    for (let i = 0; i <= 5; i++) box(p, steelTrim, s * 23.1, i * 1.6, 10.2, 0.15, 0.092, 19.3)
    for (let i = 0; i < 4; i++) {
      const y = 2 + i * 0.084
      const x = s * (7.62 + i * 3.86)
      box(p, trim, x, y, 16.02, 0.088, 2 * y, 0.088)
      box(p, steelTrim, x, y * 2, 15.79, 0.146, 0.081, 0.68)
      box(p, drl, x, y * 2 - 0.052, 15.79, 0.131, 0.024, 0.574)
    }
  }
}
