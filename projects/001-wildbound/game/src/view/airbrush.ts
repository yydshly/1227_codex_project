import * as T from 'three'
import { mix, ease, random } from '../core/math'
import type { PoolSet } from './pool'

// A small tile of smooth, independent noise bands. Generated once, so the same
// painterly edges work in a browser or a mini-game with no Canvas2D readback.
let grain: Uint8Array | undefined
function paintGrain() {
  if (grain) return grain
  const side = 128
  const data = new Uint8Array(side * side * 4)
  const rng = random(731854)
  for (let c = 0; c < 4; ++c) {
    const n = 8 << c
    const cells = new Uint8Array(n * n)
    for (let j = 0; j < cells.length; ++j) cells[j] = Math.floor(256 * rng())
    const sample = (x: number, y: number) => cells[(y % n) * n + (x % n)]
    for (let j = 0; j < side; ++j) {
      const y = (j * n) / side,
        iy = Math.floor(y),
        dy = ease(y - iy)
      for (let i = 0; i < side; ++i) {
        const x = (i * n) / side,
          ix = Math.floor(x),
          dx = ease(x - ix)
        data[4 * (side * j + i) + c] = mix(
          mix(sample(ix, iy), sample(ix + 1, iy), dx),
          mix(sample(ix, iy + 1), sample(ix + 1, iy + 1), dx),
          dy
        )
      }
    }
  }
  grain = data
  return data
}

const sharedGrain = new WeakMap<PoolSet, T.DataTexture>()
function texture(p: PoolSet, owner: T.Material) {
  const existing = sharedGrain.get(p)
  if (existing) return existing
  const tile = new T.DataTexture(paintGrain(), 128, 128, T.RGBAFormat)
  tile.generateMipmaps = true
  tile.minFilter = T.LinearMipmapLinearFilter
  tile.magFilter = T.LinearFilter
  tile.wrapS = tile.wrapT = T.RepeatWrapping
  tile.needsUpdate = true
  sharedGrain.set(p, tile)
  owner.addEventListener('dispose', () => {
    tile.dispose()
    sharedGrain.delete(p)
  })
  return tile
}

type Layer = 'sprite' | 'upright' | 'horizontal' | 'gate' | 'beam'

// put(x,y,z,roll,width,height,opacity). Gate faces Z, upright billboards around Y.
export function brush(
  p: PoolSet,
  id: string,
  capacity: number,
  fragment: string,
  options: {
    layer?: Layer
    weather?: { clock: T.IUniform<number>; storm: T.IUniform<number> }
    order?: number
    additive?: boolean
    noise?: boolean
    near?: number
    far?: number
  } = {}
) {
  const { layer = 'sprite', order = 4, additive = false, noise = false, near = 1, far = 70 } = options
  const vertex =
    layer === 'sprite'
      ? `vec2 rotXY=vec2(dx.x,-dx.z)/max(scale.x,.0001);
       vec2 s=position.xy*scale;
       view.xy+=mat2(rotXY.x,rotXY.y,-rotXY.y,rotXY.x)*s;`
      : layer === 'upright'
        ? `vec3 right=vec3(viewMatrix[0][0],0.,viewMatrix[2][0]);
         view.xyz+=mat3(viewMatrix)*(right*position.x*scale.x+vec3(0.,position.y*scale.y,0.));`
        : layer === 'horizontal'
          ? `view.xyz+=mat3(viewMatrix)*(dx*position.x+vec3(-dx.z,0.,dx.x)*(position.y*scale.y/max(scale.x,.0001)));`
          : layer === 'beam'
            ? `float u=position.y+.5;
             vec3 offset=vec3(position.x*scale.x*mix(1.32,.63,u),position.y*scale.y,0.);
             offset.x+=offset.y*(.35+.32*dx.z/scale.x);
             view.xyz+=mat3(viewMatrix)*offset;`
            : `view.xyz+=mat3(viewMatrix)*(dx*position.x+dy*position.y);`
  const m = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: T.DoubleSide,
    blending: additive ? T.AdditiveBlending : T.NormalBlending,
    uniforms: {
      clock: p.light.clock,
      moon: p.light.moon,
      mist: p.light.mist,
      horizon: p.light.horizon,
      ...options.weather,
    },
    vertexShader: `
    varying vec2 q;
    varying float amount,salt,depth;
    uniform vec2 horizon;
    void main(){
      vec3 dx=instanceMatrix[0].xyz,dy=instanceMatrix[1].xyz;
      vec2 scale=vec2(length(dx),length(dy));
      vec4 center=instanceMatrix[3];
      vec4 view=viewMatrix*center;
      q=position.xy*2.;
      salt=${layer === 'sprite' ? '.16' : '1.73'}*dx.z/max(scale.x,.0001)+.021*center.z;
      ${vertex}
      depth=-view.z;
      float h=min(${far.toFixed(2)},horizon.y);
      amount=length(instanceMatrix[2].xyz)*smoothstep(${near.toFixed(2)},${(near + 1.7).toFixed(2)},depth)*(1.-smoothstep(h*.65,h,depth));
      gl_Position=projectionMatrix*view;
    }`,
    fragmentShader: `
      varying vec2 q;
      varying float amount,salt,depth;
      uniform float clock,moon;
      ${options.weather ? 'uniform float storm;' : ''}
      uniform vec3 mist;
      ${noise ? 'uniform sampler2D grain;' : ''}
      void main(){
        vec3 ink;
        float opacity;
        ${fragment}
        gl_FragColor=vec4(ink,clamp(amount*opacity,0.,1.));
        #include <colorspace_fragment>
      }`,
  })
  m.forceSinglePass = true
  if (noise) m.uniforms.grain = { value: texture(p, m) }
  const batch = p.add(id, new T.PlaneGeometry(), capacity, m)
  batch.mesh.renderOrder = order
  return batch
}
