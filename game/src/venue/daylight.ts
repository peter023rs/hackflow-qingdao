import * as T from 'three'
import { HDRLoader } from 'three/addons/loaders/HDRLoader.js'
import panorama from './maps/sunset_jhbcentral_2k.hdr?url'
import { batch, box, group, plane, steel, type Parent, V } from '../geometry'
import { solarTime } from './solar'
import { hall } from './layout'
import { alloy, paint, plaster, trim, scan } from './materials'

// The enclosed conference room can also be staged with a west-facing
// clerestory. The sash, posts, sunshades and the room all cast real shadows.
export const lowSun = new V(1, 0.208, -0.376).normalize()
export const sunDirection = lowSun.clone()
export const streetSun = new V()
export const windowsOpen = { value: 1 }
export const afterlight = { value: 0 }
export const beam = { value: 1 }
export const night = { value: 0 }
export const day = { value: 0 }
export const automatic = { value: 0 }
const modes = ['auto', 'golden', 'conference', 'afterlight'] as const
const saved = new URLSearchParams(location.search).get('light') ?? localStorage.getItem('venue-lighting')
export let lightingMode = modes.find((mode) => mode === saved) ?? 'auto'
export function cycleLighting() {
  lightingMode = modes[(modes.indexOf(lightingMode) + 1) % modes.length]
  localStorage.setItem('venue-lighting', lightingMode)
}

export function updateDaylight(seconds: number) {
  const auto = lightingMode === 'auto'
  const sun = solarTime(seconds)
  automatic.value = Number(auto)
  windowsOpen.value = Number(lightingMode !== 'conference')
  sunDirection.copy(auto ? sun.direction : lowSun)
  if (auto) streetSun.copy(sunDirection)
  else streetSun.set(-30.6, 11.5, 18.86).normalize()
  afterlight.value = auto ? sun.dusk : Number(lightingMode === 'afterlight')
  night.value = auto ? sun.night : 0
  day.value = auto ? sun.day : 0
  beam.value = auto ? sun.beam : 1
  return sun.minute
}
updateDaylight(0)

// A full moon moves opposite the sun. Use the same disc and halo in both views.
export const moonGLSL = `
  vec3 moonlight(vec3 dir,vec3 sun){
    float alignment=max(0.,dot(dir,-sun));
    float disc=smoothstep(.99991,.99996,alignment);
    return vec3(.55,.72,1.)*(2.4*disc+.13*pow(alignment,290.)+.06*pow(alignment,18.));
  }
`

// Project the far shore by viewing direction so the real mullions and
// shades slide across the skyline as the camera moves along the wall.
export const coast = { value: scan('qingdao') }
coast.value.wrapS = T.MirroredRepeatWrapping
coast.value.wrapT = T.ClampToEdgeWrapping
export const coastGLSL = `
  uniform sampler2D coast;
  uniform float afterlight,automatic,night,day,beam;
  vec3 bay(vec3 dir){
    float azimuth=atan(dir.z,dir.x);
    float elevation=asin(clamp(dir.y,-1.,1.));
    vec2 uv=vec2(.62+(azimuth+.38)*.65,.138+elevation*1.34);
    vec3 city=texture2D(coast,uv).rgb;
    // Preserve the silhouette and colored cloud detail in the HDR buffer.
    vec3 clouds=mix(vec3(dot(city,vec3(.23,.66,.11))),city,.69);
    vec3 twilight=mix(vec3(.075,.087,.103)+clouds*2.15,vec3(.105,.14,.23),smoothstep(.49,.77,elevation));
    float luma=dot(city,vec3(.23,.66,.11));
    vec3 daylight=vec3(.18,.34,.59)+vec3(1.8,2.1,2.4)*sqrt(luma);
    vec3 evening=mix(twilight,daylight,day);
    vec3 lights=city*4.*smoothstep(.16,.6,luma)*(1.-smoothstep(.12,.2,uv.y));
    vec3 midnight=vec3(.008,.018,.056)+luma*vec3(.048,.092,.21)+lights;
    return mix(evening,midnight,night);
  }
`
export const sky = { value: null as T.DataTexture | null }
export const skyReady = new HDRLoader()
  .loadAsync(panorama)
  .then((tex) => {
    tex.wrapS = T.RepeatWrapping
    tex.generateMipmaps = true
    tex.minFilter = T.LinearMipmapLinearFilter
    sky.value = tex
  })
  .catch(() => {
    console.warn('HDR backdrop unavailable')
  })

