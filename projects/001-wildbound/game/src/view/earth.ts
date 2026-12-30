import * as T from 'three'
import type { Run } from '../core/run'
import type { Light } from './pool'
import { clamp, ease } from '../core/math'
import { shadeGround, rainRipples } from './brush'

export const trail = (s: number) => 4.6 * Math.sin(s * 0.039) + 2.85 * Math.sin(s * 0.082 + 0.6)
export const season = (s: number, length: number) => ease(clamp((s / length - 0.82) * 7, 0, 1))
export function prairie(x: number, s: number) {
  return clamp(
    0.46 +
      0.18 * Math.sin(0.33 * x + 0.08 * s) +
      0.11 * Math.cos(0.93 * x - 0.21 * s) +
      0.21 * Math.cos(0.31 * s + 0.17 * x) +
      0.11 * Math.sin(1.21 * x + 1.42 * s),
    0,
    1
  )
}
const gradient = (a: string, b: string, c: string, d: string) => [a, b, c, d].map((col) => new T.Color(col))
const soil = {
  savanna: gradient('#813932', '#c75c23', '#e3983c', '#ffbf61'),
  ancient: gradient('#183539', '#375d38', '#789035', '#c4b25d'),
  sky: gradient('#34345c', '#64507a', '#ad675f', '#e89152'),
  ocean: gradient('#102748', '#154573', '#267684', '#4dced0'),
  tundra: gradient('#33496e', '#648ebd', '#a9d5f8', '#ffe0c9'),
}

