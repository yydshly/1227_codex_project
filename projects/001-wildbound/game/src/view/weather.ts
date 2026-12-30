import type { Run } from '../core/run'
import type { PoolSet } from './pool'
import type { Land } from './land'
import { WATER_LINE } from './river'
import { species } from '../data'
import { random, clamp, ease } from '../core/math'
import { brush } from './airbrush'
import { stormStrength, rainStrength } from './climate'
import { setupWildSigns, wildSigns } from './wildSigns'

const fract = (n: number) => n - Math.floor(n)
const flying = new Set(['egret', 'owl', 'ptarmigan', 'ptera'])
const suspended = `
  float r=dot(q,q);
  float glint=1.-smoothstep(.01,.17,r);
  float light=1.-smoothstep(.04,1.,r);
  opacity=glint+.21*light*light;
`
const pulse = `
  float sliver=abs(q.x)+abs(q.y)*.4;
  opacity=1.-smoothstep(.16,.37,sliver);
  opacity+=.32*(1.-smoothstep(.06,.84,dot(q,q)));
  ink=mix(vec3(1.,.23,.025),vec3(1.,.84,.3),smoothstep(.23,.82,opacity));
`
const fleck = `
  float radius=dot(q,q);
  opacity=(1.-smoothstep(.25,.92,radius))*(.7+.3*step(.15,q.x-q.y));
`
// A broken leading edge and a soft drift behind it. Reusing one noise lookup
// lets a single batch describe salt spray, blowing snow or a cloud of ash.
const crosswind = `
  vec2 uv=vec2(q.x*.27-clock*.16+salt, q.y*.44+salt*.53);
  vec4 paint=texture2D(grain,uv);
  float noise=dot(paint,vec4(.6,.26,.09,.05))-.5;
  float edge=q.y+.14*sin(4.*q.x-clock*1.7+salt)+.36*noise;
  float line=1.-smoothstep(.014,.14,abs(edge-.28));
  float cloud=1.-smoothstep(.06,.86,abs(edge));
  float taper=(1.-q.x*q.x)*(1.-q.y*q.y);
  opacity=taper*(.29*line+.54*cloud)*(.71+noise);
`

const drizzle = `
  float d=dot(q,q);
  opacity=(1.-smoothstep(.25,1.,d))*(.85-.51*q.y);
  ink=vec3(.69,.85,.99);
`

// Rising, sunlit sheets of powder and fine spray. Most of their mass stays at
// ankle height. The flecks above the crest fly on separate ballistic arcs.
const raised = `
  vec2 tex=q*vec2(.55,.68)+salt;
  vec4 g=texture2D(grain,tex+vec2(clock*.07,-clock*.23));
  float n=dot(g,vec4(.47,.27,.17,.09))-.5;
  float d=dot(q,q)+n*.72;
  float crest=smoothstep(.45,.56,d)*(1.-smoothstep(.58,.77,d));
  float weight=1.-smoothstep(.13,.9,d);
  opacity=(.66*weight+.29*smoothstep(.0,.24,.49-d)+.49*crest)*(1.-smoothstep(.58,1.,dot(q,q)));
  opacity*=smoothstep(-.68,-.13,q.y);
  float lit=.45+.18*q.x+.32*q.y+.49*crest+.6*n;
`
const splash = `
  vec2 uv=vec2(q.x*(1.-.22*q.y),q.y*.41);
  vec4 paint=texture2D(grain,uv+vec2(salt,salt*.4-clock*.27));
  float sprayHeight=dot(paint,vec4(.65,.22,.1,.03))-.5;
  float influence=1.-smoothstep(.32,.97,abs(q.x));
  float height=.29-.77*abs(q.x)+sprayHeight*1.78;
  float rise=height-q.y+.08;
  float crest=1.-smoothstep(.02,.13,abs(rise));
  float froth=smoothstep(.52,.72,paint.y+.21*paint.a);
  float plume=smoothstep(.0,.19,rise)*smoothstep(-.82,-.37,q.y);
  opacity=(plume*(.57+.31*froth)+.91*crest)*influence;
  opacity*=1.-smoothstep(.76,.96,abs(q.y));
  ink=mix(vec3(.29,.83,.93),vec3(1.,1.,.94),clamp(.35+.54*froth+.82*crest,0.,1.));
`
const wavelet = `
  float a=atan(q.y,q.x);
  vec4 detail=texture2D(grain,q*.65+clock*.031+salt);
  float noise=dot(detail,vec4(.54,.25,.13,.08));
  float r=length(q)+noise*.085-.035;
  float crest=1.-smoothstep(.025,.083,abs(r-.79));
  float inner=1.-smoothstep(.0,.055,abs(r-.59));
  float sparkling=.43+.57*smoothstep(.43,.63,noise);
  opacity=(crest+inner*.40)*(1.-.77*smoothstep(.76,.96,abs(q.y)))*sparkling;
  ink=mix(vec3(.22,.93,.94),vec3(1.,.97,.66),.54+.38*sin(a*2.3+salt));
`

