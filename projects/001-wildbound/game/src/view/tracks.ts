import * as T from 'three'
import type { Member } from '../core/flock'
import type { Run } from '../core/run'
import { ease, clamp, mix } from '../core/math'
import { memberScale, travellingPose } from './family'
import type { Chase } from './chase'
import type { PoolSet } from './pool'
import { WATER_LINE } from './river'

const tau = 2 * Math.PI
const capacity = 4096
const cols = 80
const rows = 192
const flight = new Set(['egret', 'ptarmigan', 'owl', 'ptera'])
const cell = (x: number, s: number) =>
  3 * (Math.round(x * 2) + cols / 2 + cols * (((Math.round(s * 2) % rows) + rows) % rows))

// A rolling field at half-metre spacing stores depth and bend direction.
// Reading it on the CPU works even on WebGL 1 without vertex texture fetch.
export class GrassPressure {
  private field = new Float32Array(cols * rows * 3)
  tick = 0
  release(dt: number) {
    this.tick++
    if (dt > 0.52) {
      this.field.fill(0)
      return
    }
    const rebound = Math.exp(-dt * 2.56)
    for (let i = 0; i < this.field.length; i += 3) {
      if (!this.field[i]) continue
      if (this.field[i] < 0.008) {
        this.field[i] = this.field[i + 1] = this.field[i + 2] = 0
      } else {
        this.field[i] *= rebound
        this.field[i + 1] *= rebound
        this.field[i + 2] *= rebound
      }
    }
  }
  brush(x: number, s: number, yaw: number, radius: number, strength: number) {
    const half = Math.ceil(radius * 2)
    const cx = Math.round(x * 2),
      cs = Math.round(s * 2)
    const forward = Math.cos(yaw),
      side = Math.sin(yaw)
    const inv = 1 / (radius * radius)
    for (let j = cs - half; j <= cs + half; j++) {
      const ds = j * 0.5 - s
      for (let i = cx - half; i <= cx + half; i++) {
        if (i < -cols / 2 || i >= cols / 2) continue
        const dx = i * 0.5 - x
        const t = 1 - (dx * dx + ds * ds) * inv
        if (t <= 0) continue
        const gain = t * strength
        const k = cell(i * 0.5, j * 0.5)
        if (this.field[k] >= gain) continue
        this.field[k] = gain
        this.field[k + 1] = gain * (0.39 * side + dx / radius)
        this.field[k + 2] = gain * (-0.39 * forward - ds / radius)
      }
    }
  }
  write(geo: T.InstancedBufferGeometry, center: number) {
    if (geo.userData.bentAt === this.tick) return
    geo.userData.bentAt = this.tick
    const anchors = geo.getAttribute('anchor'),
      pressure = geo.getAttribute('pressure')
    const data = pressure.array
    for (let i = 0; i < anchors.count; i++) {
      const x = anchors.getX(i),
        s = -anchors.getZ(i)
      const j = i * 3
      if (Math.abs(x) > 19.6 || s > center + 4 || s < center - 63) {
        data[j] = data[j + 1] = data[j + 2] = 0
        continue
      }
      const k = cell(x, s)
      data[j] = this.field[k]
      data[j + 1] = this.field[k + 1]
      data[j + 2] = this.field[k + 2]
    }
    pressure.needsUpdate = true
  }
}

interface Pose {
  x: number
  s: number
  yaw: number
  phase: number
  pace: number
  time: number
}
interface Foot {
  part: number
  x: number
  z: number
  pivotY: number
  pivotZ: number
  width: number
  length: number
  shape: number
}
function offset(part: number, pace: number) {
  // Match the walk-to-gallop interpolation in the joint animation.
  const gallop = ease(clamp((pace - 0.44) / 0.95, 0, 1))
  return (part % 2) * mix(3.14159, 0.97, gallop) + (part > 2 ? 0.24 + 2.62 * gallop : 0)
}