export function earthMaterial(r: Run, l: Light, paper: T.Texture, weather: T.Vector4) {
  const w = r.world.id
  const rock = new T.Color(r.world.palette.rock)
  const [shade, soilA, soilB, dust] = soil[w]
  return new T.ShaderMaterial({
    // In a reverse shot the distant end of the streamed seabed meets the
    // underwater dome. Dissolve that edge into open water before the cut.
    transparent: w === 'ocean',
    uniforms: {
      ...l,
      paper: { value: paper },
      weather: { value: weather },
      shade: { value: shade },
      soilA: { value: soilA },
      soilB: { value: soilB },
      dust: { value: dust },
      rock: { value: rock },
    },
    vertexShader: `
    attribute vec4 variations;
    uniform mat4 shadowMatrix;
    uniform vec3 sun;
    varying vec4 vShadow;
    varying vec4 strata;
    varying vec4 positionWorld;
    varying float light;
    void main(){
      vec4 pos=modelMatrix*vec4(position,1.);
      vec4 eye=viewMatrix*pos;
      vShadow=shadowMatrix*pos;
      positionWorld=vec4(pos.xyz,-eye.z);
      strata=variations;
      light=clamp(.54+dot(normal,sun)*.71,.14,1.17);
      gl_Position=projectionMatrix*eye;
    }`,
    fragmentShader: `
    ${shadeGround}
    ${rainRipples}
    varying vec4 positionWorld;
    varying vec4 strata;
    varying float light;
    uniform vec3 shade,soilA,soilB,dust,rock;
    uniform vec3 tint,fill,mist,sun;
    uniform vec2 horizon;
    uniform sampler2D paper;
    uniform float clock,moon;
    void main() {
      vec2 xz=positionWorld.xz;
      float depth=positionWorld.w;
      float lane=strata.x;
      float patchiness=strata.y;
      float wet=strata.z;
      float lush=strata.w;
      vec4 wash=texture2D(paper,xz*vec2(.018,.028));
      vec4 strokes=texture2D(paper,xz*vec2(.067,.17)+vec2(.07*wash.r,.027*wash.g));
      vec4 grain=texture2D(paper,xz*vec2(.18,.34)+strokes.rg*.021);
      float bank=smoothstep(13.,25.,abs(xz.x));
      float sand=1.-smoothstep(1.34,4.75,abs(lane)+(wash.g-.5)*3.+strokes.g-.5);
      float value=.24*patchiness+.37*wash.r+.18*wash.g+.16*strokes.r+.05*strokes.g;
      float edge=smoothstep(0.,1.,min(1.,bank+.037*positionWorld.y));
      float brush=grain.g-.5+strokes.g*.32-.16;
      float fringe=smoothstep(.55,.7,strokes.r)*smoothstep(.53,.82,grain.g);
      vec3 col=mix(soilA,soilB,smoothstep(.19,.65,value));
      col=mix(col,dust,smoothstep(.50,.75,value)*.74);
      col=mix(col,shade,smoothstep(.58,.83,1.-value)*.83);
      ${
        w === 'sky'
          ? `
        float river=abs(lane+sin(-xz.y*.175)*2.26+(wash.g-.5)*1.4);
        vec3 autumn=mix(vec3(.92,.216,.045),vec3(.94,.48,.085),wash.r);
        col=mix(col,autumn,smoothstep(.44,.66,wash.g));
        col=mix(col,vec3(.071,.149,.202),smoothstep(.59,.71,strokes.r));
        col=mix(col,vec3(.083,.078,.212),edge*.87);
        vec3 stream=mix(vec3(.2,.51,.67),vec3(1.,.75,.32),wash.r*.95);
        stream+=dust*1.2*smoothstep(.43,.76,grain.g)*strokes.r;
        col=mix(col,stream,1.-smoothstep(3.57,4.1,river));
        col+=vec3(.92,.7,.54)*(.4+.47*wash.g)*(1.-smoothstep(.04,.68,abs(river-3.77)));
        col=mix(col,mist,.29-.14*bank);
        col*=mix(vec3(1.),vec3(.48,.62,.81),weather.x);
      `
          : w === 'ocean'
            ? `
        col=mix(col,shade,smoothstep(.24,.9,bank)*.82+.16);
        vec2 water=xz*.046+vec2(clock*.005,clock*.003);
        vec2 drift=texture2D(paper,water*.63+vec2(.007*clock,-.008*clock)).rg-.5;
        vec4 ray1=texture2D(paper,water+drift*.052);
        vec4 ray2=texture2D(paper,vec2(-water.y,water.x)*1.47-drift*.052);
        float caustic=(1.-smoothstep(.008,.13,ray1.a))*(1.-smoothstep(.02,.26,ray2.a));
        col+=vec3(.055,.44,.41)*(caustic+.29*(1.-smoothstep(.005,.09,ray1.a)))*(.28+wash.r)*(.98-.81*edge);
        col*=.65+.73*wash.r;
        col*=mix(vec3(1.),vec3(.47,.64,.78),weather.x);
      `
            : w === 'tundra'
              ? `
        float drifts=.75*wash.g+.25*strokes.g;
        col=mix(col,soilB,.32+.23*sand);
        col=mix(col,soilA,.48*edge);
        col=mix(col,dust,.31*smoothstep(.53,.71,drifts));
        col+=soilB*smoothstep(.55,.63,drifts)*.11;
        col*=.87+.24*strokes.r;
        col+=vec3(1.)*smoothstep(.83,.94,grain.b)*.52;
        col=mix(col,shade,.25*wet);
        float pack=smoothstep(.22,.67,.68*drifts+.32*wash.r);
        col=mix(col,vec3(.72,.85,.98),weather.z*(.21+.52*pack));
        if(weather.x*weather.w>.01){
          float snow=texture2D(paper,xz*vec2(.024,.31)+vec2(-clock*.24,-clock*.05)).g;
          col+=vec3(.26,.32,.41)*weather.x*weather.w*smoothstep(.53,.78,snow)*(.32+wash.r);
        }
      `
              : `
        // The trail is visible but subtle; openings remain wide enough to forage.
        col=mix(col,mix(soilB,dust,.22+.29*strokes.r),.65*sand);
        float tracks=abs(abs(lane)-1.61)+.22*(wash.g-.5)+.22*(strokes.g-.5);
        col*=1.-.11*(1.-smoothstep(.13,.44,tracks))*sand;
        col=mix(col,rock,.55*edge);
        col*=.69+.53*wash.g+.15*strokes.g;
        ${
          w === 'savanna'
            ? `
          vec3 grass=mix(vec3(.045,.106,.057),vec3(.29,.44,.095),smoothstep(.21,.76,value));
          col=mix(col,grass,lush*(1.-sand*.58));
          col*=mix(vec3(1.),vec3(.68,.5,.56),smoothstep(7.,19.,abs(xz.x)));
          col=mix(col,col*vec3(1.19,.83,.72)+vec3(.069,.022,.001),weather.z*(.31+.67*wash.g));
          float damp=max(weather.y,smoothstep(.0,.18,wet));
          if(damp>.001){
            // Thin mirrored films collect in low hollows and along damp banks.
            float basin=wash.r*.63+strokes.g*.23+.14*grain.g-positionWorld.y*.76;
            float pooling=smoothstep(.524,.635,basin+.18*wet)*damp;
            vec3 ray=normalize(cameraPosition-positionWorld.xyz);
            vec3 n=normalize(vec3(.14*(strokes.g-.5),1.,.13*brush));
            float glint=smoothstep(.79,.99,dot(reflect(-ray,n),sun));
            vec3 reflected=mix(vec3(.046,.13,.13),mist,.11+.32*(1.-abs(ray.y)));
            col*=mix(vec3(1.),vec3(.48,.58,.72),damp);
            col=mix(col,reflected,pooling*.73);
            col+=pooling*(vec3(1.,.79,.39)*glint*(.23+.63*grain.g)+vec3(.59,.83,.85)*rainWave(xz,clock,depth));
          }
        `
            : `
          col=mix(col,vec3(.068,.164,.092),edge*.54);
          col=mix(col,vec3(.36,.13,.058),.28*sand);
          col=mix(col,vec3(.113,.092,.103),weather.z*(.26+.54*wash.r));
          col+=weather.z*vec3(.173,.147,.132)*smoothstep(.51,.75,strokes.g)*wash.g;
        `
        }
        col=mix(col,shade,.65*smoothstep(.0,.65,wet+strokes.r*.27-.14));
      `
      }
      // Brush dabs and flecks are filtered with the ground plane, never screen-locked.
      float mark=.13*brush+.068*(grain.b-.5)+.066*fringe;
      col*=1.+mark+step(.61,strokes.g)*.049-step(.69,grain.a)*.072;
      col+=dust*(fringe*.064+step(.92,grain.b)*.21)*smoothstep(.42,.68,wash.g);
      float clouds=smoothstep(.56,.8,wash.r+.23*strokes.r);
      col*=mix(.76,1.12,clouds);
      col*=mix(vec3(.48,.46,.67),vec3(1.02,.97,.93),light);
      col*=mix(vec3(1.),vec3(.3,.42,.67),shadow());
      col*=mix(vec3(1.),.54*fill+.56*tint,.36);
      col=mix(col,col*vec3(.29,.47,.98)+vec3(.016,.024,.063),moon*.88);
      vec3 haze=${w === 'sky' ? 'mix(mist,vec3(.169,.11,.218),bank*.78)' : 'mist'};
      col=mix(col,haze,smoothstep(horizon.x*.84,horizon.y,depth));
      gl_FragColor=vec4(col,${w === 'ocean' ? '1.-smoothstep(19.,51.,depth)' : '1.'});
      #include <colorspace_fragment>
    }`,
  })
}