const veil = `
  vec2 uv=q*vec2(.47,.24)+vec2(salt-clock*.018,salt*.17-clock*.021);
  vec4 a=texture2D(grain,uv);
  float n=dot(a,vec4(.57,.27,.12,.04));
  float density=.82+n*.73-dot(q,q)-.29;
  float edge=max(abs(q.x),abs(q.y));
  opacity=smoothstep(.07,.85,density)*(1.-smoothstep(.72,1.,edge))*(.46+n*.65);
  ink=mist*(.92+.29*n);
`
const rays = `
  vec2 fetch=vec2(q.x*.51 + salt, q.y*.042 + clock*.033);
  vec4 noise=texture2D(grain,fetch + vec2(sin(clock*.23+salt*7.)*.034,0.));
  float shafts=dot(noise,vec4(.62,.21,.12,.05));
  float flicker=smoothstep(.38,.75,shafts);
  float strength=.13+flicker*.64+.24*smoothstep(.53,.59,shafts);
  float middle=1.-smoothstep(.16,1.,abs(q.x));
  opacity=middle*strength*smoothstep(-1.,.58,q.y)*(1.-smoothstep(.82,1.,q.y));
  ink=mix(vec3(.085,.77,.94),vec3(1.,1.,.67),smoothstep(-.68,1.,q.y)*.88);
`

