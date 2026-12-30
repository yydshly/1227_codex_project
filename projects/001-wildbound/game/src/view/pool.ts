import * as T from 'three'
import { Shape } from './shape'
import { buildAnimal } from './animals'
import { species } from '../data'
import { MAX_HERD } from '../core/flock'
export function lights() {
  return {
    sun: { value: new T.Vector3(-0.58, 0.76, -0.56).normalize() },
    tint: { value: new T.Color('#fff5df') },
    fill: { value: new T.Color('#f3c5ac') },
    mist: { value: new T.Color('#ffdfa3') },
    horizon: { value: new T.Vector2(36, 123) },
    clock: { value: 0 },
    moon: { value: 0 },
    castAmount: { value: 0 },
    castTexel: { value: new T.Vector2(1 / 1536, 1 / 1536) },
    bounce: { value: new T.Color('#f9a067') },
    sea: { value: 0 },
    homeLight: { value: 0 },
    occlusion: { value: null as T.DepthTexture | null },
    shadowMatrix: { value: new T.Matrix4() },
  }
}
export type Light = ReturnType<typeof lights>
// The same pose travels with each instance into the colour and shadow passes.
export const enum Body {
  Hoof = 1,
  Elephant,
  Reptile,
  Bird,
  Fish,
  Small,
}
export interface Gesture {
  turn: number
  nod: number
  fold: number
  body: Body
  years?: number
  stage?: number
}
// Stance and recovery have different knee angles. Front and rear pairs
// shift from a trot to a suspended gallop. Also used by the depth pass.
export const animate = `
  float part=joint.x;
  vec3 pin=joint.yzw;
  float phase=cycle.x, speed=clamp(cycle.y,0.,1.65);
  float running=smoothstep(.44,1.39,speed);
  float shape=mod(gesture.w,8.), settle=max(gesture.z,0.), voice=max(-gesture.z,0.);
  float age=floor(gesture.w*.125);
  float elder=(age<4.)?age*.333333:0.;
  float growth=max(0.,age-3.)*.5;
  bool bird=shape==4., fish=shape==5.;
  float force=min(1.22,speed);
  // A negative lift now encodes a ballistic jump. Its height and pitch
  // come from the instance transform. Here the limbs fold independently.
  float air=clamp(-cycle.w,.0,1.);
  if(shape>.5){
    if(elder>0.){
      // The old animal favours one forefoot and takes weight slowly.
      if(part==2.)force*=1.-.19*elder;
      if(part==0.&&!bird&&!fish){
        float flank=smoothstep(.34,1.,p.y)*(1.-smoothstep(.24,.84,abs(p.z)));
        p.y-=elder*flank*(.073+.027*sin(clock*1.93));
        p.x*=1.+flank*(.021+.017*cos(clock*1.93));
      }
      if(shape==2.&&part==5.){
        float fan=smoothstep(.47,1.04,abs(p.x));
        p.z+=fan*(.062*sin(phase*.5+p.x)-.127*settle+.194*voice);
        p.y+=fan*(.117*voice-.09*elder);
      }
    }
    if(feature.x!=0.){
      float shut=1.-smoothstep(.033,.193,abs(mod(clock+shape*.92+phase*.124,4.72)-.47));
      p.y-=feature.x*.125*min(.94,shut+.515*settle);
    }
    if(feature.y>0.){
      p.y+=feature.y*(voice*.083-.042*settle);
      p.z+=feature.y*(voice*.148+.021*sin(4.*clock+p.x*5.));
    }else p.y+=feature.y*voice*.094;
  }
  if(part>.5 && part<4.5){
    float rear=step(2.5,part);
    float leg=phase+mod(part,2.)*mix(3.14159,.97,running)+rear*(.24+2.62*running);
    float height=max(.01,pin.y);
    float lower=1.-smoothstep(.12,.54,p.y/height);
    float ankle=1.-smoothstep(.09,.26,p.y/height);
    float stride=sin(leg);
    float rising=smoothstep(-.25,.92,cos(leg));
    float swing=mix((stride*.611+.048*(1.-2.*rear))*force,.41-1.22*rear,air);
    p-=pin;
    float bend=rising*force*height;
    p.y+=bend*(lower*.17+ankle*.072);
    p.z+=bend*((rear*2.-1.)*.32*lower-.11*ankle);
    p.y+=height*air*(lower*.23+ankle*.103);
    p.z-=height*air*(.28*lower+.178*ankle)*(1.-.7*rear);
    mat2 R=rot(swing);
    p.yz=R*p.yz;
    p+=pin;
    p.y-=height*lower*(1.-cos(swing))*(1.-.64*rising)*.81;
    normalV.yz=R*normalV.yz;
  }else if(part==5.){
    mat2 R=rot(.076*sin(phase+.83)*force+.024*sin(clock*2.+phase));
    p-=pin;p.yz=R*p.yz;p+=pin;
    normalV.yz=R*normalV.yz;
  }else if(part==6.){
    float len=length(p-pin);
    p.x+=sin(phase*.59+len*1.3)*.21*len;
    p.z-=max(0.,pin.y-p.y)*(.19+.16*sin(phase*.65))*force;
    p.z-=max(.0,pin.y-p.y)*.342*air;
  }else if(part==7.){
    float d=abs(p.x-pin.x);
    float a=sin(phase*.65-.49*d)*(.48+.17*force)*sign(pin.x);
    a=mix(a,-.58*sign(pin.x),air);
    if(bird){
      // Sweep the primaries back at the wrist before the wing folds.
      float wrist=smoothstep(.12,1.96,d);
      p.z-=settle*wrist*.47;
      p.x-=sign(pin.x)*settle*wrist*d*.27;
      a*=1.-.79*settle;
    }else if(fish)a=a*.66-.15*sign(pin.x)*settle;
    mat2 R=rot(a);
    p-=pin;p.xy=R*p.xy;p+=pin;
    normalV.xy=R*normalV.xy;
  }else if(part==8.){
    p-=pin;p.yz=rot(.21*sin(phase*.69)*(1.-settle))*p.yz;p+=pin;
    if(elder>0.){
      float tip=smoothstep(.15,.87,1.42-position.y);
      p.x+=tip*.131*sin(phase*.37);
      p.y+=tip*(.12*settle+.879*voice);
      p.z+=tip*(.168*settle+.32*voice);
    }
  }else if(part==9.){
    p.x+=sin(phase*1.19+p.z*2.84)*.26*abs(p.z-pin.z);
  }else if(part==10.){
    p.y+=sin(phase*.74+p.z*2.)*.24*abs(p.z-pin.z);
  }
  if(shape>.5){
    if(growth>0.){
      if(bird&&part==7.)p.x+=growth*.19*(p.x-pin.x);
      else if(fish)p.z*=1.+.104*growth;
      else if(!bird){
        p.y+=growth*(.051*smoothstep(.0,.94,p.y)+.107*smoothstep(1.45,1.94,p.y));
        p.x*=1.+.069*growth;
      }
    }
    // Rotate the skull about its joint, then bend the adjoining neck
    // progressively. Hooves stay grounded through a deep greeting bow.
    bool head=part==5.||part==8.;
    bool mammoth=shape==2., reptile=shape==3.;
    vec3 root=shape==6.?vec3(0.,.47,.278):bird?vec3(0.,.05,.38):fish?vec3(0.,0.,-.24):
        mammoth?vec3(0.,1.14,.64):reptile?vec3(0.,.85,.476):vec3(0.,1.025,.555);
    float flex=0.;
    if(fish){
      flex=smoothstep(-.21,1.05,p.z);
    }else if(head){
      flex=1.;
      if(part==5.&&!reptile&&!mammoth){
        mat2 neck=rot(.54*gesture.x);
        p.xz=neck*(p.xz-pin.xz)+pin.xz;
        normalV.xz=neck*normalV.xz;
      }
    }else if(part==0.){
      flex=shape==6.?smoothstep(.26,.69,p.z):bird?smoothstep(.33,1.04,p.z):
        smoothstep(.19,.92,p.z)*smoothstep(.93,1.46,p.y);
    }
    if(flex>0.){
      float pivot=(fish||mammoth||reptile)?1.:.46;
      mat2 pitch=rot(gesture.y*flex), turn=rot(gesture.x*pivot*flex);
      p-=root;
      p.yz=pitch*p.yz;
      p.xz=turn*p.xz;
      p+=root;
      normalV.yz=pitch*normalV.yz;
      normalV.xz=turn*normalV.xz;
    }
    if(part==6.)p.x+=settle*.104*sin(phase*1.7)*length(p-pin);
  }
  float sway=sin(phase+.6);
  p.y+=.047*(.7+sin(phase*2.-.2))*force*(1.-air)+.013*sin(clock*2.1+cycle.x);
  p.y+=running*(.049+.052*sway)*force+running*.041*p.z*sway*smoothstep(.09,.8,p.y);
  if(cycle.w>0.)p.y+=sin(phase*.4)*cycle.w;
`
export function surface(l: Light, animals = false, backfaces = false) {
  return new T.ShaderMaterial({
    uniforms: l,
    side: backfaces ? T.DoubleSide : T.FrontSide,
    vertexShader: `
    attribute vec3 color;
    uniform float clock,moon;
    uniform vec3 sun,tint,fill,mist,bounce;
    uniform float sea, homeLight;
    uniform vec2 horizon;
    varying vec3 paint; varying vec4 shadowPos; uniform mat4 shadowMatrix;
    ${animals ? 'attribute vec4 joint; attribute vec4 cycle; attribute vec4 gesture; attribute vec2 feature;' : ''}
    mat2 rot(float x){float c=cos(x),s=sin(x);return mat2(c,-s,s,c);}
    void main(){
      vec3 p=position, normalV=normal;
      ${animals ? animate : ''}
      vec4 pos=vec4(p,1.);
      #ifdef USE_INSTANCING
      pos=instanceMatrix*pos;
      normalV=normalize(mat3(instanceMatrix)*normalV);
      #endif
      pos=modelMatrix*pos;
      normalV=normalize(mat3(modelMatrix)*normalV);
      vec3 lightDir=normalize(cameraPosition-pos.xyz);
      float key=dot(normalV,sun);
      float lam=max(key,0.);
      float sky=clamp(normalV.y*.5+.5,.0,1.);
      float back=clamp(-dot(lightDir,sun),0.,1.);
      float graz=1.-min(1.,abs(dot(normalV,lightDir)));
      float rim=graz*graz;
      float warm=max(.0,dot(normalV,normalize(sun+vec3(0.,.46,0.))));
      vec3 indirect=fill*(.28+.48*sky)+bounce*(1.-sky)*.15;
      vec3 lit=indirect+(.89*lam+.32*warm)*tint;
      paint=color*lit+rim*warm*tint*.085;
      ${
        animals
          ? `
        float accent=smoothstep(-.21,.74,key+.27*normalV.y);
        vec3 sideKey=tint*(.24*max(normalV.x*.75+normalV.y*.64,.0)+.59*accent);
        float under=mix(.53,1.,smoothstep(.02,.82,p.y));
        vec3 cool=vec3(.51,.56,.81)*(.55+.51*sky);
        vec3 soft=mix(cool,fill,.53)+.18*bounce*(1.-sky);
        paint=color*(soft+(.62*lam*tint+sideKey))+.008*(1.-accent)*cool;
        if(growth>0.)paint*=mix(vec3(1.),vec3(.7,.682,.757),growth);
        paint+=tint*(.046*accent*sky+.029*rim);
        float edge=rim*rim*(.53+.47*back)*smoothstep(-.18,.54,key+.49*normalV.y);
        paint+=tint*edge*.81;
        paint*=cycle.z*mix(under,1.,sea);
        if(sea>.5)paint+=vec3(.02,.125,.189)*rim;
        if(homeLight>.0){
          if(gesture.w>.5)paint+=tint*homeLight*(.18*rim*rim+.102*color*sky);
          else paint=mix(paint*.72,mist,.37*homeLight);
        }
        // Soft highlight shoulder preserves the planes of white fur and feathers.
        vec3 bright=max(vec3(.0),paint-.61);
        paint=min(paint,vec3(.61))+bright/(1.+bright*2.36);
      `
          : ''
      }
      vec4 view=viewMatrix*pos;
      float depth=max(0.,-view.z);
      float fog=smoothstep(horizon.x,horizon.y,depth);
      float sunlit=pow(back,9.);
      vec3 vapor=mist*(.68+.35*sunlit);
      paint=mix(paint,vapor,fog);
      paint+=mist*(.075+.08*sunlit)*smoothstep(10.,56.,depth)*(1.-fog);
      shadowPos=shadowMatrix*pos;
      gl_Position=projectionMatrix*view;
    }`,
    fragmentShader: `varying vec3 paint; varying vec4 shadowPos;
    uniform sampler2D occlusion; uniform float castAmount; uniform vec2 castTexel;
    void main(){
       vec3 s=shadowPos.xyz*.5+.5;
       vec3 shade=vec3(1.);
       if(castAmount>.0 && s.x>.0&&s.x<1.&&s.y>.0&&s.y<1.&&s.z<1.){
         vec2 d=castTexel*.68;
         float z=s.z-.00092;
         float v=step(texture2D(occlusion,s.xy+d).x,z)+step(texture2D(occlusion,s.xy-d).x,z)
              +step(texture2D(occlusion,s.xy+vec2(d.x,-d.y)).x,z)+step(texture2D(occlusion,s.xy+vec2(-d.x,d.y)).x,z);
         float edge=clamp((.5-max(abs(s.x-.5),abs(s.y-.5)))*12.,0.,1.);
         shade=mix(shade,vec3(.38,.48,.71),v*.25*edge*castAmount);
       }
       gl_FragColor=vec4(paint*shade,1.);
       #include <colorspace_fragment>
    }`,
  })
}
// Retain the broad facets while rounding the joins of adjacent coat planes.
function bevel(g: T.BufferGeometry) {
  const pos = g.getAttribute('position'),
    normals = g.getAttribute('normal'),
    joint = g.getAttribute('joint')
  const sums = new Map<number, T.Vector3>()
  const ids = new Array<T.Vector3>(pos.count)
  for (let i = 0; i < pos.count; i++) {
    const key =
      Math.round(pos.getX(i) * 500) +
      4096 * (Math.round(pos.getY(i) * 500) + 4096 * (Math.round(pos.getZ(i) * 500) + 8192 * joint.getX(i)))
    let n = sums.get(key)
    if (!n) {
      n = new T.Vector3()
      sums.set(key, n)
    }
    n.x += normals.getX(i)
    n.y += normals.getY(i)
    n.z += normals.getZ(i)
    ids[i] = n
  }
  for (const n of sums.values()) n.normalize()
  const v = new T.Vector3()
  for (let i = 0; i < ids.length; i++) {
    v.fromBufferAttribute(normals, i)
    if (v.dot(ids[i]) > 0.24) {
      v.lerp(ids[i], 0.42).normalize()
      normals.setXYZ(i, v.x, v.y, v.z)
    }
  }
}
const matrix = new T.Matrix4(),
  vec = new T.Vector3(),
  q = new T.Quaternion(),
  rot = new T.Euler(),
  size = new T.Vector3()
