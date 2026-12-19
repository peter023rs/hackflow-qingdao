import * as T from 'three'
import { Reflector } from 'three/addons/objects/Reflector.js'
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'
import { place, V } from '../geometry'
import { hall, tables, columns, vip } from './layout'
import { plaster, scan, diode } from './materials'
import { goldenHour, sunDirection } from './daylight'
import { sunlight } from './sunlight'
import { deskContact, occlusionGLSL } from './contact'
import { bakeRoom } from './irradiance'

// Soft, room-scale ground occlusion in addition to the fine live shadow map.
function occlusion() {
  const canvas = document.createElement('canvas')
  canvas.width = 1024
  canvas.height = 1024
  const c = canvas.getContext('2d')!
  c.fillStyle = '#fff'
  c.fillRect(0, 0, 1024, 1024)
  function contact(x: number, z: number, w: number, d: number, blur: number, opacity: number) {
    c.filter = 'blur(' + blur + 'px)'
    c.fillStyle = 'rgba(0,0,0,' + opacity + ')'
    c.fillRect((x - w / 2 + 16) * 32, (z - d / 2 + 16) * 32, w * 32, d * 32)
  }
  for (const t of tables) {
    contact(t.x, t.z, t.width, 2.3, 14, 0.47)
    for (let j = 0; j < 2 * t.count; j++)
      for (const s of [-1, 1])
        contact(t.x - t.width / 2 + 0.45 + j * 0.9, t.z + s * 0.85, 0.49, 0.49, 6, 0.64)
  }
  for (const p of columns) contact(p.x, p.z, 1.17, 1.38, 9, 0.85)
  for (const p of vip) contact(p.x, p.z, 8, 1.27, 8, 0.8)
  for (const s of [-1, 1]) contact(s * 14, 0, 0.56, 32, 12, 0.8)
  const map = new T.CanvasTexture(canvas)
  map.flipY = false
  return map
}

// One planar capture for both coplanar floors. Perturb the projection with the
// surface scan and spread the highlight more along the viewing direction.
function polish(scene: T.Scene) {
  const mirror = new Reflector(new T.PlaneGeometry(34, 50), {
    textureWidth: 1024,
    textureHeight: 640,
    clipBias: 0.001,
    multisample: 0,
  })
  mirror.rotation.x = -Math.PI / 2
  place(scene, mirror, -2, 0.002, 9)
  const capture = mirror.getRenderTarget()
  capture.texture.generateMipmaps = true
  capture.texture.minFilter = T.LinearMipmapLinearFilter
  const mat = mirror.material as T.ShaderMaterial
  mat.transparent = true
  mat.depthWrite = false
  mat.uniforms.grain = { value: plaster }
  mat.uniforms.finish = { value: scan('hangar_concrete_floor') }
  mat.uniforms.perfection = { value: scan('concrete_floor_worn_001_nor', 1, 1, true) }
  mat.uniforms.sunlight = goldenHour
  mat.vertexShader =
    'varying vec3 floorPoint;\n' +
    mat.vertexShader.replace(
      'void main() {',
      'void main() { floorPoint = (modelMatrix*vec4(position,1.)).xyz;',
    )
  mat.fragmentShader = `
    varying vec3 floorPoint;
    varying vec4 vUv;
    uniform sampler2D tDiffuse,grain,finish,perfection;
    uniform float sunlight;
    void main(){
      vec3 viewDir=normalize(cameraPosition-floorPoint);
      vec2 st=floorPoint.xz;
      float marks=texture2D(finish,st*.169).r;
      float low=texture2D(grain,st*.137).g;
      vec2 rough=texture2D(perfection,st*.228).rg-.5;
      vec2 uv=vUv.xy/vUv.w+rough*.083+vec2(low-.4,marks-.04)*.013;
      float fresnel=pow(1.-abs(viewDir.y),4.);
      float lobby=smoothstep(14.95,15.05,floorPoint.z);
      float gloss=clamp(.067+low*.85+marks*1.31,.15,.86);
      float lod=clamp(2.31-gloss*1.76-lobby*.62,.22,2.);
      vec3 rgb=vec3(0.);
      vec2 travel=vec2(0.,mix(.0024,.001,lobby))*(1.27-gloss);
      for(int i=-4;i<=4;i++){
        rgb+=textureLod(tDiffuse,uv+travel*float(i),lod).rgb;
      }
      rgb/=9.;
      float opacity=(.064+.207*fresnel+.102*lobby)*(.45+gloss);
      rgb=min(rgb,vec3(7.));
      gl_FragColor=vec4(rgb,opacity);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`
  return mirror
}

