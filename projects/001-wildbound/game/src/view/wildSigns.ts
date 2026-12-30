import * as T from 'three'
import type { Run } from '../core/run'
import { clamp, ease } from '../core/math'
import type { PoolSet } from './pool'
import { Shape, type V } from './shape'
import { brush } from './airbrush'
import type { Land } from './land'
import { WATER_LINE } from './river'

// The far flock needs a readable wing silhouette even at a few pixels.
// Curved elbows and flexible tips beat out of phase with the shoulder.
function migratoryBirds(p: PoolSet, ancient: boolean) {
  const b = new Shape()
  const ink = '#44253a'
  if (ancient) b.face([0, 0, 0.32], [0, 0.25, 0.09], [0, 0.13, 0.4], ink)
  b.face([0, 0.028, ancient ? 0.78 : 0.53], [0, 0.14, 0.015], [0, -0.081, -0.45], ink)
  b.face([-0.15, 0.036, -0.51], [0.15, 0.036, -0.51], [0, 0.01, 0.14], ink)
  for (const side of [-1, 1]) {
    const elbow: V = [0.52 * side, 0.23, 0.053]
    const back: V = [0.49 * side, 0.121, -0.24]
    const tip: V = [1.13 * side, 0.19, -0.22]
    b.quad([0, -0.023, -0.19], [0, 0.041, 0.19], elbow, back, ink)
    b.face(elbow, tip, back, ink)
    if (!ancient) b.face(back, [1.045 * side, 0.142, -0.314], [0.62 * side, 0.16, -0.052], ink)
  }
  const m = new T.ShaderMaterial({
    uniforms: { clock: p.light.clock, moon: p.light.moon, horizon: p.light.horizon, mist: p.light.mist },
    transparent: true,
    depthWrite: false,
    side: T.DoubleSide,
    vertexShader: `
      varying float alpha,fade;
      uniform float clock;
      uniform vec2 horizon;
      void main(){
        vec3 v=position;
        float phase=clock*5.3+instanceMatrix[3].z*2.37+sin(instanceMatrix[3].x*.5);
        float distal=abs(v.x);
        v.y+=sin(phase-.94*distal)*distal*.39;
        v.x*=1.-abs(sin(phase))*distal*.14;
        vec4 eye=modelViewMatrix*instanceMatrix*vec4(v,1.);
        float d=-eye.z;
        alpha=smoothstep(14.,27.,d)*(1.-smoothstep(horizon.y*.48,horizon.y*.9,d));
        fade=smoothstep(21.,98.,d);
        gl_Position=projectionMatrix*eye;
      }`,
    fragmentShader: `
      varying float alpha,fade;
      uniform vec3 mist;
      uniform float moon;
      void main(){
        vec3 silhouette=mix(vec3(.059,.025,.064),vec3(.015,.017,.031),moon);
        gl_FragColor=vec4(mix(silhouette,mist,fade*.31),alpha*.93);
        #include <colorspace_fragment>
      }`,
  })
  m.forceSinglePass = true
  p.add('flyover', b, 96, m).mesh.renderOrder = 1
}

