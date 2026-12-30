import * as T from 'three'
import type { Run } from '../core/run'
import type { Trace } from '../core/story'
import { species } from '../data'
import { Shape, tone, type V } from './shape'
import type { PoolSet } from './pool'
import type { Land } from './land'
import { vane } from './plumage'
import { tuft } from './anatomy'
import { buildAnimal } from './animals'

// The old trail is deliberately independent of the wet footprints left by
// today's herd. Each step has an eroded lip, a pit and individual toe pads.
function impression(id: string) {
  const b = new Shape()
  const ice = id === 'musk'
  const pit = ice ? '#5e7e9e' : '#9c5d3a',
    rim = ice ? '#d0efff' : '#e5a966'
  function pad(x: number, z: number, w: number, h: number, bend = 0) {
    const n = 17
    const rings = [
      [1, 0.001],
      [0.885, 0.046],
      [0.752, 0.019],
      [0.4, 0.009],
    ]
    b.rings(
      rings.map(([f, y]) =>
        Array.from({ length: n }, (_, i): V => {
          const a = (i * 2 * Math.PI) / n,
            length = f * (1 + 0.061 * Math.sin(3 * a) + 0.043 * Math.sin(7 * a))
          return [
            x + w * length * Math.cos(a) + bend * length * Math.sin(a),
            y * (0.87 + 0.23 * Math.sin(a * 3)),
            z + h * length * Math.sin(a),
          ]
        })
      ),
      (j, i) =>
        tone(j === 0 ? rim : j === 1 ? pit : ice ? '#718eaf' : '#905335', 0.83 + 0.148 * Math.cos(i * 1.71)),
      false
    )
    b.orb([x, 0.008, z], [w * 0.563, 0.009, h * 0.563], pit, 9, 3)
  }
  if (ice)
    for (const k of [-1, 1]) {
      pad(k * 0.159, 0.02, 0.138, 0.351, k * 0.063)
      pad(k * 0.142, -0.312, 0.072, 0.074)
    }
  else {
    const horn = id === 'trike'
    pad(0, -0.03, 0.436, 0.38)
    for (let i = -1; i <= 1; i++)
      pad(0.249 * i, 0.341 - 0.077 * Math.abs(i), 0.11, horn ? 0.23 : 0.107, 0.023 * i)
  }
  return b
}

function willow() {
  const b = new Shape()
  for (let i = -2; i <= 2; i++) {
    const x = i * 0.372,
      z = 0.364 * Math.sin(i * 1.617),
      y = 1.473 - 0.132 * Math.abs(i)
    const knot: V = [x * 0.77, y * 0.61, z * 0.4]
    b.rod([0, -0.12, 0], knot, 0.073, 0.033, '#6d4a46')
    b.rod(knot, [x, y, z], 0.04, 0.007, '#946859')
    for (let j = 0; j < 7; j++) {
      const s = j % 2 === 0 ? 1 : -1,
        f = j / 7
      const start: V = [x * (0.77 + 0.23 * f), y * (0.61 + 0.39 * f), z * (0.4 + 0.6 * f)]
      b.rod(start, [start[0] + s * 0.182, start[1] + 0.117, start[2] + 0.097], 0.023, 0.003, '#8e6957', 4)
      b.leaf(start, [start[0] + s * 0.25, start[1] + 0.189, start[2] + 0.1], 0.081, '#a3b6aa')
    }
    if (i === 1 || i === -2)
      for (let j = 0; j < 14; j++) {
        const u = (j - 7) * 0.024
        tuft(
          b,
          [knot[0] + u, knot[1] + 0.14, knot[2]],
          [knot[0] + u + 0.08, knot[1] - 0.193 - 0.227 * Math.cos(j * 0.947), knot[2] - 0.162],
          [0.061, 0.02, 0],
          j % 3 === 0 ? '#bb9678' : '#ffe5c4',
          [0, 0.01, -0.044]
        )
      }
  }
  return b
}

function feather() {
  const b = new Shape()
  for (let i = 0; i < 12; i++) {
    const f = i / 12,
      span = 0.064 + 0.204 * Math.sin(f * 2.92)
    for (const side of [-1, 1])
      vane(
        b,
        [0.07 * f, 0.01, -0.43 + f],
        [span * side + 0.093 * f, 0.02 + 0.082 * f, -0.254 + 0.95 * f],
        0.067,
        i > 8 ? '#cf8842' : i === 8 ? '#7a422e' : '#fff0c4',
        -0.016 * side,
        0.018
      )
  }
  b.rod([0, 0.029, -0.73], [0.072, 0.089, 0.614], 0.014, 0.005, '#fff3d6', 5)
  return b
}

// A single translucent outline follows the exact mesh, including the
// broken tusk. The snow needs a cool core so it can hold a warm edge.
function silhouette(id: string) {
  const snow = id === 'musk'
  const mat = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: snow ? T.NormalBlending : T.AdditiveBlending,
    uniforms: { strength: { value: 0 }, time: { value: 0 } },
    vertexShader: `
      varying float edge;
      varying vec3 local;
      uniform float time;
      void main(){
        vec3 v=position;
        v.y+=.022*sin(time*2.+v.z*2.);
        vec4 eye=modelViewMatrix*vec4(v,1.);
        local=position;
        edge=1.-abs(dot(normalize(normalMatrix*normal),normalize(eye.xyz)));
        gl_Position=projectionMatrix*eye;
      }`,
    fragmentShader: `
      varying float edge;
      varying vec3 local;
      uniform float strength,time;
      void main(){
        float glow=smoothstep(.71,.992,sin(local.z*4.+local.y*6.-time*1.4));
        float a=.125+.54*edge*edge+.121*glow;
        ${
          snow
            ? 'gl_FragColor=vec4(mix(vec3(.08,.112,.21),vec3(1.,.65,.292),edge*edge),(.19+a)*strength);'
            : 'gl_FragColor=vec4(1.,.76,.327,a*strength);'
        }
        #include <colorspace_fragment>
      }`,
  })
  return new T.Mesh(buildAnimal(species[id], false, false, true), mat)
}

