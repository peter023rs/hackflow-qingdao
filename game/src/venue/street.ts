import { parallax, probes } from './courtyardLight'
import { utilities } from './laneDetails'
import * as T from 'three'
import { mesh, type Parent } from '../geometry'
import { afterlight, automatic, beam, day, moonGLSL, night, sky, streetSun } from './daylight'
import { scan, plaster, outdoorReflections } from './materials'
import { lane, galvanized } from './serviceLane'
import { district } from './district'
import { carPark } from './parking'
import { pavement } from './paving'

const evening = scan('dusk_sky')
evening.wrapT = T.ClampToEdgeWrapping
// A single full-azimuth horizon is shared by the glazing and environment.
// Keep the sunset low. The brighter clouds turn to cooler open sky overhead.
const skyUniforms = {
  sky,
  afterlight,
  automatic,
  beam,
  day,
  night,
  sun: { value: streetSun },
  evening: { value: evening },
}
const panorama = `
 uniform sampler2D sky,evening;
 uniform float afterlight,automatic,beam,day,night;
 uniform vec3 sun;
 varying vec3 point;
 ${moonGLSL}
 vec3 skyAt(vec3 dir) {
  vec2 uv=vec2(atan(dir.z,dir.x)*.15915494+.197,asin(clamp(dir.y,-1.,1.))*.31830989+.5);
  float a=max(0.,dot(dir,sun));
  if(automatic>.5){
    // Rotate the brightest patch of the cloud panorama with the sun.
    uv.x+=.41-atan(sun.z,sun.x)*.15915494;
    vec3 clouds=texture2D(evening,vec2(uv.x,max(.502,uv.y))).rgb;
    float luma=dot(clouds,vec3(.23,.66,.11));
    vec3 blue=vec3(.19,.42,.86)+luma*vec3(1.49,1.62,1.78);
    vec3 skyColor=mix(clouds*vec3(1.59,1.395,1.324),blue,day);
    skyColor=mix(skyColor,vec3(.008,.018,.056)+luma*vec3(.052,.1,.21),night);
    vec3 sunlight=mix(vec3(1.,.49,.18),vec3(1.,.92,.8),day);
    return skyColor+night*moonlight(dir,sun)+beam*sunlight*(.58*pow(a,13.)+1.17*pow(a,120.)+28.*pow(a,15800.));
  }
  vec3 daylight=texture2D(sky,vec2(uv.x,max(.568,uv.y))).rgb;
  vec3 dusk=texture2D(evening,vec2(uv.x,max(.502,uv.y))).rgb;

  vec3 tint=vec3(1.,.608,.317);
  vec3 hazy=dusk*vec3(1.59,1.395,1.324)+tint*(.58*pow(a,13.)+1.17*pow(a,120.)+23.*pow(a,3800.));
  return mix(daylight*1.26+tint*(.68*pow(a,6.)+14.*pow(a,490.)),hazy,afterlight);
 }
`
const skyMaterial = new T.ShaderMaterial({
  side: T.BackSide,
  depthWrite: false,
  uniforms: skyUniforms,
  vertexShader: `
 varying vec3 point;
 void main(){
  point=position.xyz;
  vec4 clip=projectionMatrix*viewMatrix*vec4(cameraPosition+point,1.);
  gl_Position=clip.xyww;
 }`,
  fragmentShader:
    panorama +
    `
 void main(){
  gl_FragColor=vec4(skyAt(normalize(point)),1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
 }`,
})
export const glass = new T.ShaderMaterial({
  transparent: true,
  side: T.DoubleSide,
  depthWrite: false,
  forceSinglePass: true,
  uniforms: {
    ...skyUniforms,
    grain: { value: plaster },
    ...probes,
  },
  vertexShader: `
 varying vec3 point,axis;
 varying vec2 coord;
 void main(){
   axis=normalize(mat3(modelMatrix)*normal);
   coord=uv;
   point=(modelMatrix*vec4(position,1.)).xyz;
   gl_Position=projectionMatrix*viewMatrix*vec4(point,1.);
 }`,
  fragmentShader:
    panorama +
    `
 varying vec3 axis;
 varying vec2 coord;
 uniform sampler2D grain;
 ${parallax}
 void main(){
  vec3 ray=normalize(point-cameraPosition);
  vec3 n=normalize(axis);
  float f=pow(1.-abs(dot(ray,n)),4.);
  float dust=texture2D(grain,point.xy*vec2(.55,.26)).r;
  vec3 dir=reflect(ray,n);
  dir.y+=.009*dust;
  vec3 c=skyAt(normalize(dir))*vec3(.24,.295,.35);
  c=mix(vec3(.053,.066,.071)*(1.-.75*night),c,smoothstep(-.07,.27,dir.y));
  if (captureReady>.5){
    vec3 view=reflectedCourt(point,dir,.043+.04*dust);
    c=mix(c,view*vec3(.837,.906,.951),.89);
  }
  vec2 edge=min(coord,1.-coord);
  float rim=1.-smoothstep(.0,.034,min(edge.x,edge.y*2.1));
  gl_FragColor=vec4(c*(.911+dust*.24-.61*rim),.253+.62*f+.119*rim);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
 }`,
})
glass.userData.finish = 'glass'
export function streetDetails(p: Parent) {
  p.parent!.name = 'Courtyard'
  const dome = mesh(p, new T.SphereGeometry(135, 48, 24), skyMaterial)
  dome.renderOrder = -10
  dome.frustumCulled = false
  pavement(p)
  lane(p)
  const dressing = new T.Group()
  dressing.name = 'LaneDetails'
  utilities(dressing)
  p.add(dressing)
  district(p)
  outdoorReflections(galvanized, ...carPark(p))
}