function formations(p: PoolSet, r: Run) {
  const t = r.elapsed
  const birds = p.get('flyover')
  const from = Math.floor(r.s / 34)
  const sky = r.world.id === 'sky'
  const scale = 1 - r.night * 0.5
  const mobile = p.compact
  for (let i = from - 1; i <= from + 3; i++) {
    const phase = t * 0.183 + i * 2.69 + 0.63
    const side = i % 2 ? 1 : -1
    const cx = side * 17.2 * Math.sin(phase)
    const cy = 8.45 + 1.56 * Math.cos(i * 2.14) + 0.48 * Math.sin(phase) + (sky ? 1.3 : 0)
    const cz = -34 * i - 11 + Math.cos(phase) * 2.67
    const count = 6 + Math.abs((i * 17) % 5)
    for (let j = 0; j < count; j++) {
      const row = (j + 1) >> 1
      const off = j % 2 ? row : -row
      const a = i * 5.8 + j * 41.17
      const x = cx + off * 2.09 - side * row * 0.44 + 0.38 * Math.cos(a + phase)
      const y = cy + Math.sin(a * 7.93 + t) * 0.31 + off * 0.26
      const z = cz + row * 1.55 + 0.35 * Math.sin(a * 3.21)
      const yaw = side * (0.58 + 0.26 * Math.sin(a * 13.18) + 0.28 * Math.cos(phase))
      birds.put(x, y, z, yaw, (0.51 + 0.083 * Math.sin(a * 2.64) + 0.13 * Math.cos(phase + i)) * scale)
    }
    if (mobile && i >= from + 2) break
  }
  // The opening shot looks back down the trail before following the herd.
  if (r.s < 21) {
    for (let j = 0; j < 9; ++j) {
      const row = (j + 1) >> 1
      const off = j % 2 ? row : -row
      birds.put(
        20 + 3.2 * t + off * 1.47,
        8.4 + off * 0.39 + 0.22 * Math.sin(j * 4.21 + t),
        37 - row * 1.81,
        -0.72,
        0.56 + 0.09 * Math.sin(j * 3.79)
      )
      if (j < 6)
        birds.put(
          43 + off * 2.07 - 3.8 * t,
          8.81 - off * 0.41,
          24 + row * 1.66,
          0.62,
          0.39 + 0.06 * Math.sin(j * 5.37)
        )
    }
  }
}

const glimmer = `
  float d=dot(q,q);
  float core=1.-smoothstep(.004,.039,d);
  float flare=(1.-smoothstep(.004,.23,d));
  float haze=1.-smoothstep(.0,1.,d);
  opacity=core+.45*flare*flare+.19*haze*haze;
`

export function setupWildSigns(p: PoolSet, r: Run) {
  const w = r.world.id
  if (w !== 'ocean') migratoryBirds(p, w === 'ancient')
  if (w !== 'sky' && w !== 'tundra') {
    const glow =
      w === 'ocean' ? 'vec3(.013,.79,.98)' : w === 'savanna' ? 'vec3(.61,.92,.056)' : 'vec3(.13,.88,.64)'
    brush(p, 'swarm', 160, glimmer + `ink=mix(${glow},vec3(1.,1.,.74),.7*core);`, {
      order: 6,
      additive: true,
      far: 47,
      near: 2.8,
    })
  }
}

