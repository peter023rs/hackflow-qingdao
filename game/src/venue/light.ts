import * as T from 'three'
import { Reflector } from 'three/addons/objects/Reflector.js'
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'
import { place, V } from '../geometry'
import { hall } from './layout'
import wallMap from './maps/wall-contact.png?url'
import courtyardMap from './maps/court-contact.png?url'
import { courtyardReflections } from './street'
import floorMap from './maps/floor-contact.png?url'
import { plaster, scan, diode } from './materials'
import { afterlight, beam, day, lowSun, night, streetSun, windowsOpen, sunDirection } from './daylight'
import { sunlight } from './sunlight'
import { deskContact, occlusionGLSL } from './contact'
import { bakeRoom } from './irradiance'

// The bake uses the same centimetre coordinates as the native level.
// Convert Three's +Z axis and the texture origin in the shader.
const [floorContact, yardContact, wallContact] = await Promise.all(
  [floorMap, courtyardMap, wallMap].map((map) => new T.TextureLoader().loadAsync(map)),
)
wallContact.colorSpace = T.SRGBColorSpace
yardContact.colorSpace = T.SRGBColorSpace
floorContact.colorSpace = T.SRGBColorSpace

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
  mat.uniforms.afterlight = afterlight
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
    uniform float afterlight;
    void main(){
      vec3 viewDir=normalize(cameraPosition-floorPoint);
      vec2 st=floorPoint.xz;
      float marks=texture2D(finish,st*.169).r;
      float low=texture2D(grain,st*.137).g;
      vec2 rough=texture2D(perfection,st*.228).rg-.5;
      vec2 uv=vUv.xy/vUv.w+rough*.083+vec2(low-.4,marks-.04)*.013;
      float lane=1.-smoothstep(.52,1.52,abs(st.x));
      float tracks=texture2D(grain,st*vec2(.79,.038)).r;
      float wear=clamp(.6*lane+.53*tracks+.55*marks,0.,1.);
      uv+=afterlight*rough*(.028+.095*wear);
      float fresnel=pow(1.-abs(viewDir.y),4.);
      float lobby=smoothstep(14.95,15.05,floorPoint.z);
      float gloss=clamp(.067+low*.85+marks*1.31,.15,.86);
      float lod=clamp(2.31-gloss*1.76-lobby*.62,.22,2.);
      lod+=afterlight*(.38+wear*.97-.23*lobby);
      vec3 rgb=vec3(0.);
      vec2 travel=vec2(0.,mix(.0024,.001,lobby))*(1.27-gloss);
      for(int i=-4;i<=4;i++){
        rgb+=textureLod(tDiffuse,uv+travel*float(i),lod).rgb;
      }
      rgb/=9.;
      float opacity=(.064+.207*fresnel+.102*lobby)*(.45+gloss);
      opacity+=afterlight*(.06+.17*fresnel+.08*lobby)*(1.-wear*.61);
      rgb=min(rgb,vec3(mix(7.,3.3,afterlight)));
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
  const skyFill = new T.HemisphereLight(0xafcdff, 0xcbb6b1, 0.14)
  scene.add(skyFill)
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
    sunlight: windowsOpen,
    day,
    night,
    lowBounce: { value: 1 },
    afterlight,
    sunBounce: solar?.uniforms.sunBounce ?? { value: null },
    dimensions: solar?.uniforms.dimensions ?? { value: new V(1, 1, 1) },
    wear: { value: wear },
    scuffs: { value: scuffs },
    sparkle: { value: sparkle },
    floorAO: { value: floorContact },
    courtAO: { value: yardContact },
    wallAO: { value: wallContact },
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
    o.castShadow = !o.userData.noShadow && !o.material.userData.distant && !o.material.transparent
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
        uniform sampler2D floorAO,courtAO,wallAO,grain,wear,scuffs,sparkle,sunBounce;
        uniform float sunlight,afterlight,day,night,lowBounce;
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
        float dusk=hallMask*afterlight;
        ${finishes[finish] ? 'diffuseColor.rgb=' + finishes[finish] + ';' : ''}
        ${
          finish === 'cladding'
            ? `
          // The atlas contains the projected entrance, the return wall and
          // the stair elevation. Limit each projection to its actual plane.
          vec2 frontUV=vec2((wp.x+20.87)/24.,1.-(7.12-wp.y)/24.);
          float head=1.-smoothstep(.012,.06,abs(wp.z-35.096));
          diffuseColor.rgb*=mix(1.,texture2D(wallAO,frontUV).r,head);
          float streaks=texture2D(grain,wp.xy*vec2(.63,.053)).g;
          float stain=texture2D(grain,wp.xy*.237).r;
          float seam=mod(wp.y,1.0527);
          diffuseColor.rgb*=(.77+.39*streaks+.21*stain)*(.91+.09*smoothstep(0.,.33,seam));
        `
            : finish === 'stucco'
              ? `
          vec2 wingUV=vec2((wp.x+40.11)/48.,.5-(11.862-wp.y)/48.);
          float gate=(1.-smoothstep(.016,.061,abs(wp.z-34.018)))*(1.-smoothstep(7.77,7.87,wp.x));
          diffuseColor.rgb*=mix(1.,texture2D(wallAO,wingUV).r,gate);
          vec2 f=vec2(wp.x+wp.z,wp.y);
          float residue=texture2D(grain,f*vec2(.43,.076)).g;
          float weathering=texture2D(scuffs,f*.192).r;
          diffuseColor.rgb*=.79+.41*residue+.45*weathering;
          diffuseColor.rgb*=.73+.27*smoothstep(.04,.84+residue,wp.y);`
              : finish === 'stairwell'
                ? `
          vec2 wallUV=vec2(.5+(wp.z-42.1)/24.,1.-(11.78-wp.y)/24.);
          float gate=(1.-smoothstep(.014,.061,abs(wp.x-4.4)))*(1.-smoothstep(5.,5.06,abs(wp.z-48.1)));
          diffuseColor.rgb*=mix(1.,texture2D(wallAO,wallUV).r,gate);
          `
                : finish === 'enamel'
                  ? `
          vec2 st=vec2(wp.x+wp.z,wp.y);
          float mottling=texture2D(grain,st*vec2(.127,.39)).g;
          float streak=texture2D(grain,st*vec2(1.71,.15)).g;
          float scuff=texture2D(scuffs,st*.51).r*(1.-smoothstep(.12,1.55,wp.y));
          diffuseColor.rgb*=.89+.23*mottling+.075*streak-.38*scuff;
          diffuseColor.rgb*=1.-dusk*.27;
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
        float ao=mix(texture2D(floorAO,vec2(.5)-wp.zx/32.).r,1.,heightMask);
        vec3 upward=indirect.rgb * vertical * mix(vec3(.672,.735,.87), vec3(.065,.118,.198),sunset);
        vec3 fill=mix(mix(vec3(.56,.6,.68),vec3(.14,.17,.21),sunlight*(1.-exterior)),upward,hallMask);
        irradiance+=bounce*fill*(1.-exterior*night*.87)*mix(vec3(1.),vec3(1.14,1.25,1.48),afterlight);
        vec4 sunlightProbe=sampleSun(probe);
        float incident=clamp(sunlightProbe.a/max(.001,sunlightProbe.g),-.95,.95);
        irradiance+=bounce*sunset*lowBounce*mix(vec3(4.75,2.36,.97),vec3(4.7,2.51,1.2),dusk)*sunlightProbe.rgb*(1.+N.y*incident);
        // Sky fill through the glazed bays, and opposing cool light from the LED wall.
        float windowFalloff=pow(clamp((wp.x+15.)/29.,0.,1.),2.);
        irradiance+=sunset*(1.-.89*night)*mix(vec3(.27,.44,.82),vec3(1.6,2.,2.7),day)*windowFalloff*(.38+.62*N.x+.28*N.y);
        float deskDist=abs(mod(wp.z+5.4+1.75,3.5)-1.75);
        float dx=mod(abs(wp.x)-1.26,.9)-.45;
        if(wp.z> -6.8 && wp.z<6.5 && abs(wp.x)>1.26 && abs(wp.x)<6.65){
          vec3 screenDir=vec3(-dx,.925-wp.y,.23-deskDist);
          screenDir.z*=sign(mod(wp.z+5.4+1.75,3.5)-1.75);
          float d=dot(screenDir,screenDir);
          float face=max(0.,dot(N,screenDir)*inversesqrt(d+.02));
          irradiance+=mix(vec3(.08,.132,.22),vec3(.157,.244,.355),dusk)*smoothstep(.16,.38,deskDist)*face/(.08+d);
        }
        // Side emitters, LED screen, and downlights along the registration wall.
        float side=14.-abs(wp.x);
        float strip=abs(mod(wp.z+11.5+2.32*(1.-wp.y/5.45)+1.25,2.5)-1.25);
        float wallLight=1./(1.+side*side+strip*strip*7.)*(1.-.65*sunset);
        float facing=max(0.,sign(wp.x)*N.x);
        float stage=max(0.,-N.z)/(1.+.12*pow(max(0.,wp.z+15.9),2.));
        irradiance+=hallMask*(vec3(.67,.85,1.08)*wallLight*(.86+facing)+vec3(.22,.56,1.72)*stage);
        // The stage edge, ceiling fixtures and laptops light different
        // surfaces. Keep the backdrop darker than the working area.
        float underTruss=1.-smoothstep(1.8,5.7,abs(wp.z+13.9));
        float stageSpot=abs(mod(wp.x+1.275,2.55)-1.275);
        float cone=exp(-stageSpot*stageSpot*(.64+.39*wp.y));
        irradiance+=dusk*underTruss*cone*vec3(.39,.73,1.68)*(.38+.62*max(N.y,0.));
        float panel=1.-smoothstep(.08,.98,abs(side));
        float nearFloor=1.-smoothstep(.0,.91,wp.y);
        irradiance+=dusk*panel*nearFloor*vec3(.98,.45,.16);
        float wallUp=smoothstep(3.9,5.55,wp.y);
        float stripe=abs(mod(wp.z+11.5+1.25,2.5)-1.25);
        float diffused=1./(1.+stripe*stripe*9.);
        irradiance+=hallMask*vec3(.14,.18,.25)*wallUp*(.38+diffused);
        float screenDist=max(0.,wp.z+15.9);
        float stageFalloff=exp(-.55*screenDist)*(1.-smoothstep(7.,11.,abs(wp.x)));
        irradiance+=stageFalloff*vec3(.15,.4,1.1)*(.25+.75*max(0.,N.y-N.z));
        float deskTopLight=smoothstep(15.,16.,wp.z)*(1.-smoothstep(23.,24.,wp.z));
        irradiance+=deskTopLight*mix(vec3(.64,.67,.74),vec3(.37,.38,.55),afterlight)*(.16+.82*max(N.y,0.));
        float v=abs(wp.z-20.25);
        float spot=abs(mod(wp.x+15.31+.62,1.24)-.62);
        if(v<3. && wp.y<3.6) irradiance+=mix(vec3(1.2,1.28,1.45),vec3(2.4,1.37,.76),afterlight)*smoothstep(1.9,2.72,v)*smoothstep(1.,3.6,wp.y)/(1.+spot*spot*24.);
        float vestibule=step(23.,wp.z)*(1.-smoothstep(33.6,34.,wp.z));
        float portal=abs(mod(wp.z-23.4+.85,1.7)-.85);
        irradiance+=vestibule*mix(vec3(.73,.78,.76),vec3(.41,.53,.86),afterlight)*(.42+1.04/(1.+portal*portal*19.));
        irradiance+=exterior*(1.-.88*night)*mix(vec3(1.45,1.69,2.05),vec3(.52,.634,.805),afterlight)*(.67+.29*N.y);
        if (wp.z>33.8 && wp.z<35.1 && wp.y<3.1){
          float reveal=1.-smoothstep(34.1,35.1,wp.z);
          irradiance*=1.-.38*reveal;
        }
        if(wp.z>33.){
          float underSign=exp(-1.35*abs(wp.y-4.41)-.46*abs(wp.z-35.1)-.072*pow(abs(wp.x+14.39),2.));
          float entry=exp(-.54*abs(wp.z-34.3)-.67*abs(abs(wp.x+14.39)-1.39));
          irradiance+=afterlight*(vec3(.72,.45,.27)*underSign+vec3(.63,.66,.55)*entry);
        }
        #include <lights_fragment_end>
        float cavity=mix(1.,ao,hallMask);
        float wallDist=min(14.-abs(wp.x),min(16.+wp.z,15.-wp.z));
        cavity*=1.-.37*(1.-smoothstep(0.,.47,wp.y))*(1.-smoothstep(0.,.55,wallDist))*hallMask;
        float recess=1.-.47*(1.-smoothstep(.0,.18,wp.y))*(1.-smoothstep(0.,.2,abs(1.37-abs(wp.x+13.))));
        cavity*=mix(1.,recess,step(23.,wp.z)*(1.-step(34.,wp.z)));
        float contactLight=tableShadow(wp,N);
        if(exterior>.5){
          float h=1.-smoothstep(.03,1.28,wp.y);
          vec2 courtUV=vec2((wp.x+46.39)/64.,1.-(wp.z-34.)/32.);
          vec2 limits=min(courtUV,1.-courtUV);
          float mask=smoothstep(0.,.009,min(limits.x,limits.y));
          float visibility=texture2D(courtAO,courtUV).r;
          cavity*=mix(1.,visibility,(1.-smoothstep(.04,.26,wp.y))*mask);
          cavity*=1.-.36*h*(1.-smoothstep(.04,.5,abs(wp.z-35.1)));
          cavity*=1.-.49*h*(1.-smoothstep(.1,.93,abs(wp.z-34.12)));
        }
        reflectedLight.indirectDiffuse*=cavity*contactLight;
        reflectedLight.indirectSpecular*=contactLight;
        reflectedLight.directDiffuse*=contactLight;
        reflectedLight.directDiffuse*=mix(1.,cavity,.56);
      `,
          )
    }
  }
  const tint = new T.Color()
  const { lerp, smoothstep } = T.MathUtils
  const capture = courtyardReflections(scene, renderer)
  const mirror = renderer.extensions.has('EXT_color_buffer_float') ? polish(scene) : undefined
  return {
    key,
    bounce: (enabled: boolean) => {
      uniform.bounce.value = Number(enabled)
    },
    update: (eye: T.Vector3, quality: string) => {
      // Only switch the shadow camera around the two blind corners.
      const hallView = eye.z < 17.5 || (eye.z < 23.22 && Math.abs(eye.x) < 7.1)
      const dusk = afterlight.value
      const dark = night.value
      const noon = day.value
      const outside = smoothstep(eye.z, 27, 34)
      // The one-time reflective shadow map is accurate near the low west sun.
      // Fade this contribution away as the direct beam leaves that angle.
      uniform.lowBounce.value = beam.value * smoothstep(sunDirection.dot(lowSun), 0.9, 0.998)
      skyFill.intensity = (0.14 + 0.03 * dusk + 0.21 * noon) * (1 - 0.76 * dark)
      scene.environmentIntensity = (0.092 + 0.012 * dusk + 0.055 * noon) * (1 - 0.63 * dark)
      if (scene.fog instanceof T.FogExp2) {
        scene.fog.color.setHex(0x91a5b5)
        if (eye.z > 23) scene.fog.color.setHex(0xb4bdc2).lerp(tint.setHex(0xe8bec2), dusk)
        scene.fog.color.lerp(tint.setHex(0x223354), dark)
        scene.fog.density = eye.z > 23 ? 0.0065 : 0.006
      }
      if (windowsOpen.value)
        diode.color.setRGB(0.83, 0.972, 1.21).lerp(tint.setRGB(0.82, 0.91, 1.06), dusk)
      else diode.color.setRGB(4.5, 4.4, 4.3)
      const sunset = !!windowsOpen.value && hallView
      const street = !hallView
      renderer.toneMappingExposure = 1.04 - 0.09 * outside
      if (mirror) mirror.visible = false
      if (sunset) solar?.bake()
      detail.update(eye, quality)
      if (mirror) mirror.visible = quality !== 'low' && eye.z < 34
      const span = sunset
        ? [22, 7 + 12 * smoothstep(Math.abs(sunDirection.y), 0.2, 0.63)]
        : street
          ? [28, 21]
          : [18, 18]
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
        key.color.setRGB(1, 0.497, 0.185).lerp(tint.setRGB(1, 0.55, 0.261), dusk)
        key.intensity = beam.value * lerp(14.6, 10.8, dusk)
      } else if (street) {
        key.target.position.set(-14.4, 0, 43)
        key.position.copy(key.target.position).addScaledVector(streetSun, 40)
        key.color.setRGB(1, 0.76, 0.52).lerp(tint.setRGB(1, 0.578, 0.267), dusk)
        key.intensity = beam.value * lerp(4.05, 3.04, dusk)
      } else {
        key.target.position.set(0, 0, 0)
        key.position.set(-4, 23, 6)
        key.color.setRGB(1, 0.94, 0.89)
        key.intensity = 1.15
      }
      key.color.lerp(tint.setRGB(1, 0.94, 0.84), noon)
      // Reuse the sun's shadow map for the moon while the sun is below the horizon.
      if (dark > 0) {
        key.position.copy(key.target.position).addScaledVector(sunDirection, -40)
        key.color.setRGB(0.36, 0.55, 1)
        key.intensity = dark * (0.16 - 0.32 * sunDirection.y)
      }
      direct.color.setHex(0xfff4e7).lerp(tint.setHex(0xaccdff), dusk)
      direct.intensity = lerp(0.18 + 0.24 * outside, 0.28, dusk) + 0.32 * noon - 0.17 * dark * outside
      if (eye.z > 23 && quality !== 'low') capture()
    },
  }
}
