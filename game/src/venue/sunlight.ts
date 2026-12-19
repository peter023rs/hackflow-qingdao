import * as T from 'three'
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js'
import { sunDirection } from './daylight'

// Reflective shadow map. Render the actual static room from the sun and
// turn the lit fragments into virtual diffuse emitters. The projected texel
// area already includes the incident cosine. Store RGB and the dominant
// vertical direction in trilinearly filtered slices for the moving camera.
export function sunlight(renderer: T.WebGLRenderer, scene: T.Scene) {
  const width = 40,
    height = 14
  const camera = new T.OrthographicCamera(-width / 2, width / 2, height / 2, -height / 2, 0.1, 80)
  const centre = new T.Vector3(0, 2.9, 0)
  camera.position.copy(centre).addScaledVector(sunDirection, 40)
  camera.lookAt(centre)
  camera.updateMatrixWorld()
  const inverse = new T.Matrix4().multiplyMatrices(camera.matrixWorld, camera.projectionMatrixInverse)
  const projection = new T.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)
  const map = new T.WebGLRenderTarget(1024, 384, {
    depthTexture: new T.DepthTexture(1024, 384),
    minFilter: T.NearestFilter,
    magFilter: T.NearestFilter,
  })
  const size = new T.Vector3(42, 10, 46)
  const grid = new T.WebGLRenderTarget(size.x * size.y, size.z, {
    type: T.HalfFloatType,
    depthBuffer: false,
  })
  const quad = new FullScreenQuad(
    new T.ShaderMaterial({
      uniforms: {
        inv: { value: inverse },
        lightSpace: { value: projection },
        surface: { value: map.texture },
        zMap: { value: map.depthTexture },
        dimensions: { value: size },
      },
      vertexShader: `void main(){ gl_Position=vec4(position.xy,0.,1.); }`,
      fragmentShader: `
      uniform sampler2D surface,zMap;
      uniform mat4 inv,lightSpace;
      uniform vec3 dimensions;
      void main(){
        vec3 coord=vec3(mod(gl_FragCoord.x,dimensions.x),floor(gl_FragCoord.x/dimensions.x)+.5,gl_FragCoord.y);
        vec3 p=vec3(-14.,0.,-16.)+coord/dimensions*vec3(28.,5.45,31.);
        vec2 proj=(lightSpace*vec4(p,1.)).xy*.5+.5;
        vec3 sum=vec3(0.);
        float up=0.;
        // Gather a fixed spiral of nearby samples. The same kernel at each
        // probe avoids discontinuities as the camera crosses a cell.
        vec2 axis=vec2(1.,0.);
        for(int i=0;i<640;i++){
          float t=(float(i)+.5)/640.;
          vec2 uv=proj+axis*t*vec2(9./40.,9./14.);
          axis=mat2(-.737369,.67549,-.67549,-.737369)*axis;
          float z=texture2D(zMap,uv).x;
          vec3 q=(inv*vec4(vec3(uv,z)*2.-1.,1.)).xyz;
          if(abs(q.x)>14.01||q.z< -16.01||q.z>15.01||q.y<-.01||q.y>6.)continue;
          vec4 sampleLight=texture2D(surface,uv);
          vec2 oct=sampleLight.ba*2.-1.;
          vec3 normal=vec3(oct,1.-abs(oct.x)-abs(oct.y));
          if(normal.z<0.) normal.xy=(1.-abs(normal.yx))*sign(normal.xy);
          normal=normalize(normal);
          vec3 ray=q-p;
          float r2=dot(ray,ray)+.35;
          vec3 v=ray*inversesqrt(r2);
          float power=max(0.,-dot(normal,v))*t/r2;
          vec3 energy=power*vec3(sampleLight.r,sampleLight.g,(sampleLight.r+sampleLight.g)*.5);
          sum+=energy;
          up+=v.y*energy.g;
        }
        gl_FragColor=vec4(sum*(2.*81./640.),up*(2.*81./640.));
      }`,
    }),
  )
  const proxy = new Map<T.Material, T.ShaderMaterial>()
  function diffuse(m: T.MeshStandardMaterial) {
    if (!proxy.has(m)) {
      const color =
        m.userData.finish === 'terrazzo_tiles' ? new T.Color(0.26, 0.25, 0.24) : m.color.clone()
      proxy.set(
        m,
        new T.ShaderMaterial({
          uniforms: { albedo: { value: color.multiplyScalar(1 - m.metalness * 0.7) } },
          vertexShader: `
          varying vec3 normalWorld;
          void main(){
            vec4 p=vec4(position,1.);
            vec3 n=normal;
            #ifdef USE_INSTANCING
              p=instanceMatrix*p;
              mat3 x=mat3(instanceMatrix);
              n=x*(n/vec3(dot(x[0],x[0]),dot(x[1],x[1]),dot(x[2],x[2])));
            #endif
            normalWorld=(vec4(normalMatrix*n,0.)*viewMatrix).xyz;
            gl_Position=projectionMatrix*modelViewMatrix*p;
          }`,
          fragmentShader: `
          uniform vec3 albedo;
          varying vec3 normalWorld;
          void main(){
            vec3 n=normalize(normalWorld);
            n/=abs(n.x)+abs(n.y)+abs(n.z);
            if(n.z<0.)n.xy=(1.-abs(n.yx))*sign(n.xy+vec2(.00001));
            gl_FragColor=vec4(albedo.rg,n.xy*.5+.5);
          }`,
        }),
      )
    }
    return proxy.get(m)!
  }
  const uniforms = { sunBounce: { value: grid.texture }, dimensions: { value: size } }
  let ready = false
  function bake() {
    if (ready) return
    ready = true
    const restore = new Map<T.Mesh, T.Material>()
    const hidden: T.Object3D[] = []
    const previous = renderer.getRenderTarget()
    const shadow = renderer.shadowMap.autoUpdate
    renderer.shadowMap.autoUpdate = false
    scene.traverseVisible((o) => {
      if (!(o instanceof T.Mesh)) return
      if (
        !(o.material instanceof T.MeshStandardMaterial) ||
        o.material.transparent ||
        o.userData.movable
      ) {
        hidden.push(o)
        o.visible = false
      } else {
        restore.set(o, o.material)
        o.material = diffuse(o.material)
      }
    })
    try {
      renderer.setRenderTarget(map)
      renderer.render(scene, camera)
      renderer.setRenderTarget(grid)
      quad.render(renderer)
    } finally {
      renderer.setRenderTarget(previous)
      renderer.shadowMap.autoUpdate = shadow
      for (const o of hidden) o.visible = true
      for (const [mesh, material] of restore) mesh.material = material
      for (const m of proxy.values()) m.dispose()
      proxy.clear()
      map.dispose()
      quad.material.dispose()
      quad.dispose()
    }
  }
  return { uniforms, bake }
}