// A flock lifts from the predator's actual location before its attack starts.
// Use the original position as a fixed launch point once the hunter gives chase.
function scatter(p: PoolSet, r: Run, land?: Land) {
  if (r.state === 'won' || r.state === 'lost') return
  const ocean = r.world.id === 'ocean'
  const shoal = p.get(ocean ? 'minnow' : 'flyover')
  const count = ocean ? (p.compact ? 14 : 23) : p.compact ? 5 : 8
  let groups = 0
  for (const item of r.active) {
    if (item.used || (item.kind !== 'hunter' && item.kind !== 'ambush')) continue
    const ahead = item.originS - r.s
    const start = Math.min(r.sight, item.kind === 'ambush' ? 23 : item.prey ? 42 : 35)
    const f = (start - ahead) / (item.kind === 'ambush' ? 15 : 18)
    if (f <= 0 || f >= 1) continue
    if (++groups > 3) break
    const x0 = item.originX,
      s0 = item.originS
    const y0 = r.planes ? item.y * 3.4 : Math.max(WATER_LINE, land?.height(x0, s0) ?? 0)
    const direction = x0 > 0 ? 1 : -1
    if (!r.planes && y0 === WATER_LINE && r.world.id !== 'tundra') {
      const size = 1.5 + 5 * f
      p.get('hoofWave').put(x0, WATER_LINE + 0.044, -s0, item.i, size, size * 0.78, Math.sin(f * Math.PI))
    }
    if (!r.planes && y0 > WATER_LINE) {
      p.get('hoofCloud').put(
        x0,
        y0 + 0.38 + f * 0.46,
        -s0,
        item.i * 0.049,
        2.6 + 5 * f,
        1.2 + f * 1.3,
        0.38 * Math.sin(f * Math.PI)
      )
    }
    for (let i = 0; i < count; i++) {
      const seed = i * 2.395 + item.i * 4.153
      const side = i % 3 ? direction : -direction
      const t = clamp((f - 0.073 * (1 + Math.sin(seed))) * 1.17, 0, 1)
      if (t <= 0 || t >= 1) continue
      const takeoff = ease(Math.min(1, t * 6)) * (1 - ease(clamp((t - 0.64) / 0.36, 0, 1)))
      const radius = (ocean ? 1.04 : 0.63) * (0.87 + 0.19 * Math.cos(seed * 1.34)) * takeoff
      const x =
        x0 + side * (0.75 + (0.52 + 1.23 * t) * Math.sin(seed) + t * (6.25 + 1.7 * Math.cos(seed * 3.5)))
      const z = -s0 + (1.5 + t) * Math.cos(seed * 1.19) - 1.2 * t
      if (ocean) {
        const y = y0 + (1.29 + t * 3.12) * Math.cos(seed * 3.48)
        const yaw = side * (1.72 + 0.31 * Math.sin(17 * t + seed))
        shoal.put(x, y, z, yaw, radius, radius, radius, 0, -0.43 * Math.cos(seed * 3.48))
        p.get('lumen').put(
          x - side * radius * 0.33,
          y,
          z + 0.04,
          side * 0.29 * Math.cos(seed * 3.48),
          radius * 1.64,
          radius * 0.42,
          takeoff * 0.65
        )
        if (i % 3 === 0)
          p.get('bubble').put(x - side * 0.56, y + 0.47 * t, z, 0, radius * 0.29, radius * 0.32, 0.84)
      } else {
        const y = y0 + 0.48 + (5.56 + 1.52 * Math.sin(seed * 0.64)) * t + 0.94 * Math.sin(t * Math.PI)
        const yaw = side * (1.04 + 0.28 * Math.sin(seed + 3 * t))
        shoal.put(x, y, z, yaw, radius, radius, radius, side * 0.21 * Math.cos(seed + 7 * t), -0.47 * (1 - t))
      }
    }
  }
}

export function wildSigns(p: PoolSet, r: Run, intensity: number, land?: Land) {
  const w = r.world.id
  if (w !== 'ocean' && w !== 'ancient') formations(p, r)
  scatter(p, r, land)
  const dark = ease(clamp((r.night - 0.22) / 0.69, 0, 1)) * (1 - 0.89 * intensity)
  const swarm = p.all.get('swarm')
  if (dark < 0.01 || !swarm) return
  const ocean = w === 'ocean'
  const t = r.elapsed
  const from = Math.floor(r.s / 6)
  for (let g = from - 3; g <= from + 7; g++) {
    const leader = 6 * g + 1.6 * Math.sin(g * 12.39)
    const side = g % 2 ? -1 : 1
    const cx = side * ((ocean ? 9.4 : 7.8) + 3.2 * Math.cos(g * 1.38) + 0.76 * Math.cos(t * 0.71 + g))
    const count = p.compact ? 7 : 13
    for (let i = 0; i < count; i++) {
      const phase = g * 4.153 + i * 13.89
      const x = cx + 2.34 * Math.sin(phase) + 0.84 * Math.cos(t + phase * 1.72)
      const y =
        (ocean ? -0.37 : 1.38) +
        (ocean ? 2.97 : 0.66) * Math.cos(phase * 3.13) +
        0.43 * Math.sin(t * 1.19 + phase)
      const z = -leader + 3.2 * Math.cos(phase * 3.74) + 0.66 * Math.sin(t * 1.41 + phase)
      const pulse = 0.47 + 0.48 * Math.cos(t * (1.51 + 0.39 * Math.cos(phase)) + phase * 1.7)
      const size = 0.4 + 0.24 * Math.cos(phase * 1.39) + 0.21 * pulse
      swarm.put(x, y, z, 0, size, size, dark * (0.19 + 0.81 * pulse))
    }
  }
}
