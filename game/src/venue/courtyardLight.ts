import * as T from 'three'
import volumeUrl from './maps/courtyard.bin?url&no-inline'
import { afterlight, automatic, beam, day, night, streetSun } from './daylight'

// Camera-independent diffuse transport, integrated against the courtyard triangles.
// Six 24-slice blocks hold sky flux, the first angular moment and four solar
// responses. Each solar sample includes the visibility of two diffuse bounces.
async function loadTransport() {
  const file = await fetch(volumeUrl)
  if (!file.ok || !file.body) throw new Error('Missing courtyard lighting')
  const stream = file.body.pipeThrough(new DecompressionStream('gzip'))
  const bytes = new Uint8Array(await new Response(stream).arrayBuffer())
  if (bytes.length !== 120 * 144 * 72 * 4) throw new Error('Unexpected courtyard irradiance volume')
  const probes = new T.Data3DTexture(bytes, 120, 144, 72)
  probes.format = T.RGBAFormat
  probes.minFilter = probes.magFilter = T.LinearFilter
  probes.needsUpdate = true
  return probes
}
const grid = await loadTransport()
const transfer = `
  uniform highp sampler3D transport;
  uniform float day,night,afterlight,automatic,beam,bounce;
  uniform vec3 sun;
  uniform sampler2D courtAO, wallAO, grain;
  vec3 unpackLight(vec3 p,float layer) {
    vec3 encoded=texture(transport,vec3(p.x,(layer+p.y)/6.,p.z)).rgb;
    return encoded*encoded;
  }
  vec3 courtDiffuse(vec3 world,vec3 n) {
    vec3 pos=(world+n*.247+vec3(34.39,.12,-32.8))/vec3(48.,9.6,28.8);
    vec3 bound=min(pos,1.-pos);
    float inVolume=smoothstep(-.01,.065,min(bound.x,bound.z))*(1.-smoothstep(.94,1.14,pos.y));
    vec3 p=clamp(pos,vec3(.0042,.021,.007),vec3(.9958,.979,.993));
    vec3 sky=unpackLight(p,0.);
    vec3 direction=(texture(transport,vec3(p.x,(p.y+1.)/6.,p.z)).rgb-.5)/.319;
    float incident=clamp(1.+dot(direction,n),.23,1.85);
    vec3 fill=sky*incident;
    vec3 environment=mix(vec3(.66,.761,.934),vec3(.57,.698,.943),afterlight);
    environment*=1.-.893*night;
    environment*=1.+day*.312;
    vec3 ground=mix(vec3(.4+.24*n.y),fill,inVolume);
    vec3 solar;
    if(automatic>.5){
      vec3 low=unpackLight(p,sun.x<0.?5.:3.);
      solar=mix(low,unpackLight(p,4.),smoothstep(.15,.61,sun.y));
    }else solar=unpackLight(p,2.);
    vec3 energy=beam*mix(vec3(4.25,2.45,1.28),vec3(4.91,4.43,3.93),day);
    vec3 bounced=solar*(.4*inVolume)*(1.-.57*n.y)*energy;
    return 3.14159*(environment*ground+bounced);
  }
`
export const parallax = `
  uniform samplerCube streetProbe, doorProbe;
  uniform float captureReady;
  // Intersect the lot, facade and opposite blocks before looking up the
  // reflected ray. Parallel rays keep a stable horizon at their real angle.
  vec3 reflectedCourt(vec3 pos,vec3 ray,float roughness){
    vec3 d=normalize(ray);
    vec3 safeD=mix(min(d,-vec3(.0001)),max(d,vec3(.0001)),step(0.,d));
    float distanceToHit=160.;
    float t=(34.51-pos.z)/safeD.z;
    vec3 h=pos+d*t;
    if(t>.1 && abs(h.x+14.4)<24. && h.y<8.86)distanceToHit=min(t,distanceToHit);
    t=(4.39-pos.x)/safeD.x;
    h=pos+d*t;
    if(t>.12 && abs(h.z-48.1)<5.1 && h.y<13.1)distanceToHit=min(t,distanceToHit);
    t=(103.-pos.z)/safeD.z;
    if(t>.1 && pos.y+d.y*t<61.)distanceToHit=min(t,distanceToHit);
    t=(-.04-pos.y)/safeD.y;
    if(t>.1)distanceToHit=min(t,distanceToHit);
    float pavement=1.-smoothstep(.016,.67,pos.y+d.y*distanceToHit);
    h=pos+d*distanceToHit;
    vec3 correction=h-vec3(-14.39,1.93,46.23);
    float steep=smoothstep(.13,.67,abs(d.y));
    vec3 projected=normalize(mix(d,normalize(correction),1.-.74*steep));
    float lod=clamp(log2(1.+roughness*roughness*188.),.18,7.);
    vec3 panorama=textureLod(streetProbe,projected,lod).rgb;
    // The entry sees the two near parking rows. Map only part of their
    // parallax at shallow angles to prevent buildings smearing sideways.
    float fromDoors=1.-smoothstep(34.8,40.,pos.z);
    if(fromDoors>.001){
      vec3 v=normalize(d*13.5+(pos-vec3(-13.03,1.48,35.59))*.69);
      vec3 front=textureLod(doorProbe,v,lod).rgb;
      panorama=mix(panorama,front,fromDoors);
    }
    return mix(panorama,vec3(.056,.061,.065)+.36*panorama,pavement*.77);
  }
`
export const probes = {
  streetProbe: { value: null as T.CubeTexture | null },
  doorProbe: { value: null as T.CubeTexture | null },
  captureReady: { value: 0 },
}
const hardware = new Set(['Detail_laminated', 'Detail_nickel', 'coachwork'])
const pbr = T.ShaderChunk.envmap_physical_pars_fragment
const specular = pbr.replace(
  'return envMapColor.rgb * envMapIntensity;',
  `if(captureReady>.5){
      vec3 surface=cameraPosition-vViewPosition*mat3(viewMatrix);
      vec3 local=reflectedCourt(surface,reflectVec,roughness);
      float sharp=1.-smoothstep(.17,.61,roughness);
      return mix(envMapColor.rgb*envMapIntensity,local*(.89+1.17*sharp),.24+.76*sharp);
   }
   return envMapColor.rgb*envMapIntensity;`,
)
const exposed = `
    vec3 normalWorld=normalize(geometryNormal*mat3(viewMatrix));
    vec3 indirect=courtDiffuse(wp,normalWorld);
    float daylightGate=smoothstep(29.,34.2,wp.z);
    vec3 diffuseFlux=mix(vec3(.5,.57,.73),indirect,daylightGate);
    float threshold=exp(-.63*abs(wp.z-34.4)-.59*abs(abs(wp.x+14.39)-1.39));
    float portal=exp(-1.91*abs(wp.y-4.38)-1.12*abs(wp.z-35.1)-.063*pow(abs(wp.x+14.39),2.));
    vec3 emitter=(.23+.43*afterlight+1.4*night)*vec3(.79,.91,.98)*threshold;
    emitter+=vec3(.96,.63,.34)*(.34*afterlight+2.05*night)*portal;
    float cavity=1.;
    if (wp.y<.3 && wp.z>33.9){
      vec2 uv=vec2((wp.x+46.39)/64.,1.-(wp.z-34.)/32.);
      vec2 edge=min(uv,1.-uv);
      float mask=smoothstep(.0,.012,min(edge.x,edge.y));
      float under=texture2D(courtAO,uv).r;
      cavity=mix(1.,under,(1.-smoothstep(.039,.285,wp.y))*mask);
    }
    irradiance+=emitter+diffuseFlux*bounce;
    // Local sky irradiance takes the place of the interior studio dome.
    iblIrradiance*=.29;
    #include <lights_fragment_end>
    reflectedLight.indirectDiffuse*=cavity;
    reflectedLight.indirectSpecular*=sqrt(cavity);
    reflectedLight.directDiffuse*=mix(1.,cavity,.27);
`