// Continuous particle positions are sampled in world space. The simulation
// clock drives every layer, including photo-mode replays and low-detail mode.
export class Weather {
  private samples: { x: number; y: number; s: number; size: number; fall: number }[] = []
  constructor(
    private pools: PoolSet,
    private r: Run,
    private land?: Land
  ) {
    const w = r.world.id
    const rng = random(r.config.seed ^ 0xb87c7)
    for (let i = 0; i < 750; i++)
      this.samples.push({
        x: rng() * 52,
        y: rng() * 17,
        s: rng() * 76,
        size: 0.45 + rng() * 1.24,
        fall: 0.72 + rng() * 0.63,
      })
    const snow = w === 'tundra'
    const water = w === 'ocean'
    const lava = w === 'ancient'
    const sky = w === 'sky'
    const color = water
      ? 'vec3(.45,1.,1.)'
      : snow
        ? 'vec3(.84,.97,1.)'
        : lava
          ? 'vec3(1.,.49,.08)'
          : 'vec3(1.,.78,.23)'
    brush(pools, 'lumen', 750, suspended + `ink=${color};`, { additive: true, order: 6, far: 57, near: 1.6 })
    brush(pools, 'veil', 28, veil, { noise: true, order: 1, far: 99, near: 7, layer: 'upright' })
    setupWildSigns(pools, r)
    const gustColor = water
      ? 'vec3(.21,.84,1.)'
      : snow
        ? 'vec3(.82,.93,1.)'
        : lava
          ? 'vec3(.196,.078,.115)'
          : sky
            ? 'vec3(.53,.62,.88)'
            : 'vec3(.92,.54,.22)'
    brush(pools, 'crosswind', 42, crosswind + `ink=mix(mist,${gustColor},.56);`, {
      order: 4,
      noise: true,
      near: 4.5,
      far: 59,
    })
    if (water) {
      brush(pools, 'beams', 30, rays, {
        noise: true,
        order: 3,
        far: 87,
        near: 4,
        layer: 'beam',
        additive: true,
      })
      return
    }
    if (sky || w === 'savanna') brush(pools, 'drizzle', 750, drizzle, { near: 1.3, order: 7 })
    if (lava) {
      brush(pools, 'charcoal', 750, fleck + 'ink=vec3(.14,.059,.041);')
      brush(pools, 'ember', 520, pulse, { additive: true, order: 7 })
    }
    if (sky) return
    const darker = snow ? 'vec3(.32,.53,.78)' : lava ? 'vec3(.39,.17,.08)' : 'vec3(.67,.27,.068)'
    const lighter = snow ? 'vec3(.98,.98,1.)' : lava ? 'vec3(1.,.57,.21)' : 'vec3(1.,.81,.38)'
    brush(
      pools,
      'hoofCloud',
      255,
      raised +
        `
      ink=mix(${darker},${lighter},clamp(lit,0.,1.));
      ink=mix(ink,mist*.77,moon*.65);
    `,
      { noise: true, near: 0.75, far: 48, order: 2 }
    )
    brush(
      pools,
      'shards',
      1024,
      fleck +
        `
      ink=mix(${lighter},vec3(1.,1.,.94),.64+q.y*.38);
      ink+=vec3(.3,.3,.23)*smoothstep(.23,.71,q.y);
      ink=mix(ink,mist*.9,moon*.54);
    `,
      { far: 57, order: 6 }
    )
    if (!snow) {
      brush(pools, 'hoofWave', 210, wavelet, { noise: true, order: 3, layer: 'horizontal' })
      brush(pools, 'spray', 185, splash, { noise: true, order: 4, near: 0.5, far: 58 })
    }
  }

