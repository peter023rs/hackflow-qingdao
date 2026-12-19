import { hdrDisplay } from './hdrDisplay'
import * as T from 'three'
import { sunDirection, windowsOpen, afterlight, beam } from './daylight'
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js'

const vertexShader = `
  varying vec2 vUv;
  void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }
`

// Recover camera-space positions from the same depth buffer as the beauty pass.
// Take the shorter derivative on either side of a silhouette to avoid dark halos.
const projection = `
  varying vec2 vUv;
  uniform sampler2D image, depths;
  uniform mat4 inverseProjection;
  uniform vec2 pixel;
  vec3 point(vec2 uv){
    // A half-size AO tap can lie exactly on a full-size pixel boundary.
    // The bias keeps adjacent depth gradients on consistent texel centres.
    uv=(floor(uv/pixel+.0625)+.5)*pixel;
    vec4 p=inverseProjection*vec4(uv*2.-1.,texture2D(depths,uv).r*2.-1.,1.);
    return p.xyz/p.w;
  }
`
const ambient =
  projection +
  `
  vec3 tangentAt(vec3 p,vec2 d){
    vec3 a=p-point(vUv-d), b=point(vUv+d)-p;
    return abs(a.z)<abs(b.z)?a:b;
  }
  void main(){
    vec3 p=point(vUv);
    vec3 slope=cross(tangentAt(p,vec2(pixel.x,0.)),tangentAt(p,vec2(0.,pixel.y)));
    vec3 n=slope*inversesqrt(max(1e-23,dot(slope,slope)));
    float noise=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.00584))));
    float phase=6.283*noise;
    vec2 dir=vec2(cos(phase),sin(phase));
    float radius=clamp(.067*(-p.z),.063,.53);
    vec2 span=radius*.5/(-p.z*vec2(inverseProjection[0][0],inverseProjection[1][1]));
    float sum=0.;
    for(int i=0;i<14;i++){
      float t=(float(i)+.66)/14.;
      vec3 delta=point(vUv+dir*span*(.063+.91*t*t))-p;
      float r=length(delta);
      sum+=max(dot(delta,n)/max(r,.0001)-.095,0.)*(1.-smoothstep(.0,radius,r));
      dir=mat2(-.73737,.67549,-.67549,-.73737)*dir;
    }
    gl_FragColor=vec4(max(.22,1.-sum*.161),0.,0.,1.);
  }
`
// Single scattering integrated along each visible ray. The shadow texture
// contains the same moving people and fins that occlude the receiving surfaces.
const scattering =
  projection +
  `
  uniform highp sampler2DShadow sunDepth;
  uniform mat4 toSun, cameraWorld;
  uniform vec3 sun;
  uniform float amount;
  void main(){
    vec3 end=point(vUv);
    float distanceToSurface=length(end);
    vec3 dir=mat3(cameraWorld)*normalize(end);
    vec3 start=cameraWorld[3].xyz;
    float segment=min(38.,distanceToSurface);
    float noise=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.00584))));
    vec3 incr=dir*(segment/56.);
    vec3 p=start+incr*noise;
    vec3 shadow=(toSun*vec4(p,1.)).xyz;
    vec3 stepSun=mat3(toSun)*incr;
    float scatter=0.;
    if(amount>.001){
      for(int i=0;i<56;i++){
        if(abs(p.x)<14. && p.z<15. && p.z> -16. && p.y<5.5){
          float lit=texture(sunDepth,shadow);
          scatter+=lit*(.62+.38*smoothstep(-5.,14.,p.x));
        }
        p+=incr;
        shadow+=stepSun;
      }
    }
    float mu=clamp(dot(dir,sun),0.,1.);
    float phase=.19+.89*pow(mu,3.)+.54*pow(mu,20.);
    float strength=amount*segment*scatter/56.;
    gl_FragColor=vec4(strength*phase,min(80.,distanceToSurface),0.,1.);
  }
`
const develop =
  projection +
  `
  uniform sampler2D occlusion, diffusion, distantGlow, shafts;
  uniform float afterlight;
  uniform float amount;
  vec3 compress(vec3 c){
    // Smooth shoulder on bright fabric and LEDs, preserve shadow chroma.
    vec3 x=max(c-.002,vec3(0.));
    return (x*(2.51*x+.03))/(x*(2.43*x+.59)+.14);
  }
  uniform float focus,extended,aoStep;
  // Contrast-adaptive sharpening is bounded by the local neighbourhood. It
  // restores fine panel seams and specular edges without ringing bright LEDs.
  vec3 detail(vec2 uv,vec3 c){
    vec3 dx=texture2D(image,uv-vec2(pixel.x,0.)).rgb;
    vec3 ex=texture2D(image,uv+vec2(pixel.x,0.)).rgb;
    vec3 dy=texture2D(image,uv-vec2(0.,pixel.y)).rgb;
    vec3 ey=texture2D(image,uv+vec2(0.,pixel.y)).rgb;
    vec3 lo=min(min(dx,ex),min(dy,ey));
    vec3 hi=max(max(dx,ex),max(dy,ey));
    float ratio=dot(hi-lo,vec3(.21,.72,.07))/(.065+dot(hi+c,vec3(.21,.72,.07)));
    vec3 residual=c-(dx+ex+dy+ey)*.25;
    float gain=mix(.39,.086,smoothstep(.14,.81,ratio));
    return clamp(c+residual*gain,min(c,lo)*.97,max(c,hi)*1.035);
  }
  void main(){
    vec3 p=point(vUv);
    float occ=0., total=0.;
    for(int x=-1;x<=1;x++)for(int y=-1;y<=1;y++){
      vec2 st=vUv+vec2(float(x),float(y))*pixel*aoStep;
      float w=1./(1.+abs(point(st).z-p.z)*55./max(.5,-p.z));
      occ+=texture2D(occlusion,st).r*w;
      total+=w;
    }
    vec3 rgb=texture2D(image,vUv).rgb;
    float fog=0., coverage=0.;
    if(amount>0.){
      for(int x=-1;x<=1;x++)for(int y=-1;y<=1;y++){
        vec2 tap=texture2D(shafts,vUv+pixel*vec2(float(x),float(y))*1.84).rg;
        float w=1./(1.+abs(tap.g-length(p))*4.);
        coverage+=w;
        fog+=w*tap.r;
      }
    }
    fog/=max(.001,coverage);
    // Linear defocus in inverse depth. Keep high-contrast background
    // samples from leaking into the sharp silhouette of a nearer object.
    float blur=focus>0.?clamp((abs(1.+focus/p.z)-.09)*1.22,0.,1.):0.;
    if(blur>.02){
      vec2 dir=vec2(1.,0.);
      float weight=1.;
      for(int j=0;j<24;j++){
        vec2 st=vUv+dir*pixel*blur*sqrt(float(j)+.5)*.00076/pixel.y;
        vec3 sampleColor=texture2D(image,st).rgb;
        float dz=point(st).z-p.z;
        float w=1.-smoothstep(.06,.24,dz/max(.25,-p.z));
        float shine=dot(sampleColor,vec3(.21,.72,.07));
        w*=1.+min(1.5,.42*shine);
        rgb+=sampleColor*w;
        weight+=w;
        dir=mat2(-.73737,.67549,-.67549,-.73737)*dir;
      }
      rgb/=weight;
    }
    if(blur<=.02)rgb=detail(vUv,rgb);
    rgb*=pow(occ/max(.0001,total),1.55);
    vec2 delta=vUv-.5;
    vec3 softness=texture2D(diffusion,vUv).rgb;
    vec3 veil=texture2D(distantGlow,vUv).rgb;
    float haze=(1.-exp(-.005*length(p)))*amount;
    rgb=mix(rgb,vec3(.057,.094,.128),haze);
    rgb+=mix(vec3(1.,.534,.211),vec3(1.,.406,.127),afterlight)*fog*mix(.031,.0105,afterlight);
    rgb+=softness*.071+veil*.115;
    float grade=afterlight*smoothstep(.32,1.3,-p.z);
    rgb*=mix(vec3(1.),vec3(1.09,1.025,1.14),grade);
    rgb*=1.-dot(delta,delta)*.39;
    vec3 sensor=max(rgb*toneMappingExposure*.82,vec3(0.));
    vec3 printColor=compress(sensor);
    float lum=dot(printColor,vec3(.2126,.7152,.0722));
    printColor=mix(vec3(lum),printColor,mix(.91,.89,grade));
    // Roll hot practicals toward a neutral white without clipping the reds.
    printColor=mix(printColor,vec3(lum),grade*.32*smoothstep(.68,1.,lum));
    printColor*=mix(vec3(1.),vec3(.85,.981,1.085),grade*(1.-smoothstep(.03,.34,lum)));
    printColor+=vec3(.003,.007,.012)*pow(1.-min(lum,1.),3.)*amount;
    if(extended>.5){
      // Save the upper shoulder for physical highlights above paper white.
      float peak=max(sensor.r,max(sensor.g,sensor.b));
      float headroom=2.7*(1.-exp(-.19*max(0.,peak-.88)));
      gl_FragColor=vec4(printColor+headroom*sensor/max(peak,.001),1.);
      return;
    }
    gl_FragColor=vec4(printColor,1.);
    #include <colorspace_fragment>
    float grain=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.00584))));
    gl_FragColor.rgb+=(grain-.5)*.005*smoothstep(.28,1.1,-p.z);
  }
`