type Uniforms = Record<string, T.IUniform>
export function exteriorMaterials(root: T.Object3D, renderer: T.WebGLRenderer, uniform: Uniforms) {
  const local = new Set<T.MeshStandardMaterial>()
  const unique = new Map<T.MeshStandardMaterial, T.MeshStandardMaterial>()
  // A trim colour can be shared with furniture. Keep the outdoor shader
  // independent, so a car never binds desk shadow maps or hall light volumes.
  root.traverse((o) => {
    if (!(o instanceof T.Mesh) || !(o.material instanceof T.MeshStandardMaterial)) return
    const orig = o.material
    let m = unique.get(orig)
    if (!m) {
      m = orig.clone()
      m.onBeforeCompile = orig.onBeforeCompile
      unique.set(orig, m)
      local.add(m)
    }
    o.material = m
    o.receiveShadow = true
    o.castShadow = !m.userData.distant && !m.transparent && !o.userData.noShadow
  })
  for (const m of local) {
    const kind = m.userData.finish
    const aggregate = kind === 'asphalt' || kind === 'drive' || kind === 'roadPaint'
    const reflective = hardware.has(kind) || m.metalness >= 0.48 || m.roughness < 0.29
    const previous = m.onBeforeCompile
    const base = m.customProgramCacheKey()
    m.customProgramCacheKey = () => base + ':courtyard:' + kind + ':' + Number(reflective)
    m.onBeforeCompile = (shader) => {
      previous.call(m, shader, renderer)
      Object.assign(shader.uniforms, uniform, probes, {
        transport: { value: grid },
        sun: { value: streetSun },
        beam,
        day,
        night,
        afterlight,
        automatic,
      })
      shader.fragmentShader =
        transfer +
        (reflective ? parallax : '') +
        shader.fragmentShader
          .replace(
            '#include <envmap_physical_pars_fragment>',
            reflective ? specular : '#include <envmap_physical_pars_fragment>',
          )
          .replace(
            '#include <map_fragment>',
            `
        #include <map_fragment>
        vec3 wp=cameraPosition-vViewPosition*mat3(viewMatrix);
        ${patina(kind)}
      `,
          )
          .replace('#include <lights_fragment_end>', exposed)
          .replace(
            '#include <normal_fragment_maps>',
            aggregate
              ? `
        #include <normal_fragment_maps>
        vec2 closeUV = mat2(.819,.574,-.574,.819)*wp.xz;
        vec2 aggregate=texture2D(normalMap,closeUV*1.61).rg*2.-1.;
        vec2 chips=texture2D(normalMap,wp.xz*.57+vec2(.17,.803)).rg*2.-1.;
        vec2 slope=mat2(.819,-.574,.574,.819)*aggregate*.466+chips*.36;
        normal=normalize(normal+mat3(viewMatrix)*vec3(slope.x,0.,-slope.y)*${kind === 'asphalt' ? '.7' : '.33'});
        float gravel=clamp(dot(slope,vec2(.77,-.58)),-.315,.315);
        diffuseColor.rgb*=1.+gravel*${kind === 'asphalt' ? '.74' : '.48'};
        roughnessFactor=clamp(roughnessFactor+gravel*.63, .48,.94);
        `
              : '#include <normal_fragment_maps>',
          )
          .replace(
            '#include <roughnessmap_fragment>',
            `
       #include <roughnessmap_fragment>
       ${
         kind === 'coachwork'
           ? `
        float peel=texture2D(grain,(wp.xz+wp.y*vec2(.71,.58))*12.4).r;
        float grit=texture2D(grain,(wp.xy+vec2(wp.z,0.))*.76).r;
        roughnessFactor=clamp(roughnessFactor*.76+.058*(peel-.45)+.14*grit*(1.-smoothstep(.12,.48,wp.y)),.148,.57);
        diffuseColor.rgb*=1.-(.03+grit*.072)*(1.-smoothstep(.18,.54,wp.y));`
           : ''
       }
      `,
          )
      if (kind === 'Detail_laminated' && m.transparent) {
        shader.fragmentShader = shader.fragmentShader.replace(
          '#include <opaque_fragment>',
          `
        float grazing=pow(1.-abs(dot(geometryNormal,geometryViewDir)),4.);
        diffuseColor.a=mix(diffuseColor.a,.93,grazing);
        #include <opaque_fragment>`,
        )
      }
    }
  }
  return local
}