const finishes: Record<string, string> = {
  terrazzo_tiles:
    'vec3(.12,.127,.136)+vec3(dot(diffuseColor.rgb,vec3(.333))-.16)*.19+vec3(texture2D(wear,wp.xz*.169).r*.51+texture2D(scuffs,wp.xz*.29).r*.48)',
  granite_tile_04: 'vec3(.067)+vec3(dot(diffuseColor.rgb,vec3(.333)))*2.25',
  concrete_pavement_02: 'vec3(dot(diffuseColor.rgb,vec3(.333)))*1.32',
}
export function lighting(scene: T.Scene, renderer: T.WebGLRenderer) {
  renderer.toneMapping = T.ACESFilmicToneMapping
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = T.PCFShadowMap
  const env = new RoomEnvironment(),
    pmrem = new T.PMREMGenerator(renderer)
  scene.environment = pmrem.fromScene(env, 0.075).texture
  scene.environmentIntensity = 0.092
  pmrem.dispose()
  env.dispose()
  scene.background = new T.Color(0xdbe1ec)
  scene.fog = new T.FogExp2(0x91a5b5, 0.006)
  scene.add(new T.HemisphereLight(0xafcdff, 0xcbb6b1, 0.14))
  const key = place(scene, new T.DirectionalLight(0xfff9f4, 1.51), -3, 22, 4)
  key.shadow.mapSize.set(4096, 2048)
  const direct = new T.DirectionalLight(0xfff4e7, 0.57)
  direct.position.set(-2, 8, 5)
  scene.add(direct)
  const hdr = renderer.extensions.has('EXT_color_buffer_float')
  const solar = hdr ? sunlight(renderer, scene) : null
  const wear = scan('hangar_concrete_floor')
  const scuffs = scan('concrete_floor_worn_001')
  const sparkle = scan('hangar_concrete_floor_nor', 1, 1, true)
  Object.assign(key.shadow.camera, { left: -17, right: 17, top: 17, bottom: -17, near: 0.1, far: 48 })
  key.shadow.camera.updateProjectionMatrix()
  key.shadow.normalBias = 0.006
  key.shadow.bias = -0.000049
  key.shadow.radius = 1.72
  key.castShadow = true
  scene.add(key.target)
  const detail = deskContact(scene, renderer)
  const uniform = {
    ...detail.uniforms,
    bounce: { value: 1 },
    volume: { value: bakeRoom() },
    sunlight: goldenHour,
    sunBounce: solar?.uniforms.sunBounce ?? { value: null },
    dimensions: solar?.uniforms.dimensions ?? { value: new V(1, 1, 1) },
    wear: { value: wear },
    scuffs: { value: scuffs },
    sparkle: { value: sparkle },
    floorAO: { value: occlusion() },
    grain: { value: plaster },
    roomMin: { value: new V(-hall.halfWidth, 0, hall.back) },
    roomSize: { value: new V(hall.halfWidth * 2, hall.height, hall.entry - hall.back) },
  }
  // Limit the direct beam to the room with the aperture. The check-in zone
  // around the bend is illuminated by its own downlights in both modes.
  const directLights = T.ShaderChunk.lights_fragment_begin.replace(
    'getDirectionalLightInfo( directionalLight, directLight );',
    `getDirectionalLightInfo( directionalLight, directLight );
     #if UNROLLED_LOOP_INDEX == 0
       directLight.color *= max(hallMask,exterior);
     #endif`,
  )
  const materials = new Set<T.MeshStandardMaterial>()
  scene.traverse((o) => {
    if (!(o instanceof T.Mesh) || !(o.material instanceof T.MeshStandardMaterial)) return
    o.receiveShadow = true
    o.castShadow = !o.userData.noShadow && !o.material.transparent
    materials.add(o.material)
  })
  for (const m of materials) {
    const finish = m.userData.finish
    const previous = m.onBeforeCompile
    const shaderKey = m.customProgramCacheKey()
    m.customProgramCacheKey = () => shaderKey + (finish || 'indoor')
    m.onBeforeCompile = (shader) => {
      previous.call(m, shader, renderer)
      Object.assign(shader.uniforms, uniform)
      shader.fragmentShader =
        `
        ${occlusionGLSL}
        uniform highp sampler3D volume;
        uniform sampler2D floorAO,grain,wear,scuffs,sparkle,sunBounce;
        uniform float sunlight;
        uniform vec3 dimensions;
        vec4 sampleSun(vec3 p){
          vec3 grid=clamp(p*dimensions,vec3(.5),dimensions-.5);
          float y=grid.y-.5;
          vec2 uv=vec2((grid.x/dimensions.x+floor(y))/dimensions.y,grid.z/dimensions.z);
          return mix(texture2D(sunBounce,uv),texture2D(sunBounce,uv+vec2(1./dimensions.y,0.)),fract(y));
        }
        uniform vec3 roomMin,roomSize;
        uniform float bounce;
      ` +
        shader.fragmentShader
          .replace(
            '#include <map_fragment>',
            `
        #include <map_fragment>
        vec3 wp=cameraPosition-vViewPosition*mat3(viewMatrix);
        vec3 probe=(wp-roomMin)/roomSize;
        float hallMask=1.-smoothstep(14.9,15.6,wp.z);
        float exterior=smoothstep(30.,35.,wp.z);
        float sunset=hallMask*sunlight;
        ${finishes[finish] ? 'diffuseColor.rgb=' + finishes[finish] + ';' : ''}
        ${
          finish === 'cladding'
            ? `
          float streaks=texture2D(grain,wp.xy*vec2(.63,.053)).g;
          float stain=texture2D(grain,wp.xy*.237).r;
          float seam=mod(wp.y,1.18);
          diffuseColor.rgb*=(.77+.39*streaks+.21*stain)*(.91+.09*smoothstep(0.,.33,seam));
        `
            : finish === 'enamel'
              ? `
          vec2 st=vec2(wp.x+wp.z,wp.y);
          diffuseColor.rgb*=.935+.128*texture2D(grain,st*.35).g;
        `
              : finish
                ? 'diffuseColor.rgb*=.945+.135*texture2D(grain,wp.xz*.183).r;'
                : ''
        }
      `,
          )
          .replace(
            '#include <roughnessmap_fragment>',
            finish === 'terrazzo_tiles'
              ? `
            #include <roughnessmap_fragment>
            roughnessFactor=clamp(.31+texture2D(wear,wp.xz*.169).g*.62+.24*texture2D(scuffs,wp.xz*.29).r,.26,.63);
          `
              : '#include <roughnessmap_fragment>',
          )
          .replace(
            '#include <normal_fragment_maps>',
            finish === 'terrazzo_tiles'
              ? `
            #include <normal_fragment_maps>
            vec3 waviness=texture2D(sparkle,wp.xz*.169).rgb-.5;
            normal=normalize(normal+mat3(viewMatrix)*vec3(waviness.x,0.,-waviness.y)*.163);
          `
              : '#include <normal_fragment_maps>',
          )
          .replace('#include <lights_fragment_begin>', directLights)
          .replace(
            '#include <lights_fragment_end>',
            `
        vec3 N=geometryNormal*mat3(viewMatrix);
        vec4 indirect=texture(volume,probe);
        float vertical=1.+.94*(indirect.a*2.-1.)*N.y;
        float heightMask=smoothstep(.04,.7,wp.y);
        float ao=mix(texture2D(floorAO,(wp.xz+16.)/32.).r,1.,heightMask);
        vec3 upward=indirect.rgb * vertical * mix(vec3(.672,.735,.87), vec3(.065,.118,.198),sunset);
        vec3 fill=mix(mix(vec3(.56,.6,.68),vec3(.14,.17,.21),sunlight*(1.-exterior)),upward,hallMask);
        irradiance+=bounce*fill;
        vec4 sunlightProbe=sampleSun(probe);
        float incident=clamp(sunlightProbe.a/max(.001,sunlightProbe.g),-.95,.95);
        irradiance+=bounce*sunset*vec3(4.75,2.36,.97)*sunlightProbe.rgb*(1.+N.y*incident);
        // Sky fill through the glazed bays, and opposing cool light from the LED wall.
        float windowFalloff=pow(clamp((wp.x+15.)/29.,0.,1.),2.);
        irradiance+=sunset*vec3(.27,.44,.82)*windowFalloff*(.38+.62*N.x+.28*N.y);
        float deskDist=abs(mod(wp.z+5.4+1.75,3.5)-1.75);
        float dx=mod(abs(wp.x)-1.26,.9)-.45;
        if(wp.z> -6.8 && wp.z<6.5 && abs(wp.x)>1.26 && abs(wp.x)<6.65){
          vec3 screenDir=vec3(-dx,.925-wp.y,.23-deskDist);
          screenDir.z*=sign(mod(wp.z+5.4+1.75,3.5)-1.75);
          float d=dot(screenDir,screenDir);
          float face=max(0.,dot(N,screenDir)*inversesqrt(d+.02));
          irradiance+=vec3(.08,.132,.22)*smoothstep(.16,.38,deskDist)*face/(.08+d);
        }
        // Side emitters, LED screen, and downlights along the registration wall.
        float side=14.-abs(wp.x);
        float strip=abs(mod(wp.z+11.5+2.32*(1.-wp.y/5.45)+1.25,2.5)-1.25);
        float wallLight=1./(1.+side*side+strip*strip*7.)*(1.-.65*sunset);
        float facing=max(0.,sign(wp.x)*N.x);
        float stage=max(0.,-N.z)/(1.+.12*pow(max(0.,wp.z+15.9),2.));
        irradiance+=hallMask*(vec3(.67,.85,1.08)*wallLight*(.86+facing)+vec3(.22,.56,1.72)*stage);
        float wallUp=smoothstep(3.9,5.55,wp.y);
        float stripe=abs(mod(wp.z+11.5+1.25,2.5)-1.25);
        float diffused=1./(1.+stripe*stripe*9.);
        irradiance+=hallMask*vec3(.14,.18,.25)*wallUp*(.38+diffused);
        float screenDist=max(0.,wp.z+15.9);
        float stageFalloff=exp(-.55*screenDist)*(1.-smoothstep(7.,11.,abs(wp.x)));
        irradiance+=stageFalloff*vec3(.15,.4,1.1)*(.25+.75*max(0.,N.y-N.z));
        float deskTopLight=smoothstep(15.,16.,wp.z)*(1.-smoothstep(23.,24.,wp.z));
        irradiance+=deskTopLight*vec3(.64,.67,.74)*(.16+.82*max(N.y,0.));
        float v=abs(wp.z-20.25);
        float spot=abs(mod(wp.x+15.31+.62,1.24)-.62);
        if(v<3. && wp.y<3.6) irradiance+=vec3(1.2,1.28,1.45)*smoothstep(1.9,2.72,v)*smoothstep(1.,3.6,wp.y)/(1.+spot*spot*24.);
        float vestibule=step(23.,wp.z)*(1.-smoothstep(33.6,34.,wp.z));
        float portal=abs(mod(wp.z-23.4+.85,1.7)-.85);
        irradiance+=vestibule*vec3(.73,.78,.76)*(.55+.77/(1.+portal*portal*19.));
        irradiance+=exterior*vec3(1.45,1.69,2.05)*(.67+.29*N.y);
        if (wp.z>33.8 && wp.z<35.1 && wp.y<3.1){
          float reveal=1.-smoothstep(34.1,35.1,wp.z);
          irradiance*=1.-.38*reveal;
        }
        #include <lights_fragment_end>
        float cavity=mix(1.,ao,hallMask);
        float wallDist=min(14.-abs(wp.x),min(16.+wp.z,15.-wp.z));
        cavity*=1.-.37*(1.-smoothstep(0.,.47,wp.y))*(1.-smoothstep(0.,.55,wallDist))*hallMask;
        float recess=1.-.47*(1.-smoothstep(.0,.18,wp.y))*(1.-smoothstep(0.,.2,abs(1.37-abs(wp.x+13.))));
        cavity*=mix(1.,recess,step(23.,wp.z)*(1.-step(34.,wp.z)));
        float contactLight=tableShadow(wp,N);
        reflectedLight.indirectDiffuse*=cavity*contactLight;
        reflectedLight.indirectSpecular*=contactLight;
        reflectedLight.directDiffuse*=contactLight;
        reflectedLight.directDiffuse*=mix(1.,cavity,.56);
      `,
          )
    }
  }
  const mirror = renderer.extensions.has('EXT_color_buffer_float') ? polish(scene) : undefined
  return {
    key,
    bounce: (enabled: boolean) => {
      uniform.bounce.value = Number(enabled)
    },
    update: (eye: T.Vector3, quality: string) => {
      // Only switch the shadow camera around the two blind corners.
      const hallView = eye.z < 17.5 || (eye.z < 23.22 && Math.abs(eye.x) < 7.1)
      if (goldenHour.value) diode.color.setRGB(0.83, 0.972, 1.21)
      else diode.color.setRGB(4.5, 4.4, 4.3)
      const sunset = !!goldenHour.value && hallView
      const street = !hallView
      renderer.toneMappingExposure = 1.04 - 0.09 * T.MathUtils.smoothstep(eye.z, 27, 34)
      if (mirror) mirror.visible = false
      if (sunset) solar?.bake()
      detail.update(eye, quality)
      if (mirror) mirror.visible = quality !== 'low' && eye.z < 34
      const span = sunset ? [20, 7] : [18, 18]
      const c = key.shadow.camera
      if (c.top !== span[1] || c.right !== span[0]) {
        Object.assign(c, {
          left: -span[0],
          right: span[0],
          bottom: -span[1],
          top: span[1],
          near: 0.1,
          far: 80,
        })
        c.updateProjectionMatrix()
      }
      if (sunset) {
        key.target.position.set(0, 2.9, 0)
        key.position.copy(key.target.position).addScaledVector(sunDirection, 40)
        key.color.setRGB(1, 0.497, 0.185)
        key.intensity = 14.6
      } else {
        key.target.position.set(hallView ? 0 : -9, 0, hallView ? 0 : 34)
        if (street) key.position.set(-25, 14, 58)
        else key.position.copy(key.target.position).add(new V(-4, 23, 6))
        key.color.setRGB(1, street ? 0.76 : 0.94, street ? 0.52 : 0.89)
        key.intensity = street ? 4.05 : 1.15
      }
      direct.intensity = 0.18 + 0.24 * T.MathUtils.smoothstep(eye.z, 27, 34)
    },
  }
}