export class MemoryTrail {
  private echo?: ReturnType<typeof silhouette>
  constructor(
    readonly r: Run,
    readonly land: Land,
    readonly pools: PoolSet
  ) {}
  clear() {
    if (this.echo) this.echo.visible = false
  }
  dispose() {
    this.echo?.geometry.dispose()
    this.echo?.material.dispose()
    this.echo?.removeFromParent()
  }
  recall(
    trace: Trace,
    x: number,
    y: number,
    s: number,
    scale: number,
    angle: number,
    time: number,
    strength: number
  ) {
    if (!this.echo) {
      this.echo = silhouette(trace.type)
      this.pools.scene.add(this.echo)
    }
    const a = this.echo
    a.visible = strength > 0.001
    a.position.set(x, y, -s)
    a.rotation.y = angle
    a.scale.setScalar(scale)
    a.material.uniforms.strength.value = strength
    a.material.uniforms.time.value = time
  }
  path(trace: Trace, seconds: number, close = false) {
    const { r, pools: p, land } = this
    const at = trace.at * r.path.length,
      side = trace.side
    if (Math.abs(r.s - at) > 62 && !close) return
    const sky = r.world.id === 'sky'
    const stamp =
      p.all.get('elder-print') ??
      p.add(
        'elder-print',
        sky ? feather() : r.planes ? new T.SphereGeometry(0.124, 9, 6) : impression(trace.type),
        90,
        sky
          ? p.matte
          : r.planes
            ? new T.MeshBasicMaterial({
                color: '#91e2e7',
                transparent: true,
                opacity: 0.49,
                depthWrite: false,
              })
            : p.matte
      )
    const glint =
      p.all.get('elder-grain') ??
      p.add(
        'elder-grain',
        new T.OctahedronGeometry(1),
        180,
        new T.MeshBasicMaterial({ color: '#ffdf8a', transparent: true, opacity: 0.91, depthWrite: false })
      )
    const start = close ? r.s : at
    if (r.world.id === 'tundra') {
      const tree = p.all.get('elder-willow') ?? p.add('elder-willow', willow(), 3)
      for (let i = -1; i <= 1; i++) {
        if (close && i !== 0) continue
        const x = side * (4.71 + 1.521 * i),
          s = start - 12 * i + 1.4
        tree.put(x, land.surface(x, s), -s, 0.193 * i, 1.26)
      }
    }
    for (let j = -9; j <= 15; j++) {
      if (close && j > (r.planes ? 1 : 2)) continue
      const shoe = j % 2 === 0 ? 1 : -1
      const s = start + j * 1.372
      const x = side * (3.42 + 0.816 * Math.sin(j * 0.341)) + shoe * 0.486
      const turn = side * 0.21 * Math.cos(j * 0.341) + shoe * 0.143
      const grain = 0.86 + 0.094 * Math.cos(j * 1.45)
      let y: number
      if (r.planes) {
        y = r.y + 0.764 * Math.cos(j * 0.819) + 0.161 * Math.sin(seconds * 1.553 - j)
        if (sky) {
          if (j % 3 === 0)
            stamp.put(
              x,
              y,
              -s,
              turn + seconds * 0.298 + j,
              grain,
              grain,
              grain,
              0.465 * Math.sin(seconds + j) + 0.36,
              0.673
            )
        } else
          for (let k = 0; k < 4; k++) {
            const f = (k + 0.214 * seconds) % 4
            const rad = grain * (0.362 + 0.419 * Math.sin(f * 0.7854))
            const bx = x + 0.369 * Math.sin(j * 2.61 + f * 1.31),
              by = y + f * 0.416 - 0.57
            stamp.put(bx, by, -s, turn, rad, rad * 0.95, rad)
            glint.put(bx - 0.057 * rad, by + 0.062 * rad, -s + 0.089 * rad, turn, 0.024, 0.022, 0.019)
          }
      } else {
        y = land.surface(x, s)
        if (y < -0.186) continue
        const roll = land.surface(x + 0.5, s) - land.surface(x - 0.5, s)
        const pitch = land.surface(x, s + 0.5) - land.surface(x, s - 0.5)
        stamp.put(x, y + 0.022, -s, Math.PI - turn, grain, grain, grain, -roll, -pitch)
      }
      if (j % 3 === 1 && !close) continue
      for (let k = 0; k < 3; k++) {
        const f = (((seconds * 0.32 + k * 0.381 + j * 0.162) % 1) + 1) % 1
        const d = 0.044 * Math.sin(f * Math.PI)
        glint.put(
          x + 0.34 * Math.sin(k + j * 1.9 + seconds * 0.513),
          y + 0.058 + f * 1.092,
          -s + 0.321 * Math.cos(f * 2 + j),
          j,
          d,
          d * 1.961,
          d
        )
      }
    }
  }
}