// Borders share exact coordinates and surface colours. Vertices along the
// crossable belt are more closely spaced so the foam follows the actual bank.
const xs = [
  0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 17, 19, 22, 26, 31, 37, 44, 54, 66, 80, 99, 125,
]
const columns = [
  ...xs
    .slice(1)
    .reverse()
    .map((v) => -v),
  ...xs,
]
export function earthPatch(
  r: Run,
  from: number,
  length: number,
  sample: (x: number, s: number) => number,
  wet: (x: number, s: number) => number
) {
  const n = columns.length
  const positions: number[] = [],
    traits: number[] = [],
    indices: number[] = []
  const sky = r.world.id === 'sky'
  const bank = r.path.rivers.some((f) => from + length > f.from - 12 && from < f.to + 12)
  const steps = bank && !r.planes ? 32 : 16
  for (let k = 0; k <= steps; k++) {
    const s = from + (length * k) / steps
    for (let j = 0; j < n; j++) {
      const x = columns[j]
      const y = sample(x, s)
      positions.push(x, y, -s)
      traits.push(x - trail(s) * (sky ? 1.79 : 1), prairie(x, s), wet(x, s), season(s, r.path.length))
      if (j && k) {
        const i = k * n + j
        indices.push(i - n - 1, i - n, i - 1, i - 1, i - n, i)
      }
    }
  }
  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.Float32BufferAttribute(positions, 3))
  geo.setAttribute('variations', new T.Float32BufferAttribute(traits, 4))
  geo.setIndex(indices)
  geo.computeVertexNormals()
  geo.computeBoundingSphere()
  return geo
}

// Anchor decorative props to a triangle on the rendered surface. Large
// spacing between distant columns makes analytic height unreliable there.
export function surfacePoint(geo: T.BufferGeometry, from: number, len: number, x: number, s: number) {
  const p = geo.getAttribute('position'),
    n = columns.length
  const steps = p.count / n - 1
  const row = clamp(((s - from) * steps) / len, 0, steps)
  const k = Math.min(steps - 1, Math.floor(row))
  let j = 1
  while (j < n - 1 && columns[j] < x) j++
  const tx = clamp((x - columns[j - 1]) / (columns[j] - columns[j - 1]), 0, 1),
    ty = row - k
  const i = k * n + j - 1
  const a = p.getY(i),
    b = p.getY(i + 1),
    c = p.getY(i + n),
    d = p.getY(i + n + 1)
  return tx + ty < 1 ? a + (b - a) * tx + (c - a) * ty : d + (c - d) * (1 - tx) + (b - d) * (1 - ty)
}