export function cameraPipeline(
  renderer: T.WebGLRenderer,
  scene: T.Scene,
  camera: T.PerspectiveCamera,
  key: T.DirectionalLight,
) {
  const display = hdrDisplay(renderer)
  const hdr = new T.WebGLRenderTarget(1, 1, {
    depthTexture: new T.DepthTexture(1, 1),
    type: T.HalfFloatType,
    samples: 4,
  })
  const ao = new T.WebGLRenderTarget(1, 1, { format: T.RedFormat, depthBuffer: false })
  const halo = new T.WebGLRenderTarget(1, 1, { type: T.HalfFloatType, depthBuffer: false })
  const haloWide = new T.WebGLRenderTarget(1, 1, { type: T.HalfFloatType, depthBuffer: false })
  const rays = new T.WebGLRenderTarget(1, 1, { type: T.HalfFloatType, depthBuffer: false })
  const pixel = new T.Vector2()
  const uniforms = {
    afterlight,
    extended: { value: 0 },
    aoStep: { value: 1 },
    image: { value: hdr.texture },
    depths: { value: hdr.depthTexture },
    occlusion: { value: ao.texture },
    diffusion: { value: halo.texture },
    inverseProjection: { value: camera.projectionMatrixInverse },
    pixel: { value: pixel },
    focus: { value: 0 },
    sunDepth: { value: null as T.DepthTexture | null },
    cameraWorld: { value: camera.matrixWorld },
    toSun: { value: key.shadow.matrix },
    sun: { value: sunDirection },
    shafts: { value: rays.texture },
    amount: { value: 0 },
    distantGlow: { value: haloWide.texture },
  }
  function pass(fragmentShader: string) {
    return new FullScreenQuad(
      new T.ShaderMaterial({
        uniforms,
        vertexShader,
        fragmentShader,
        depthTest: false,
        depthWrite: false,
      }),
    )
  }
  const contact = pass(ambient)
  const godrays = pass(scattering)
  const spread = pass(`
    varying vec2 vUv;
    uniform sampler2D diffusion;
    uniform vec2 pixel;
    void main(){
      vec3 glow=vec3(0.);
      float weight=0.;
      for(int j=-2;j<=2;j++)for(int i=-2;i<=2;i++){
        vec2 off=vec2(float(i),float(j));
        float f=exp(-dot(off,off)*.57);
        glow+=f*texture2D(diffusion,vUv+off*pixel*21.).rgb;
        weight+=f;
      }
      gl_FragColor=vec4(glow/weight,1.);
    }`)
  // Filter just the HDR highlights at reduced resolution, before tone mapping.
  const scatter = pass(`
    varying vec2 vUv;
    uniform sampler2D image;
    uniform vec2 pixel;
    void main(){
      vec3 value=vec3(0.);
      float weights=0.;
      for(int i=-2;i<=2;i++)for(int j=-2;j<=2;j++){
        vec2 v=vec2(float(i),float(j));
        float w=exp(-dot(v,v)*.40);
        value+=w*clamp(texture2D(image,vUv+v*pixel*5.47).rgb-1.04,vec3(0.),vec3(14.));
        weights+=w;
      }
      gl_FragColor=vec4(value/weights,1.);
    }`)
  const finish = pass(develop)
  return (quality: string, focus = 0) => {
    if (quality === 'low' || !renderer.extensions.has('EXT_color_buffer_float')) {
      display.enable(false)
      renderer.render(scene, camera)
      return
    }
    const { width, height } = renderer.domElement
    uniforms.extended.value = Number(display.enable(true))
    // Full-resolution colour and depth even when filtering the diffuse
    // occlusion and light shafts on a smaller grid at UHD.
    const large = width * height > 3_700_000
    const samples = large && quality !== 'native' ? 2 : 4
    if (hdr.samples !== samples) {
      hdr.dispose()
      hdr.samples = samples
    }
    hdr.setSize(width, height)
    const ratio = large ? 2 : 1
    uniforms.aoStep.value = ratio
    ao.setSize(Math.ceil(width / ratio), Math.ceil(height / ratio))
    halo.setSize(Math.ceil(width / 5), Math.ceil(height / 5))
    haloWide.setSize(Math.ceil(width / 10), Math.ceil(height / 10))
    rays.setSize(Math.ceil(width / (large ? 3 : 2)), Math.ceil(height / (large ? 3 : 2)))
    pixel.set(1 / width, 1 / height)
    uniforms.focus.value = focus
    renderer.setRenderTarget(hdr)
    renderer.render(scene, camera)
    uniforms.sunDepth.value = key.shadow.map!.depthTexture
    uniforms.amount.value =
      windowsOpen.value * beam.value * (1 - T.MathUtils.smoothstep(camera.position.z, 16, 17.7))
    if (uniforms.amount.value > 0) {
      renderer.setRenderTarget(rays)
      godrays.render(renderer)
    }
    renderer.setRenderTarget(ao)
    contact.render(renderer)
    renderer.setRenderTarget(halo)
    scatter.render(renderer)
    renderer.setRenderTarget(haloWide)
    spread.render(renderer)
    renderer.setRenderTarget(null)
    finish.render(renderer)
    display.present()
  }
}