const probe = new T.Sphere()
export class Pool {
  radius = 0
  view?: T.Frustum
  mesh: T.InstancedMesh
  cycles?: T.InstancedBufferAttribute
  gestures?: T.InstancedBufferAttribute
  constructor(
    g: T.BufferGeometry,
    m: T.Material,
    public limit: number,
    animated = false
  ) {
    g.computeBoundingSphere()
    this.radius = g.boundingSphere!.radius + g.boundingSphere!.center.length() + (animated ? 0.55 : 0)
    this.mesh = new T.InstancedMesh(g, m, limit)
    this.mesh.count = 0
    this.mesh.frustumCulled = false
    this.mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
    if (animated) {
      this.cycles = new T.InstancedBufferAttribute(new Float32Array(4 * limit), 4).setUsage(
        T.DynamicDrawUsage
      )
      g.setAttribute('cycle', this.cycles)
      this.gestures = new T.InstancedBufferAttribute(new Float32Array(4 * limit), 4).setUsage(
        T.DynamicDrawUsage
      )
      g.setAttribute('gesture', this.gestures)
    }
  }
  put(x: number, y: number, z: number, angle = 0, scale = 1, sy = scale, sz = scale, bank = 0, pitch = 0) {
    const i = this.mesh.count
    if (i >= this.limit) return -1
    if (this.view) {
      probe.center.set(x, y, z)
      probe.radius = this.radius * Math.max(scale, sy, sz) + (this.cycles ? 2.4 : 0.4)
      if (!this.view.intersectsSphere(probe)) return -1
    }
    if (bank === 0 && pitch === 0) {
      const co = Math.cos(angle),
        sn = Math.sin(angle)
      matrix.set(co * scale, 0, sn * sz, x, 0, sy, 0, y, -sn * scale, 0, co * sz, z, 0, 0, 0, 1)
    } else
      matrix.compose(
        vec.set(x, y, z),
        q.setFromEuler(rot.set(pitch, angle, bank, 'YXZ')),
        size.set(scale, sy, sz)
      )
    this.mesh.setMatrixAt(i, matrix)
    this.mesh.count++
    return i
  }
  frame() {
    this.mesh.visible = this.mesh.count > 0
    if (!this.mesh.visible) return
    const a = this.mesh.instanceMatrix
    a.clearUpdateRanges()
    a.addUpdateRange(0, this.mesh.count * 16)
    a.needsUpdate = true
    if (this.cycles) {
      this.cycles.clearUpdateRanges()
      this.cycles.addUpdateRange(0, this.mesh.count * 4)
      this.cycles.needsUpdate = true
      const g = this.gestures!
      g.clearUpdateRanges()
      g.addUpdateRange(0, this.mesh.count * 4)
      g.needsUpdate = true
    }
  }
  clear() {
    this.mesh.count = 0
  }
  dispose() {
    this.mesh.removeFromParent()
    this.mesh.geometry.dispose()
    this.mesh.dispose()
  }
}
export class PoolSet {
  all = new Map<string, Pool>()
  private bounds = new T.Frustum()
  private matrix = new T.Matrix4()
  private cull = false
  compact = false
  limitView(cam: T.PerspectiveCamera, low: boolean) {
    this.cull = true
    this.compact = low
    this.bounds.setFromProjectionMatrix(
      this.matrix.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)
    )
    for (const p of this.all.values()) p.view = this.bounds
  }
  materials = new Set<T.Material>()
  animalMat: T.Material
  matte: T.Material
  shadow: Pool
  constructor(
    public scene: T.Scene,
    public light: Light
  ) {
    this.animalMat = surface(light, true, true)
    this.matte = surface(light, false, true)
    const m = new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: T.DoubleSide,
      vertexShader: `varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);}`,
      fragmentShader: `varying vec2 vUv;void main(){
        float d=length(vUv-.5)*2.;
        gl_FragColor=vec4(.11,.058,.105,.35*(1.-smoothstep(.3,1.,d)));
      }`,
    })
    this.shadow = this.add('shadow', new T.PlaneGeometry(2, 2).rotateX(-Math.PI / 2), 550, m)
  }
  add(id: string, geo: Shape | T.BufferGeometry, capacity = 160, material = this.matte, animate = false) {
    const pool = new Pool(geo instanceof Shape ? geo.geo(false) : geo, material, capacity, animate)
    pool.view = this.cull ? this.bounds : undefined
    this.materials.add(material)
    this.all.set(id, pool)
    this.scene.add(pool.mesh)
    return pool
  }
  get(id: string) {
    return this.all.get(id)!
  }
  animal(
    type: string,
    x: number,
    y: number,
    z: number,
    angle: number,
    scale: number,
    phase: number,
    pace: number,
    tint = 1,
    bank = 0,
    lift = 0,
    pitch = 0,
    compact = false,
    gesture?: Gesture
  ) {
    const key = compact ? 'lod-' + type : type
    let pool = this.all.get(key)
    if (!pool) {
      const calf = type.endsWith('-calf')
      const elder = type.endsWith('-elder')
      const g = buildAnimal(
        species[calf ? type.slice(0, -5) : elder ? type.slice(0, -6) : type],
        compact,
        calf,
        elder
      )
      if (!compact) bevel(g)
      pool = this.add(key, g, elder ? 2 : MAX_HERD + 48, this.animalMat, true)
    }
    const i = pool.put(x, y, z, angle, scale, scale, scale, bank, pitch)
    if (i >= 0) {
      pool.cycles!.setXYZW(i, phase, pace, tint, lift)
      // Pack discrete ages into the existing kind channel. Both passes
      // keep the same attribute budget on WebGL 1 / ANGLE instancing.
      const age = gesture?.years ?? (gesture?.stage ? 3 + gesture.stage : 0)
      pool.gestures!.setXYZW(
        i,
        gesture?.turn ?? 0,
        gesture?.nod ?? 0,
        gesture?.fold ?? 0,
        (gesture?.body ?? 0) + age * 8
      )
    }
  }
  clear() {
    for (const pool of this.all.values()) pool.clear()
  }
  frame() {
    for (const pool of this.all.values()) pool.frame()
  }
  dispose() {
    for (const pool of this.all.values()) pool.dispose()
    this.all.clear()
    this.materials.add(this.matte)
    this.materials.add(this.animalMat)
    this.materials.forEach((m) => m.dispose())
    this.materials.clear()
  }
}