// Cache sole bounds once per rig. Wings, forearms held above the ground,
// tusks and tails never contribute to the print.
function soles(geometry: T.BufferGeometry, id: string): Foot[] {
  const joint = geometry.getAttribute('joint'),
    v = geometry.getAttribute('position')
  if (!joint) return []
  const legs = Array.from({ length: 4 }, () => ({
    left: Infinity,
    right: -Infinity,
    back: Infinity,
    front: -Infinity,
    y: 0,
    z: 0,
  }))
  for (let i = 0; i < v.count; i++) {
    const part = joint.getX(i)
    if (part < 1 || part > 4 || v.getY(i) > 0.118) continue
    const l = legs[part - 1],
      x = v.getX(i),
      z = v.getZ(i)
    l.left = Math.min(l.left, x)
    l.right = Math.max(l.right, x)
    l.back = Math.min(l.back, z)
    l.front = Math.max(l.front, z)
    l.y = joint.getZ(i)
    l.z = joint.getW(i)
  }
  const shape =
    id === 'zebra'
      ? 4
      : id === 'elephant' || id === 'brachio'
        ? 2
        : ['fox', 'wolf', 'hare', 'bear', 'lion', 'hyena'].includes(id)
          ? 1
          : ['trike', 'anky', 'galli', 'stego', 'para', 'raptor', 'rex'].includes(id)
            ? 3
            : 0
  const feet: Foot[] = []
  legs.forEach((l, index) => {
    if (l.right < l.left) return
    feet.push({
      part: index + 1,
      x: (l.left + l.right) * 0.5,
      z: (l.front + l.back) * 0.5,
      pivotY: l.y,
      pivotZ: l.z,
      width: clamp((l.right - l.left) * 0.81, 0.136, 0.37),
      length: clamp((l.front - l.back) * 0.76, 0.167, 0.44),
      shape,
    })
  })
  return feet
}

function printMaterial(p: PoolSet, frozen: boolean, forest: boolean, weather: T.Vector4) {
  return new T.ShaderMaterial({
    uniforms: { ...p.light, weather: { value: weather } },
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -2,
    vertexShader: `
      attribute vec4 sole;
      attribute vec4 frame;
      attribute vec4 mark;
      uniform vec4 weather;
      uniform float clock;
      varying vec2 q;
      varying vec3 stroke;
      void main(){
        float age=max(0.,clock-mark.z)/mark.w;
        float fade=1.-smoothstep(.27,1.,age);
        vec2 u=position.xy*frame.zw;
        vec2 stepXZ=mat2(frame.x,frame.y,-frame.y,frame.x)*vec2(u.x,-u.y);
        vec3 p=vec3(sole.x+stepXZ.x,sole.y+dot(stepXZ,mark.xy),sole.z+stepXZ.y);
        vec4 eye=viewMatrix*vec4(p,1.);
        q=position.xy;
        float k=abs(sole.w);
        float depth=max(0.,-eye.z);
        float loss=.045+min(.32,depth*.0024/max(.09,frame.z));
        stroke=vec3(floor(k),fade*fract(k)*(1.-smoothstep(19.,36.,depth)),loss);
        gl_Position=stroke.y<.008?vec4(2.,2.,2.,1.):projectionMatrix*eye;
      }`,
    fragmentShader: `
      varying vec2 q;
      varying vec3 stroke;
      uniform float moon;
      uniform vec4 weather;
      float oval(vec2 p,vec2 r){return length(p/r)-1.;}
      void main(){
        vec2 v=vec2(abs(q.x),q.y);
        float kind=stroke.x,d;
        if(kind<.5){
          // Two tapering toes and the paired dewclaws of a split hoof.
          d=oval(vec2(v.x-.347+q.y*.078,v.y-.024),vec2(.275,.69));
          d=min(d,oval(v-vec2(.34,-.71),vec2(.096,.12)));
        }else if(kind<1.5){
          float pad=oval(v-vec2(.09,-.225),vec2(.45,.397));
          float toes=oval(v-vec2(.22,.449),vec2(.185,.277));
          d=min(pad,min(toes,oval(v-vec2(.566,.28),vec2(.145,.219))));
        }else if(kind<2.5){
          d=oval(v+vec2(0.,.06),vec2(.736,.63));
          d=min(d,min(oval(v-vec2(.382,.472),vec2(.19,.198)),oval(v-vec2(0.,.56),vec2(.186,.19))));
        }else if(kind<3.5){
          float toe=oval(vec2(v.x-.367-v.y*.44,v.y-.125),vec2(.164,.44));
          d=min(toe,min(oval(v-vec2(0.,.23),vec2(.19,.56)),oval(v+vec2(0.,.29),vec2(.465,.365))));
        }else {
          float hoof=oval(q-vec2(0.,.03),vec2(.73,.78));
          float cleft=oval(q+vec2(0.,.33),vec2(.36,.51));
          d=max(hoof,-cleft);
        }
        float aa=stroke.z;
        float deep=1.-smoothstep(-aa,aa,d);
        float lip=(1.-smoothstep(.02,.36+aa,d))*max(0.,-q.y+.18);
        float edge=(1.-smoothstep(.67,.97,max(v.x,abs(v.y))));
        vec3 pit=${frozen ? 'vec3(.032,.112,.246)' : forest ? 'vec3(.045,.021,.015)' : 'vec3(.065,.014,.012)'};
        vec3 rim=${frozen ? 'vec3(.8,.96,1.)' : forest ? 'vec3(.52,.34,.12)' : 'vec3(.87,.431,.105)'};
        vec3 ink=mix(rim,pit,deep);
        ink=mix(ink,vec3(.08,.163,.176),weather.y*deep*.51);
        ink*=mix(vec3(1.),vec3(.34,.54,.81),moon);
        float alpha=edge*stroke.y*max(deep,lip*.76);
        gl_FragColor=vec4(ink,alpha);
        #include <colorspace_fragment>
      }`,
  })
}

