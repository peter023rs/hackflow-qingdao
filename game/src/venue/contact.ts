import * as T from 'three'
import { hinge } from './layout'

// A small, millimetre-scale height map catches contact that a room-wide
// sun shadow loses. Update the lid, palms, papers and keys together.
export function deskContact(scene: T.Scene, renderer: T.WebGLRenderer) {
  const centre = new T.Vector2(hinge.x + 0.84, hinge.z - 0.19)
  const camera = new T.OrthographicCamera(-1.8, 1.8, 1.8, -1.8, 0.01, 2.01)
  camera.position.set(centre.x, 2.01, centre.y)
  camera.up.set(0, 0, -1)
  camera.lookAt(centre.x, 0, centre.y)
  const depth = new T.MeshDepthMaterial({ side: T.DoubleSide })
  const target = new T.WebGLRenderTarget(1536, 1536, {
    depthTexture: new T.DepthTexture(1536, 1536),
    format: T.RedFormat,
  })
  const uniforms = {
    deskDepth: { value: target.depthTexture },
    deskCenter: { value: centre },
    localOcclusion: { value: 0 },
  }
  return {
    uniforms,
    update(eye: T.Vector3, quality: string) {
      const d = Math.hypot(eye.x - centre.x, eye.z - centre.y)
      uniforms.localOcclusion.value = quality === 'low' ? 0 : 1 - T.MathUtils.smoothstep(d, 5, 8)
      if (!uniforms.localOcclusion.value) return
      const old = renderer.getRenderTarget(),
        shadows = renderer.shadowMap.autoUpdate
      const original = scene.overrideMaterial
      renderer.shadowMap.autoUpdate = false
      scene.overrideMaterial = depth
      renderer.setRenderTarget(target)
      renderer.render(scene, camera)
      renderer.setRenderTarget(old)
      renderer.shadowMap.autoUpdate = shadows
      scene.overrideMaterial = original
    },
  }
}
export const occlusionGLSL = `
  uniform sampler2D deskDepth;
  uniform vec2 deskCenter;
  uniform float localOcclusion;
  float tableShadow(vec3 p,vec3 n){
    vec2 local=(p.xz-deskCenter)*vec2(1.,-1.);
    if(localOcclusion==0. || abs(local.x)>1.78 || abs(local.y)>.64 ||
       p.y<.749 || p.y>.858 || n.y<.5) return 1.;
    vec2 uv=local/3.6+.5;
    float seed=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.00584))))*6.283;
    vec2 dir=vec2(cos(seed),sin(seed));
    float total=0.;
    for(int i=0;i<22;i++){
      float t=(float(i)+.5)/22.;
      float reach=.003+t*t*.128;
      vec2 v=dir*reach;
      float top=2.-2.*texture2D(deskDepth,uv+v/3.6).r;
      float diff=top-p.y+dot(n.xz,v*vec2(1.,-1.))/max(n.y,.001);
      total+=smoothstep(.00075,.0018+reach*.92,diff)*(1.-smoothstep(.116,.38,diff));
      dir=mat2(-.73737,.67549,-.67549,-.73737)*dir;
    }
    float vignette=1.-smoothstep(1.51,1.78,abs(local.x));
    return 1.-localOcclusion*vignette*min(.78,total*.057);
  }
`