  private atmosphere(low: boolean, storm: number, rain: number, exposure: number) {
    const r = this.r,
      w = r.world.id
    const snow = w === 'tundra',
      ash = w === 'ancient',
      sea = w === 'ocean',
      sky = w === 'sky'
    const t = r.elapsed
    const p = this.pools
    const motes = p.get('lumen'),
      ember = p.get('ember'),
      charcoal = p.get('charcoal'),
      flakes = p.get('shards')
    const limit = low ? 420 : 750
    const base = Math.round((sea ? 480 : sky ? 96 : snow ? 376 : ash ? 294 : 232) * (low ? 0.56 : 1))
    const total = base + (limit - base) * storm
    const span = 18 + Math.sqrt(r.group.length) * 1.67
    const wave = Math.sin(t * 1.63)
    const gust = storm * exposure
    const swell = sea ? 10.1 : ash ? 6.85 : snow ? 8 : sky ? 13 : 10.4
    const breeze = sea ? 0.083 : ash ? 0.84 : snow ? 0.48 : sky ? 1.6 : 0.85
    const height = sea || sky ? 20 : 13.8
    for (let i = 0; i < total; i++) {
      const a = this.samples[i]
      const swept = i >= base
      const close = i % 8 === 0
      // Keep velocity independent of density so an advancing front never
      // teleports the existing particles when the intensity changes.
      const drift = (swept ? swell : breeze) * t * a.fall
      const x = fract((a.x + drift) / 52) * 52 - 26 + 0.74 * Math.sin(a.y + t * 0.63)
      const vertical = sea ? -0.88 : ash && i % 4 !== 0 ? -1.33 : snow ? 1.78 : ash ? 2.3 : -0.34
      const h = fract((a.y - t * a.fall * vertical) / height)
      const y = h * height - (sea || sky ? 7.9 : 0.8) + (swept ? 0.43 * Math.sin(t * 1.86 + i) : 0)
      if (!sea && !sky && y < 0) continue
      const offset = fract((a.s - r.s + span) / 76) * 76
      const s = offset + r.s - span
      const reveal = swept ? clamp((total - i) * 0.17, 0, 1) * exposure : 1
      const fade =
        clamp(Math.min(offset, 76 - offset) * 0.22, 0, 1) * clamp(Math.min(h, 1 - h) * 15, 0, 1) * reveal
      if (fade < 0.01) continue
      const size = a.size * (close ? 1.48 : 1)
      const glow = fade * (0.59 + 0.41 * Math.sin(t * (0.92 + a.fall) + i * 2.35))
      if (sea) {
        const length = swept ? 0.86 : 0.18
        motes.put(
          x,
          y,
          -s,
          swept ? 0.135 * wave : i,
          length * size,
          (swept ? 0.094 : 0.17) * size,
          glow * (swept ? 0.72 : 0.83)
        )
      } else if (snow) {
        if (close) motes.put(x, y, -s, i, size * 0.22, size * 0.19, glow * 0.54)
        const k = swept ? 0.297 : 0.096
        flakes.put(
          x,
          y,
          -s,
          swept ? -0.22 + 0.073 * wave : t * 0.27 + i,
          k * size,
          (swept ? 0.084 : 0.066) * size,
          fade * (0.58 + 0.21 * a.fall)
        )
      } else if (ash) {
        if (i % 4 === 0 || (swept && i % 2 === 0))
          charcoal.put(x, y, -s, t * 2 + i, (swept ? 0.21 : 0.096) * size, 0.072 * size, 0.81 * fade)
        else if (i % 3)
          ember.put(
            x,
            y,
            -s,
            (swept ? -1.21 : -0.67) + 0.25 * Math.sin(a.s + t),
            0.19 * size,
            (swept ? 0.43 : 0.24) * size,
            glow
          )
        else motes.put(x, y, -s, i, 0.22 * size, 0.22 * size, glow * 0.77)
      } else {
        motes.put(
          x,
          y,
          -s,
          -0.16 + 0.087 * wave,
          (swept ? 0.82 : 0.19) * size,
          0.14 * size,
          glow * (swept ? 0.56 : 0.87) * (1 - 0.81 * rain)
        )
      }
    }
    if (rain > 0.001) {
      const drops = p.get('drizzle')
      const count = (low ? 387 : 740) * (0.27 + 0.73 * rain)
      for (let i = 0; i < count; i++) {
        const a = this.samples[i]
        const x = fract((a.x - t * 4.55 * a.fall) / 39) * 39 - 19.5
        const y = fract((a.y - t * 16.4 * a.fall) / 19) * 19 - (sky ? 8 : 0.24)
        const s = r.s - span + fract((a.s - r.s + span) / 58) * 58
        const weight = clamp((count - i) * 0.055, 0, 1) * exposure
        drops.put(
          x,
          y,
          -s,
          -0.26 + 0.031 * wave,
          0.041 * a.size,
          (0.48 + 0.77 * rain) * a.fall,
          (0.21 + 0.34 * rain) * weight * Math.sqrt(rain)
        )
      }
    }
    const wind = Math.max(gust, rain * exposure * 0.76)
    if (wind > 0.01) {
      const trails = p.get('crosswind')
      const count = low ? 23 : 39
      for (let i = 0; i < count; i++) {
        const a = this.samples[5 * i + 2]
        const across = fract((a.x + t * (sky ? -1 : 1) * a.fall * swell) / 59)
        const x = across * 59 - 29.5
        const z = -(r.s - span + fract((a.s - r.s + span) / 64) * 64)
        const y = (sea || sky ? a.y - 7.8 : a.y * 0.42 + 0.28) + 0.53 * Math.sin(t * 1.83 + i)
        const alpha = wind * (0.31 + 0.24 * a.fall) * clamp(8 * Math.min(across, 1 - across), 0, 1)
        const slope = sea ? 0.11 * Math.cos(i + t) : sky ? 0.23 : snow ? -0.13 : -0.073
        const width = (sea ? 14 : 9.7) * a.size
        trails.put(x, y, z, slope, width, (sea ? 2.2 : 1.33) * a.fall, alpha)
      }
    }
  }

