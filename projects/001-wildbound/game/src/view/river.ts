import * as T from 'three'
import { clamp } from '../core/math'
import type { Crossing } from '../core/routes'
import type { Run } from '../core/run'
import type { Light } from './pool'
import { shadeGround, rainRipples } from './brush'

export const WATER_LINE = -0.135
const width = 250

// A bathymetry lookup avoids a depth buffer dependency on WebGL 1. Shorelines,
// drowned sandbanks and the light rims all use the same river bed as the herd.
function bathymetry(f: Crossing, heightAt: (x: number, s: number) => number) {
  const w = 160,
    h = 96,
    field = new Uint8Array(4 * w * h)
  for (let j = 0; j < h; j++) {
    const s = f.from - 12 + ((f.to - f.from + 24) * (j + 0.5)) / h
    for (let i = 0; i < w; i++) {
      const x = 96 * ((i + 0.5) / w - 0.5)
      field[(j * w + i) * 4] = clamp(Math.round((WATER_LINE - heightAt(x, s) + 0.23) * 212), 0, 255)
    }
  }
  const t = new T.DataTexture(field, w, h)
  t.magFilter = t.minFilter = T.LinearFilter
  t.needsUpdate = true
  return t
}

export function riverSheet(
  r: Run,
  l: Light,
  f: Crossing,
  paper: T.Texture,
  heightAt: (x: number, s: number) => number,
  weather: T.Vector4
) {
  const depth = bathymetry(f, heightAt)
  const id = r.world.id
  const ice = id === 'tundra'
  const geothermal = id === 'ancient'
  const material = new T.ShaderMaterial({
    uniforms: {
      ...l,
      paper: { value: paper },
      bed: { value: depth },
      weather: { value: weather },
      surge: { value: 0 },
      lane: { value: f.lane },
      safeWidth: { value: r.shallowSpan },
    },
    side: T.DoubleSide,
    vertexShader: `
      uniform mat4 shadowMatrix;
      varying vec4 vShadow;
      varying vec3 vPos;
      varying float distanceToEye;
      varying vec2 bankUV;
      void main() {
        vec4 p=modelMatrix*vec4(position,1.);
        vShadow=shadowMatrix*p;
        vPos=p.xyz;
        bankUV=vec2(p.x/96.+.5,uv.y);
        vec4 eye=viewMatrix*p;
        distanceToEye=-eye.z;
        gl_Position=projectionMatrix*eye;
      }`,
    fragmentShader: `
      ${shadeGround}
      ${rainRipples}
      varying vec3 vPos;
      varying vec2 bankUV;
      varying float distanceToEye;
      uniform float lane,clock,moon,surge,safeWidth;
      uniform vec2 horizon;
      uniform vec3 sun,mist;
      uniform sampler2D paper,bed;
      void main(){
        vec2 g=vPos.xz;
        vec2 eyeRay=normalize(g-cameraPosition.xz+vec2(.0001));
        vec2 sunRay=normalize(sun.xz);
        float across=abs(eyeRay.x*sunRay.y-eyeRay.y*sunRay.x);
        float lit=step(.0,dot(eyeRay,sunRay));
        float t=clock*${ice ? '0.' : '1.'};
        vec4 wake=texture2D(paper,g*vec2(.022,.12)-vec2(t*.029,.004*t));
        vec2 flow=vec2(wake.g-.5,wake.r-.5);
        vec4 wave=texture2D(paper,g*vec2(.048,.212)+vec2(t*.065,t*.014)+flow*.052);
        vec4 glints=texture2D(paper,g*vec2(.078,.545)+flow*.047-vec2(t*.048,.013*t));
        float grain=wave.g*.49+glints.g*.31+wake.r*.2;
        float under=texture2D(bed,bankUV).r*1.2028-.23;
        float bank=1.-smoothstep(.015,.195,under);
        // Keep the lip aligned to the simulation, but let broken ripples
        // stray into the shallows and dissipate in the deeper current.
        float shoal=abs(g.x-lane)-safeWidth;
        float reef=shoal+.68*flow.x+.19*flow.y;
        float shallow=1.-smoothstep(-1.16,.68,reef);
        float line=(1.-smoothstep(.086,.50,abs(reef)))*smoothstep(.29,.65,wave.g);
        float streak=smoothstep(.61,.72,grain);
        float lightPool=1.-smoothstep(.0,.65,across+flow.y*.13);
        float strip=(1.-smoothstep(.0,.24,across+flow.y*.13+flow.x*.08))*lit;
        vec3 sunColor=mix(vec3(1.0,.61,.21),vec3(.26,.60,1.),moon);
        float foam=smoothstep(.50,.64,grain+bank*.26-.06)*bank;
        foam+=.71*(1.-smoothstep(.025,.09,abs(under-.105+flow.y*.096)))*smoothstep(.21,.63,wave.r);
        ${
          ice
            ? `
        vec4 ice=texture2D(paper,g*.030+vec2(0.,.009*wake.r));
        vec4 cell=texture2D(paper,g*.082+vec2(.002*wave.g,.002*wave.r));
        float seam=(1.-smoothstep(.011,.05,ice.a))+(1.-smoothstep(.012,.10,cell.a))*.41;
        vec3 dusk=vec3(.013,.078,.207);
        vec3 cyan=vec3(.031,.31,.48);
        vec3 col=mix(dusk,cyan,ice.r*.71+wake.r*.17);
        col=mix(col,vec3(.44,.87,.97),min(.94,shallow*(.27+.52*ice.r)+bank*.48));
        col+=vec3(.22,.55,.67)*(seam+.42*glints.g*glints.a);
        col+=vec3(.09,.52,.45)*smoothstep(.31,.65,texture2D(paper,g*vec2(.049,.006)+flow*.013).r)*moon;
        col+=vec3(.96,.64,.49)*strip*(.17+streak*.72);
        float rime=weather.z*smoothstep(.45,.73,.44*ice.g+.56*wake.r+.31*bank);
        col=mix(col,vec3(.69,.87,.99),rime*(.57-.29*shallow));
        `
            : geothermal
              ? `
        vec4 cell=texture2D(paper,g*.064+flow*.13+vec2(.024*t,-.019*t));
        float hot=.52*grain+.48*cell.r;
        vec3 coals=mix(vec3(.108,.023,.056),vec3(1.14,.123,.008),smoothstep(.29,.62,hot));
        coals+=vec3(1.32,.66,.038)*smoothstep(.61,.84,hot);
        coals+=vec3(1.,.41,.03)*(1.-smoothstep(.0,.105,cell.a))*smoothstep(.24,.64,wake.r);
        vec3 col=mix(coals,mix(vec3(.008,.157,.166),vec3(.154,.72,.57),wave.g*.57+wake.r*.43),shallow);
        col+=sunColor*strip*streak*.78;
        col*=1.-.38*weather.z*smoothstep(.29,.67,cell.g)*bank;
        `
              : `
        // A cool ink base, rose-coloured reflected sky and the broken highlights
        // make short horizontal strokes that run across the animal silhouettes.
        float towardHorizon=1.-clamp((cameraPosition.y-vPos.y)/max(distanceToEye,.4),.0,1.);
        vec3 deep=vec3(.018,.04,.071);
        vec3 copper=vec3(.586,.156,.043);
        vec3 reflection=mix(copper,vec3(.046,.119,.275),moon);
        vec3 col=mix(deep,reflection,.08+.58*towardHorizon+.37*flow.y);
        col+=sunColor*(.02+lightPool*.17)*lit;
        col*=.53+.88*grain+.15*smoothstep(.48,.56,wave.r);
        vec3 fordColor=mix(vec3(.019,.174,.186),vec3(.29,.71,.56),wave.g*.51+wake.r*.49);
        col=mix(col,fordColor,shallow*(.47+.54*wake.r));
        col=mix(col,reflection,bank*.51);
        col+=sunColor*(.09+.41*lightPool+.53*strip)*streak;
        col+=sunColor*strip*(.26+1.62*smoothstep(.48,.80,grain)+.24*smoothstep(.47,.55,wave.g));
        col+=sunColor*smoothstep(.75,.94,glints.g)*(.27+1.81*lightPool);
        col=mix(col,vec3(.068,.246,.27),weather.y*(.46-.33*shallow));
        col+=vec3(.6,.8,.89)*rainWave(g,clock,distanceToEye);
        col+=vec3(.13,.092,.038)*weather.x*smoothstep(.58,.78,wave.g);
        `
        }
        float ford=line*(.31+.64*grain)+smoothstep(.55,.75,wave.g)*shallow*.49;
        vec3 gleam=mix(vec3(1.,.81,.53),vec3(.47,.75,1.),moon);
        col+=gleam*foam*.76+vec3(.57,.98,.85)*ford;
        col+=gleam*smoothstep(.56,.88,grain)*surge*.65;
        col*=mix(vec3(1.),vec3(.43,.54,.72),shadow());
        col*=1.-moon*.37;
        col=mix(col,mist,smoothstep(horizon.x,horizon.y,distanceToEye));
        gl_FragColor=vec4(col,1.);
        #include <colorspace_fragment>
      }`,
  })
  const m = new T.Mesh(new T.PlaneGeometry(width, f.to - f.from + 24).rotateX(-Math.PI / 2), material)
  m.position.set(0, WATER_LINE, -(f.from + f.to) * 0.5)
  return m
}