// Fixed-size ring of instanced impressions. A hoof stays at the point where
// its stance phase crossed the ground, even when its owner turns or departs.
export class Tracks {
  readonly grass = new GrassPressure()
  private poses = new WeakMap<Member, Pose>()
  private rigs = new Map<string, Foot[]>()
  private geometry = new T.InstancedBufferGeometry()
  private sole = new T.InstancedBufferAttribute(new Float32Array(capacity * 4), 4).setUsage(
    T.DynamicDrawUsage
  )
  private frameAxes = this.sole.clone()
  private mark = this.sole.clone()
  private mesh: T.Mesh<T.InstancedBufferGeometry, T.ShaderMaterial>
  private next = 0
  private lastTime = -1
  private lastStamp = -10
  constructor(
    private r: Run,
    private p: PoolSet,
    private weather: T.Vector4,
    private sample: (x: number, s: number) => number
  ) {
    const g = this.geometry
    g.setAttribute('position', new T.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3))
    g.setIndex([0, 1, 2, 0, 2, 3])
    g.setAttribute('sole', this.sole)
    g.setAttribute('frame', this.frameAxes)
    g.setAttribute('mark', this.mark)
    g.instanceCount = 0
    this.mesh = new T.Mesh(g, printMaterial(p, r.world.id === 'tundra', r.world.id === 'ancient', weather))
    this.mesh.frustumCulled = false
    this.mesh.renderOrder = -2
    p.scene.add(this.mesh)
  }
  private imprint(foot: Foot, x: number, s: number, yaw: number, size: number, time: number, alpha: number) {
    const ice = this.r.world.id === 'tundra'
    const y = this.sample(x, s)
    if (!ice && y < WATER_LINE + 0.026) return
    const lake = y < WATER_LINE
    const width = foot.width * size,
      length = foot.length * size
    const sx = lake ? 0 : (this.sample(x + width, s) - this.sample(x - width, s)) / (2 * width)
    const sz = lake ? 0 : (this.sample(x, s - length) - this.sample(x, s + length)) / (2 * length)
    if (Math.abs(sx) + Math.abs(sz) > 0.39) return
    const lifetime = (ice ? 5.2 : 3.86) * (1 - 0.41 * this.weather.x - 0.32 * this.weather.y)
    const i = this.next
    this.sole.setXYZW(i, x, Math.max(y, WATER_LINE) + 0.012, -s, foot.shape + alpha * (lake ? 0.48 : 1))
    this.frameAxes.setXYZW(i, Math.cos(yaw), Math.sin(yaw), width, length)
    this.mark.setXYZW(i, sx, sz, time, lifetime)
    this.geometry.instanceCount = Math.max(this.geometry.instanceCount, i + 1)
    this.next = (i + 1) % capacity
    this.lastStamp = this.r.elapsed
    this.grass.brush(x, s, yaw, 0.46 * size, 0.99)
  }
  private member(m: Member, leader: boolean, low: boolean, elderSize?: number) {
    const source = m
    const now = this.r.elapsed
    if (flight.has(m.type)) return
    if (m.young && m.id === 1) m = { ...m, ...travellingPose(this.r, m, this.weather.w > 0, false) }
    if (m.y > 0.129) {
      this.poses.delete(source)
      return
    }
    const size = elderSize ?? memberScale(m, this.r.world.id, leader, this.r)
    this.grass.brush(m.x, m.s, m.yaw, 0.97 * size + 0.29, 0.81)
    const previous = this.poses.get(source)
    if (!previous) {
      this.poses.set(source, { time: now, phase: m.phase, pace: m.pace, yaw: m.yaw, s: m.s, x: m.x })
      return
    }
    const dt = now - previous.time
    const dist = Math.hypot(m.x - previous.x, m.s - previous.s)
    if (dt > 0 && dt < 0.52 && dist > 0.0001 && dist < dt * 22 + 0.11) {
      const key = elderSize ? m.type + '-elder' : m.young ? m.type + '-calf' : m.type
      let feet = this.rigs.get(key)
      if (!feet) {
        const geo = (this.p.all.get(key) || this.p.all.get('lod-' + key))?.mesh.geometry
        if (geo) {
          feet = soles(geo, m.type)
          this.rigs.set(key, feet)
        }
      }
      if (feet)
        for (const foot of feet) {
          const start = previous.phase + offset(foot.part, previous.pace)
          const end = m.phase + offset(foot.part, m.pace)
          const stance = 3.03
          const landing = (1 + Math.floor((start - stance) / tau)) * tau + stance
          if (landing > end || end <= start) continue
          const t = (landing - start) / (end - start)
          const yaw = mix(previous.yaw, m.yaw, t)
          const speed = clamp(mix(previous.pace, m.pace, t), 0, 1.22)
          const swing = (0.611 * Math.sin(stance) + (foot.part > 2 ? -0.048 : 0.048)) * speed
          const z = foot.pivotZ + foot.pivotY * Math.sin(swing) + (foot.z - foot.pivotZ) * Math.cos(swing)
          const x = mix(previous.x, m.x, t) + size * (-foot.x * Math.cos(yaw) + z * Math.sin(yaw))
          const s = mix(previous.s, m.s, t) + size * (foot.x * Math.sin(yaw) + z * Math.cos(yaw))
          const density = clamp((this.r.group.length - 7) / 53, 0, 1)
          const alpha = (leader ? 0.73 : 0.607) * (1 - 0.42 * density) * (low ? 0.91 : 1)
          this.imprint(foot, x, s, yaw, size, previous.time + t * dt, alpha)
        }
    }
    previous.x = m.x
    previous.s = m.s
    previous.yaw = m.yaw
    previous.phase = m.phase
    previous.pace = m.pace
    previous.time = now
  }
  frame(low: boolean, elder?: Member & { scale: number }, chase?: Chase) {
    const r = this.r
    if (this.lastTime === r.elapsed) return
    const dt = r.elapsed - this.lastTime
    this.lastTime = r.elapsed
    this.grass.release(dt)
    const start = this.next
    if (r.state === 'running' && !r.action?.arena) {
      for (let i = 0; i < r.group.length; i++) {
        const m = r.group[i]
        const phase = i === 0 ? r.action?.jumpPhase : chase?.follow(m.s)
        if (phase && phase < 1) this.poses.delete(m)
        else this.member(m, i === 0, low)
      }
      if (elder) {
        const phase = chase?.follow(elder.s)
        if (phase && phase < 1) this.poses.delete(elder)
        else this.member(elder, false, low, elder.scale)
      }
    }
    this.mesh.visible = r.elapsed - this.lastStamp < 5.2
    if (this.next !== start)
      for (const attr of [this.sole, this.frameAxes, this.mark]) {
        if (start < this.next) attr.addUpdateRange(4 * start, 4 * (this.next - start))
        else {
          attr.addUpdateRange(4 * start, 4 * (capacity - start))
          if (this.next) attr.addUpdateRange(0, 4 * this.next)
        }
        attr.needsUpdate = true
      }
  }
  dispose() {
    this.mesh.removeFromParent()
    this.geometry.dispose()
    this.mesh.material.dispose()
    this.rigs.clear()
  }
}