  private hoofprints(low: boolean, rain: number) {
    const { r, land, pools: p } = this
    if (!land) return
    const snow = r.world.id === 'tundra'
    const hot = r.world.id === 'ancient'
    const powder = p.get('hoofCloud')
    const foam = p.get('spray')
    const grit = p.get('shards')
    const waves = p.get('hoofWave')
    const running = r.state === 'running' || r.state === 'choosing'
    const quota = low ? 41 : 98
    const crowd = clamp((r.group.length - 5) * 0.015, 0, 1)
    const step = low ? 2 : 1
    for (let i = 0; i < r.group.length; i += i < 11 ? 1 : step) {
      const m = r.group[i]
      if (i > quota * step || flying.has(m.type) || m.pace < 0.18) continue
      const size = species[m.type].size * (i === 0 ? 1.23 : m.young ? 0.67 : 0.91 + 0.16 * m.variant)
      const pace = clamp(m.pace, 0.14, 1.65)
      const feet = land.height(m.x, m.s)
      const wet = !snow && feet < WATER_LINE - 0.084 && land.poolDepth(m.x, m.s) > 0.1
      const height = wet ? WATER_LINE + 0.032 : Math.max(snow ? -0.05 : -0.16, feet)
      const strength =
        clamp(pace * 1.12, 0, 1) *
        (i === 0 ? 1.13 : 1) *
        (1 - crowd * (low ? 0.24 : 0.32)) *
        (running ? 1 : 0.15)
      const along = Math.cos(m.yaw)
      const across = Math.sin(m.yaw)
      const stride = m.phase / (2 * Math.PI)
      const tracks = i > 12 ? 1 : 2
      for (let lane = 0; lane < tracks; lane++) {
        const k = tracks === 1 ? m.id & 1 : lane
        const age = fract(stride + k * 0.5 + 0.28)
        const kick = 4 * age * (1 - age)
        const arm = (k === 0 ? 1 : -1) * (0.31 + age * ((wet ? 1.62 : 0.81) + m.variant * 0.49)) * size
        const retreat = (0.68 + age * 3.52 * pace) * size
        const x = m.x + along * arm - across * retreat
        const z = -m.s + along * retreat + across * arm
        const opacity = clamp(strength * (1 - age) * Math.min(1, age * 13), 0, 1)
        const twist = (m.variant - 0.5) * 0.47 + arm * 0.5 * (age - 0.76)
        const width = size * (1.38 + age * 2.81)
        if (wet) {
          const radius = size * (1.48 + 3.51 * age)
          waves.put(x, height + 0.016, z, m.yaw, radius * 1.17, radius, opacity * 1.13)
          const lift = size * (0.48 + 1.53 * kick * pace)
          foam.put(
            x,
            height + lift * 0.35,
            z,
            twist + (k ? 0.39 : -0.39),
            size * (1.12 + age * 1.81),
            lift,
            opacity * 1.24
          )
        } else {
          const rise = size * (0.33 + age * 1.23)
          powder.put(
            x,
            height + rise * 0.58,
            z,
            twist,
            width,
            size * (1.02 + age * 2.12),
            opacity * (snow ? 0.7 : hot ? 0.53 : 0.82) * (1 - 0.82 * rain)
          )
        }
        const count = wet || snow ? (i < 6 ? 11 : i < 32 ? 7 : 3) : i < 7 ? 6 : 2
        for (let j = 0; j < count; j++) {
          // Each speck keeps one launch speed through its flight. Motion is
          // derived from phase so changing render frequency leaves no trails.
          const a = this.samples[(m.id * 21 + j + k * 10) % this.samples.length]
          const t = fract(age * 2 + a.fall * 2.76)
          const arc = 4 * t * (1 - t)
          const rise = (wet ? 1.27 : snow ? 0.72 : 0.57) * size * pace * arc * a.size
          const shift = ((a.x - 26) * (wet ? 0.135 : 0.081) * t + (k ? 0.32 : -0.32)) * size
          const d = (0.49 + t * (1.37 + a.size * 0.58) * pace) * size
          const px = m.x + shift * along - d * across
          const pz = -m.s + shift * across + d * along
          const radius = size * a.size * (wet ? 0.094 : 0.045)
          const a1 = (wet ? 1.14 : snow ? 0.89 : 0.88) * strength * clamp(arc * 1.76, 0, 1)
          grit.put(
            px,
            height + 0.054 + rise,
            pz,
            shift * (t - 0.52) * 2,
            radius * 0.85,
            radius * (wet ? 1.56 : 1),
            a1
          )
        }
      }
    }
  }

