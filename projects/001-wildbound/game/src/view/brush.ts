import * as T from 'three'
import { clamp, ease, mix, random } from '../core/math'

// Periodic paper grain shared by the terrain and rivers. The four bands give
// broad washes, broken brush edges, fine splatter and cellular ridges. Generate
// at load time to keep these materials independent of the DOM and image decoders.
const size = 256

// Sparse, expanding wavelets anchored to a jittered world grid. Short range
// and a blended edge avoid bright subpixel rings at the horizon.
export const rainRipples = `
  uniform vec4 weather;
  float rainWave(vec2 xz,float time,float dist){
    if(weather.y*weather.w<.01||dist>=28.)return 0.;
    vec2 uv=xz*1.29;
    vec2 cell=floor(uv);
    vec3 seed=fract(vec3(cell.xyx)*vec3(.1031,.1030,.0973));
    seed+=dot(seed,seed.yxz+33.33);
    vec3 roll=fract((seed.xxy+seed.yxx)*seed.zyx);
    vec2 p=fract(uv)-.5+(roll.xy-.5)*.41;
    float age=fract(roll.z+time*(.97+.71*roll.y));
    float wave=abs(length(p)-(.035+.25*age));
    float foam=1.-smoothstep(.013,.038+.001*dist,wave);
    return foam*(1.-age)*(1.-smoothstep(11.,28.,dist))*weather.w*weather.y;
  }
`
let tile: Uint8Array | undefined
function paper() {
  const rng = random(9171)
  const fields = [8, 16, 32, 64, 128].map((n) => {
    const values = Float32Array.from({ length: n * n }, () => rng())
    const at = (x: number, y: number) => values[(x & (n - 1)) + (y & (n - 1)) * n]
    return (x: number, y: number) => {
      const u = (x * n) / size,
        v = (y * n) / size
      const i = Math.floor(u),
        j = Math.floor(v)
      return mix(
        mix(at(i, j), at(i + 1, j), ease(u - i)),
        mix(at(i, j + 1), at(i + 1, j + 1), ease(u - i)),
        ease(v - j)
      )
    }
  })
  const grid = 9
  const points = Float32Array.from({ length: grid * grid * 2 }, () => 0.18 + 0.64 * rng())
  const pixels = new Uint8Array(4 * size * size)
  let k = 0
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const a = fields[0](x, y),
        b = fields[1](x, y),
        c = fields[2](x, y),
        d = fields[3](x, y)
      const fiber = fields[4](x, y)
      pixels[k++] = 255 * clamp(0.84 * a + 0.42 * b + 0.22 * c + 0.1 * d - 0.29, 0, 1)
      pixels[k++] = 255 * clamp(0.34 * b + 0.72 * c + 0.46 * d + 0.22 * fiber - 0.37, 0, 1)
      pixels[k++] = 255 * (0.74 * rng() + 0.26 * fiber)
      const u = (x * grid) / size,
        v = (y * grid) / size
      const ia = Math.floor(u),
        ib = Math.floor(v)
      let first = 5,
        second = 5
      for (let j = ib - 1; j <= ib + 1; j++)
        for (let i = ia - 1; i <= ia + 1; i++) {
          const l = 2 * (((i + grid) % grid) + grid * ((j + grid) % grid))
          const dx = i + points[l] - u,
            dy = j + points[l + 1] - v
          const d2 = dx * dx + dy * dy
          if (d2 < first) {
            second = first
            first = d2
          } else if (d2 < second) second = d2
        }
      pixels[k++] = 255 * Math.min(1, second - first)
    }
  return pixels
}
export function paperTexture() {
  const out = new T.DataTexture((tile ??= paper()), size, size)
  out.magFilter = T.LinearFilter
  out.minFilter = T.LinearMipMapLinearFilter
  out.generateMipmaps = true
  out.wrapS = out.wrapT = T.RepeatWrapping
  out.needsUpdate = true
  return out
}

// Use a quadratic spline over the neighbouring depth texels. The weights
// follow the projected coordinates as the herd passes, without stair steps.
export const shadeGround = `
  varying vec4 vShadow;
  uniform sampler2D occlusion;
  uniform float castAmount;
  uniform vec2 castTexel;
  float tap(vec2 uv, float z){return step(texture2D(occlusion,uv).x,z);}
  vec3 spline(float f){
    return vec3(.5*(.5-f)*(.5-f),.75-f*f,.5*(.5+f)*(.5+f));
  }
  float shadow() {
    vec3 s=vShadow.xyz*.5+.5;
    if(castAmount<=.0 || s.x<=.0 || s.x>=1. || s.y<=.0 || s.y>=1. || s.z>1.)return 0.;
    vec2 d=max(castTexel,vec2(.00048));
    vec2 f=fract(s.xy/d)-.5,o=s.xy-f*d;
    vec3 u=spline(f.x),v=spline(f.y);
    float z=s.z-.00078;
    float a=dot(u,vec3(tap(o-d,z),tap(o-d.yy*vec2(0.,1.),z),tap(o+vec2(d.x,-d.y),z)));
    float b=dot(u,vec3(tap(o-vec2(d.x,0.),z),tap(o,z),tap(o+vec2(d.x,0.),z)));
    float c=dot(u,vec3(tap(o+vec2(-d.x,d.y),z),tap(o+vec2(0.,d.y),z),tap(o+d,z)));
    return dot(vec3(a,b,c),v)*castAmount*clamp((.5-max(abs(s.x-.5),abs(s.y-.5)))*10.,0.,1.);
  }`
