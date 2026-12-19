import * as T from 'three'
import { Reflector } from 'three/addons/objects/Reflector.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { plaster } from './materials'

// All four control-room panes share one flat wall. Mask a single planar
// reflection with the four actual glass meshes; their desk interiors remain
// visible through the Fresnel reflection. Match their local right/front axes.
export function observationGlass(scene: T.Scene, floor: Reflector) {
  const panes: T.BufferGeometry[] = []
  const players: T.Object3D[] = []
  scene.updateMatrixWorld(true)
  const pose = new T.Matrix4().makeRotationY(Math.PI).setPosition(0, 0, 15.054)
  const inv = pose.clone().invert()
  scene.traverse((o) => {
    if (o.userData.firstPerson) players.push(o)
    if (o instanceof T.Mesh && o.material.userData.finish === 'booth') {
      panes.push(o.geometry.clone().applyMatrix4(inv.clone().multiply(o.matrixWorld)))
    }
  })
  if (!panes.length) return
  const mirror = new Reflector(mergeGeometries(panes), {
    textureWidth: 1024,
    textureHeight: 640,
    multisample: 0,
    clipBias: 0.0008,
  })
  for (const g of panes) g.dispose()
  mirror.rotation.y = Math.PI
  mirror.position.z = 15.053
  mirror.renderOrder = 3
  const img = mirror.getRenderTarget().texture
  img.generateMipmaps = true
  img.minFilter = T.LinearMipmapLinearFilter
  const m = mirror.material as T.ShaderMaterial
  m.transparent = true
  m.depthWrite = false
  m.uniforms.grain = { value: plaster }
  m.vertexShader = `
 uniform mat4 textureMatrix;
 varying vec4 projected;
 varying vec3 world;
 void main(){
   projected=textureMatrix*vec4(position,1.);
   world=(modelMatrix*vec4(position,1.)).xyz;
   gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
 }`
  m.fragmentShader = `
 varying vec4 projected;
 varying vec3 world;
 uniform sampler2D tDiffuse, grain;
 void main(){
   vec3 eye=normalize(cameraPosition-world);
   vec2 uv=projected.xy/projected.w;
   float fresnel=pow(1.-abs(eye.z),4.);
   vec2 dust=texture2D(grain,world.xy*vec2(.461,.098)).rg;
   vec3 room=textureLod(tDiffuse,uv+(dust-.46)*.0014,.32+1.22*dust.r).rgb;
   gl_FragColor=vec4(room*vec3(.93,.965,1.09),.111+.43*fresnel+.042*dust.r);
   #include <tonemapping_fragment>
   #include <colorspace_fragment>
 }`
  scene.add(mirror)
  // Prevent recursive captures and exclude the incomplete first-person rig
  // from reflected views of the room while retaining its directional shadow.
  function isolate(surface: Reflector, other: Reflector) {
    const render = surface.onBeforeRender.bind(surface)
    surface.onBeforeRender = (...args) => {
      const enabled = other.visible
      const visible = players.filter((o) => o.visible)
      other.visible = false
      for (const rig of visible) rig.visible = false
      try {
        render(...args)
      } finally {
        other.visible = enabled
        for (const rig of visible) rig.visible = true
      }
    }
  }
  isolate(mirror, floor)
  isolate(floor, mirror)
  return mirror
}