  private gradients(low: boolean, storm: number) {
    const p = this.pools,
      r = this.r,
      w = r.world.id
    const sea = w === 'ocean',
      sky = w === 'sky'
    const time = r.elapsed
    const mist = p.get('veil')
    // A few low ribbons link near props to the painted horizon.
    const n = Math.floor(r.s / 9)
    for (let i = n - 1; i < n + 9; ++i) {
      if (low && i % 2) continue
      const s = i * 9 + Math.sin(i * 3.9) * 3
      const side = i % 2 ? 1 : -1
      const x = side * (13.2 + 5.4 * Math.sin(0.57 * i + time * 0.17))
      const y = (sky ? -9 : sea ? -3.7 : 0.8) + 1.2 * Math.sin(i * 1.8)
      const back = clamp((s - r.s + 7) / 27, 0, 1)
      const alpha = (sea ? 0.11 : sky ? 0.47 : 0.26) + 0.31 * storm
      mist.put(x, y, -s, i, 33 + 7 * Math.sin(i), (sky ? 5.1 : sea ? 5.4 : 3.8) + 4.9 * storm, alpha * back)
    }
    if (!sea) return
    const shafts = p.get('beams')
    const mid = Math.floor(r.s / 19)
    for (let i = mid - 2; i <= mid + 4; ++i) {
      const x = (low ? 9.3 : 12) * Math.sin(i * 1.97 + time * 0.053) + 1.6
      const s = i * 19 + Math.cos(1.81 * i) * 4
      const strength = (0.79 + 0.16 * Math.sin(0.68 * time + i)) * (1 - 0.56 * r.night - 0.31 * storm)
      shafts.put(x, 7, -s, 0.59 * Math.sin(i * 4.1), low ? 14 : 17, 35, strength * (low ? 0.29 : 0.23))
      const sliver = x > 0 ? -1 : 1
      shafts.put(x + sliver * 7.56, 6, -s - 3, -0.34 + 0.19 * Math.cos(i), 3.55, 31, strength * 0.24)
      if (!low) {
        shafts.put(x - sliver * 8.5, 7.5, -s - 6, -0.24, 5, 36, strength * 0.18)
      }
    }
  }

  frame(low: boolean) {
    const { r } = this
    const storm = stormStrength(r),
      rain = rainStrength(r)
    const intensity = Math.max(storm, rain)
    const shelter = r.world.id === 'ocean' ? ease(clamp((r.vertical - 0.42) * 3, 0, 1)) : 0
    const exposure = 1 - 0.66 * Math.max(shelter, ease(clamp(r.cover, 0, 1)))
    wildSigns(this.pools, r, intensity, this.land)
    this.gradients(low, intensity)
    this.atmosphere(low, storm, rain, exposure)
    if (!r.planes) this.hoofprints(low, rain)
  }
}