const glazing = new T.ShaderMaterial({
  uniforms: {
    sky,
    coast,
    afterlight,
    automatic,
    night,
    day,
    beam,
    grain: { value: plaster },
    sun: { value: sunDirection },
  },
  vertexShader: `
    varying vec3 point;
    void main(){
      vec4 p=modelMatrix*vec4(position,1.);
      point=p.xyz;
      gl_Position=projectionMatrix*viewMatrix*p;
    }`,
  fragmentShader: `
    ${coastGLSL}
    ${moonGLSL}
    varying vec3 point;
    uniform sampler2D sky,grain;
    uniform vec3 sun;
    void main(){
      vec3 d=normalize(point-cameraPosition);
      float u=atan(d.z,d.x)*.159155+.6684;
      float v=asin(clamp(d.y,-1.,1.))*.31831+.481;
      vec3 view=texture2D(sky,vec2(u,v)).rgb;
      float a=max(0.,dot(sun,d));
      float grime=texture2D(grain,point.zy*vec2(.45,.15)).r;
      float edge=1.-smoothstep(1.95,2.28,point.y);
      vec3 light=vec3(.8,.92,1.15)*view*1.58;
      light+=vec3(1.,.655,.316)*(.6*pow(a,12.)+3.*pow(a,138.)+82.*pow(a,6200.));
      if(automatic>.5 || afterlight>.5){
        light=bay(d)+night*moonlight(d,sun);
        vec3 tint=mix(vec3(1.,.44,.138),vec3(1.,.93,.78),day);
        light+=beam*tint*(.24*pow(a,28.)+1.39*pow(a,374.)+28.*pow(a,15800.));
        light+=vec3(.045,.071,.12)*pow(1.-abs(d.x),3.);
      }
      light*=.82+.53*grime-edge*.27;
      gl_FragColor=vec4(light,1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
})
const frame = steel(0x41434a, 0.67, 0.31)
const reveal = steel(0x989898, 0.25, 0.51)
const fin = steel(0xababa9, 0.64, 0.35)
export function westWall(parent: Parent) {
  const x = hall.halfWidth
  const closed = group(parent)
  box(closed, paint, x + 0.12, 3.1, -0.5, 0.24, 6.2, 31)
  const open = group(parent)
  const bottom = 1.94,
    top = 5.08
  box(open, paint, x + 0.12, bottom / 2, -0.5, 0.24, bottom, 31)
  box(open, paint, x + 0.12, top + 0.67, -0.5, 0.24, 1.34, 31)
  for (const [z, width] of [
    [-14, 4],
    [13.5, 3],
  ])
    box(open, paint, x + 0.12, (top + bottom) / 2, z, 0.24, top - bottom, width)
  for (const y of [bottom, top]) {
    box(open, reveal, x + 0.11, y, 0, 0.6, 0.1, 24.3)
    box(open, frame, x + 0.14, y, 0, 0.18, 0.164, 24)
    box(open, alloy, x - 0.194, y, 0, 0.026, 0.107, 24.18)
    box(open, trim, x + 0.08, y + (y === top ? -0.091 : 0.091), 0, 0.095, 0.022, 24)
  }
  for (let n = 0; n <= 8; n++) {
    const z = -12 + n * 3
    box(open, reveal, x + 0.07, 3.51, z, 0.48, 3.14, 0.326)
    box(open, frame, x - 0.175, 3.51, z, 0.08, 3.18, 0.247)
    for (const s of [-1, 1]) {
      box(open, trim, x + 0.047, 3.51, z + 0.171 * s, 0.19, 3.16, 0.034)
      box(open, alloy, x - 0.216, 3.51, z + 0.114 * s, 0.01, 3.12, 0.008)
    }
    if (n === 8) continue
    for (let i = 1; i <= 2; i++) {
      box(open, frame, x + 0.072, 3.5, z + i, 0.125, 3.12, 0.052)
      box(open, alloy, x + 0.008, 3.5, z + i, 0.01, 3.12, 0.02)
    }
    box(open, frame, x + 0.11, 4.42, z + 1.5, 0.15, 0.049, 2.79)
    // Projecting metal fins break up the light, leaving alternating bands.
    for (let i = 0; i < (n % 3 === 1 ? 6 : 2); i++)
      box(open, fin, x + 0.51, 4.951 - i * 0.164, z + 1.5, 0.642, 0.028, 2.91).rotation.z = -0.227
    for (const height of [2.08, 4.32]) {
      box(open, trim, x, height, z + 0.29, 0.15, 0.064, 0.029)
      box(open, frame, x - 0.07, height + 0.075, z + 0.29, 0.045, 0.163, 0.041)
    }
  }
  batch(open)
  // Keep panorama behind the physical fins. Only rays through the openings see it.
  const pane = plane(open, glazing, x + 1.16, 3.65, 0, 51, 12)
  pane.rotation.y = -Math.PI / 2
  return (on: boolean) => {
    closed.visible = !on
    open.visible = on
  }
}