function patina(kind: string) {
  switch (kind) {
    case 'asphalt':
      return `
      vec2 localUV=mat2(.9148,.4039,-.4039,.9148)*wp.xz;
      vec3 medium=texture2D(map,localUV*.538+vec2(.046,.81)).rgb;
      vec3 grit=texture2D(map,wp.xz*1.489-vec2(.44,.117)).rgb;
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.126,.12,.119),.155);
      diffuseColor.rgb*=clamp(.963+3.19*(medium.g-.102)+2.87*(grit.r-.103),.61,1.54);
    `
    case 'roadPaint':
      return `
      float flake=texture2D(grain,wp.xz*1.67).r;
      diffuseColor.rgb*=.71+.52*flake;
    `

    case 'cladding':
      return `
   vec2 uv=vec2((wp.x+20.87)/24.,1.-(7.12-wp.y)/24.);
   float mask=1.-smoothstep(.012,.06,abs(wp.z-35.096));
   float wash=texture2D(grain,wp.xy*vec2(.63,.053)).r;
   float edge=mod(wp.y,1.0527);
   diffuseColor.rgb*=mix(1.,texture2D(wallAO,uv).r,mask)*(.83+.46*wash)*(.92+.08*smoothstep(0.,.33,edge));`
    case 'stucco':
      return `
   vec2 uv=vec2((wp.x+40.11)/48.,.5-(11.862-wp.y)/48.);
   float mask=(1.-smoothstep(.016,.061,abs(wp.z-34.018)))*(1.-smoothstep(7.77,7.87,wp.x));
   vec2 st=vec2(wp.x+wp.z,wp.y);
   float residue=texture2D(grain,st*vec2(.43,.076)).r;
   diffuseColor.rgb*=mix(1.,texture2D(wallAO,uv).r,mask)*(.76+.61*residue)*(.73+.27*smoothstep(.04,.84+residue,wp.y));`
    case 'stairwell':
      return `
   vec2 uv=vec2(.5+(wp.z-42.1)/24.,1.-(11.78-wp.y)/24.);
   float mask=(1.-smoothstep(.014,.061,abs(wp.x-4.4)))*(1.-smoothstep(5.,5.06,abs(wp.z-48.1)));
   diffuseColor.rgb*=mix(1.,texture2D(wallAO,uv).r,mask);`
    case 'concrete_pavement_02':
      return 'diffuseColor.rgb=vec3(dot(diffuseColor.rgb,vec3(.333)))*1.32;'
    default:
      return ''
  }
}
