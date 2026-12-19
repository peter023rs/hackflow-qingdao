import * as T from 'three'
import { mesh, type Parent } from '../geometry'
import { afterlight, sky } from './daylight'
import { scan, plaster, outdoorReflections } from './materials'
import { lane, galvanized } from './serviceLane'
import { district } from './district'
import { carPark } from './parking'
import { pavement } from './paving'

const evening = scan('dusk_sky')
evening.wrapT = T.ClampToEdgeWrapping
// A single full-azimuth horizon is shared by the glazing and environment.
// Keep the sunset low. The brighter clouds turn to cooler open sky overhead.
const panorama = `
 uniform sampler2D sky,evening;
 uniform float afterlight;
 varying vec3 point;
 vec3 skyAt(vec3 dir) {
  vec2 uv=vec2(atan(dir.z,dir.x)*.15915494+.197,asin(clamp(dir.y,-1.,1.))*.31830989+.5);
  vec3 day=texture2D(sky,vec2(uv.x,max(.568,uv.y))).rgb;
  vec3 dusk=texture2D(evening,vec2(uv.x,max(.502,uv.y))).rgb;
  float a=max(0.,dot(dir,normalize(vec3(-.78,.24,.48))));
  vec3 tint=vec3(1.,.608,.317);
  vec3 hazy=dusk*vec3(1.59,1.395,1.324)+tint*(.58*pow(a,13.)+1.17*pow(a,120.)+23.*pow(a,3800.));
  return mix(day*1.26+tint*(.68*pow(a,6.)+14.*pow(a,490.)),hazy,afterlight);
 }
`
const skyMaterial = new T.ShaderMaterial({
  side: T.BackSide,
  depthWrite: false,
  uniforms: { sky, afterlight, evening: { value: evening } },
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
    sky,
    afterlight,
    evening: { value: evening },
    grain: { value: plaster },
    courtyard: { value: null },
    hasProbe: { value: 0 },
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
 uniform samplerCube courtyard;
 uniform float hasProbe;
 void main(){
  vec3 ray=normalize(point-cameraPosition);
  vec3 n=normalize(axis);
  float f=pow(1.-abs(dot(ray,n)),4.);
  float dust=texture2D(grain,point.xy*vec2(.55,.26)).r;
  vec3 dir=reflect(ray,n);
  dir.y+=.009*dust;
  vec3 c=skyAt(normalize(dir))*vec3(.24,.295,.35);
  c=mix(vec3(.053,.066,.071),c,smoothstep(-.07,.27,dir.y));
  // Distant apartments and the actual lot, projected on a finite box.
  vec3 probeRay=dir*max(4.,14./max(.39,dir.z))+point-vec3(-14.39,1.82,47.1);
  vec3 capture=textureCube(courtyard,normalize(probeRay)).rgb;
  c=mix(c,capture*.78,hasProbe*.73);
  vec2 edge=min(coord,1.-coord);
  float rim=1.-smoothstep(.0,.034,min(edge.x,edge.y*2.1));
  gl_FragColor=vec4(c*(.911+dust*.24-.61*rim),.32+.56*f+.113*rim);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
 }`,
})
glass.userData.finish = 'glass'
export function streetDetails(p: Parent) {
  const dome = mesh(p, new T.SphereGeometry(135, 48, 24), skyMaterial)
  dome.renderOrder = -10
  dome.frustumCulled = false
  pavement(p)
  lane(p)
  district(p)
  outdoorReflections(galvanized, ...carPark(p))
}

// The parked cars, building and trees are stationary. One capture per lighting
// change keeps the reflected architecture in place during mouse-look.
export function courtyardReflections(scene: T.Scene, renderer: T.WebGLRenderer) {
  let exposed: boolean | undefined
  const materials = new Set<T.MeshStandardMaterial>()
  scene.traverse((o) => {
    if (o instanceof T.Mesh && o.material.userData.finish === 'coachwork') materials.add(o.material)
  })
  let target: T.WebGLCubeRenderTarget | undefined
  return (dusk: boolean) => {
    if (exposed === dusk) return
    exposed = dusk
    target ??= new T.WebGLCubeRenderTarget(256, {
      type: renderer.extensions.has('EXT_color_buffer_float') ? T.HalfFloatType : T.UnsignedByteType,
      generateMipmaps: true,
      minFilter: T.LinearMipmapLinearFilter,
    })
    const camera = new T.CubeCamera(0.1, 213, target)
    camera.position.set(-14.39, 1.82, 47.1)
    glass.uniforms.courtyard.value = null
    glass.uniforms.hasProbe.value = 0
    for (const m of materials) m.envMap = null
    camera.update(renderer, scene)
    glass.uniforms.courtyard.value = target.texture
    glass.uniforms.hasProbe.value = 1
    for (const m of materials) {
      m.envMap = target.texture
      m.envMapIntensity = 0.94
      m.needsUpdate = true
    }
  }
}