// Springs use the same reflected light as the crossings. Radial ripples keep
// the water legible as a pickup, including where the surface grazes a slope.
export function springMaterial(l: Light, paper: T.Texture, ice: boolean, weather: T.Vector4) {
  return new T.ShaderMaterial({
    uniforms: { ...l, paper: { value: paper }, weather: { value: weather } },
    side: T.DoubleSide,
    vertexShader: `
   varying vec3 source;
   varying vec4 pos;
   void main(){
     source=position;
     vec4 p=modelMatrix*instanceMatrix*vec4(position,1.);
     vec4 v=viewMatrix*p;
     pos=vec4(p.xyz,-v.z);
     gl_Position=projectionMatrix*v;
   }`,
    fragmentShader: `
   ${rainRipples}
   uniform vec2 horizon;
   uniform vec3 sun,mist;
   uniform sampler2D paper;
   uniform float clock,moon;
   varying vec3 source;
   varying vec4 pos;
   void main(){
     vec2 g=pos.xz;
     vec4 n=texture2D(paper,g*vec2(.105,.45)+vec2(clock*.047,.002*clock));
     float d=length(source.xz);
     float wave=sin(d*39.-clock*3.+n.r*1.6);
     vec3 cv=normalize(cameraPosition-pos.xyz);
     float flare=clamp(dot(reflect(-cv,normalize(vec3(.28*(n.g-.5),1.,.48*(n.r-.5)))),sun),.0,1.);
     float glow=smoothstep(.83,.977,wave)*smoothstep(.31,.74,n.r);
     vec3 body=${ice ? 'vec3(.029,.39,.55)' : 'vec3(.01,.33,.32)'};
     vec3 c=mix(body,vec3(.23,.75,.64),n.r*.78+.15*wave);
     c+=vec3(.55,1.,.95)*(smoothstep(.73,.98,d)*.51+glow*.54);
     c+=vec3(1.,.78,.44)*(smoothstep(.89,.99,flare)+.18*step(.72,n.g));
     c+=vec3(.71,.91,.95)*rainWave(g,clock,pos.w);
     ${ice ? 'c=mix(c,vec3(.83,.93,.97),weather.z*smoothstep(.62,1.,d)*.76);' : ''}
     c*=1.-moon*.53;
     gl_FragColor=vec4(mix(c,mist,smoothstep(horizon.x,horizon.y,pos.w)),1.);
     #include <colorspace_fragment>
   }`,
  })
}