// Position the captures between real occluders. Only a material change to
// illumination requires new probes. Surface reflection directions still change
// per fragment, on every frame. Never bind a probe while rendering into it.
export function courtyardReflections(scene: T.Scene, renderer: T.WebGLRenderer) {
  const capturedSun = new T.Vector3()
  const hidden: T.Object3D[] = []
  let exposure = -11,
    capturedMode = -1
  const supportsFloat = renderer.extensions.has('EXT_color_buffer_float')
  let street: T.CubeCamera | undefined, entry: T.CubeCamera | undefined
  function create(x: number, y: number, z: number) {
    const target = new T.WebGLCubeRenderTarget(matchMedia('(pointer: coarse)').matches ? 256 : 512, {
      type: supportsFloat ? T.HalfFloatType : T.UnsignedByteType,
      generateMipmaps: true,
      minFilter: T.LinearMipmapLinearFilter,
    })
    const view = new T.CubeCamera(0.087, 218, target)
    view.position.set(x, y, z)
    return view
  }
  return () => {
    const level = day.value - afterlight.value - night.value
    if (
      automatic.value === capturedMode &&
      Math.abs(exposure - level) < 0.205 &&
      capturedSun.dot(streetSun) > 0.968
    )
      return
    capturedMode = automatic.value
    capturedSun.copy(streetSun)
    exposure = level
    street ??= create(-14.39, 1.93, 46.23)
    entry ??= create(-13.03, 1.48, 35.59)
    probes.streetProbe.value = probes.doorProbe.value = null
    probes.captureReady.value = 0
    scene.traverseVisible((o) => {
      if (o.userData.firstPerson) {
        hidden.push(o)
        o.visible = false
      }
    })
    const updating = renderer.shadowMap.autoUpdate
    renderer.shadowMap.autoUpdate = false
    renderer.shadowMap.needsUpdate = true
    try {
      street.update(renderer, scene)
      entry.update(renderer, scene)
      probes.streetProbe.value = street.renderTarget.texture
      probes.doorProbe.value = entry.renderTarget.texture
      probes.captureReady.value = 1
    } finally {
      for (const part of hidden) part.visible = true
      hidden.length = 0
      renderer.shadowMap.autoUpdate = updating
    }
  }
}
