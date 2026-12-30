import * as T from 'three'
import { paperTexture, rainRipples, shadeGround } from '../view/brush'
import type { Light } from '../view/pool'
import { ecologyShader } from './terrainEco'

// Keep weather, herd pressure and water disturbances in world coordinates.
// All surface passes share this small packet even on WebGL 1.
export function paints(light: Light, ecology: T.DataTexture) {
  return {
    ...light,
    paper: { value: paperTexture() },
    ecology: { value: ecology },
    sight: { value: new T.Vector4() },
    weather: { value: new T.Vector4() },
    fires: { value: Array.from({ length: 16 }, () => new T.Vector4()) },
    tracks: { value: Array.from({ length: 6 }, () => new T.Vector4()) },
  }
}
export type Paints = ReturnType<typeof paints>

// Part only the portion of a grass or reed bed between the lens and
// the subject. A low drinking or stalking pose should still be visible.
export const throughGrass = `
  uniform vec4 sight;
  float parting(vec3 foot,float height){
    vec2 offset=foot.xz-cameraPosition.xz;
    float along=dot(offset,sight.xy);
    float side=abs(dot(offset,vec2(sight.y,-sight.x)));
    float top=foot.y+height-cameraPosition.y-along*sight.w;
    float front=smoothstep(-.67,.41,along)*(1.-smoothstep(-.37,.651,along-sight.z));
    return front*(1.-smoothstep(.584,1.9,side))*smoothstep(-.46,.312,top);
  }`

const lightCode = `
  uniform vec3 sun,tint,fill,mist;
  uniform float clock,moon;
  uniform vec2 horizon;
  uniform sampler2D paper;
  varying vec4 pos;
  vec3 air(vec3 col){
    float fog=smoothstep(horizon.x,horizon.y,pos.w);
    vec3 ray=normalize(pos.xyz-cameraPosition);
    float toward=pow(max(0.,dot(normalize(sun.xz),normalize(ray.xz+.0001))),7.);
    return mix(col,mist*(.7+.31*toward),fog);
  }
`

export function earth(p: Paints) {
  return new T.ShaderMaterial({
    uniforms: p,
    vertexShader: `
      attribute vec4 cover;
      attribute vec2 mask;
      varying vec4 type;
      varying vec3 relief;
      varying float line;
      varying vec4 life;
      ${ecologyShader}
      uniform vec4 fires[16],weather;
      varying vec4 pos,vShadow;
      uniform mat4 shadowMatrix;
      uniform vec3 sun;
      void main(){
        vec4 point=vec4(position,1.);
        vec4 eye=viewMatrix*point;
        pos=vec4(position,-eye.z);
        type=cover;
        life=valley(position.xz);
        relief=vec3(mask,clamp(.53+.71*dot(normal,sun),.19,1.18));
        line=10.;
        if(weather.z>.0)for(int i=0;i<16;i++){
          float d=distance(position.xz,fires[i].xy)-fires[i].z;
          line=min(line,d);
        }
        vShadow=shadowMatrix*point;
        gl_Position=projectionMatrix*eye;
      }`,
    fragmentShader: `
      ${shadeGround}
      ${rainRipples}
      ${lightCode}
      varying vec4 type;
      varying vec3 relief;
      varying float line;
      varying vec4 life;
      void main(){
        vec2 g=pos.xz;
        vec4 wash=texture2D(paper,g*vec2(.012,.018));
        vec4 stroke=texture2D(paper,g*vec2(.051,.119)+wash.rg*.065);
        vec4 grain=texture2D(paper,g*vec2(.162,.29)+stroke.rg*.018);
        float tone=dot(wash.rg,vec2(.48,.18))+.23*stroke.r+.11*stroke.g;
        float trail=smoothstep(.07,.97,type.x+stroke.g*.38+wash.g*.32-.35);
        float bank=type.y;
        float salt=type.z,stone=max(.0,type.w),den=max(.0,-type.w);
        float dry=weather.x,rain=weather.y;
        float parched=1.-smoothstep(.09,.61,life.r);
        float growth=smoothstep(.745,.993,life.r);
        float cropped=smoothstep(.08,.98,life.a+stroke.r*.134-.067);
        float traffic=life.g*smoothstep(.06,.82,.68*trail+.59*wash.g);
        float ash=smoothstep(.036,.921,life.b+.091*(grain.r-.5));
        float mud=clamp(bank+rain*(.24+.56*wash.r),0.,1.);
        float cracks=1.-smoothstep(.01,.092,stroke.a+.04*grain.g);
        float fleck=smoothstep(.6,.82,grain.g)*smoothstep(.49,.72,stroke.r);
        float lawn=smoothstep(.21,.72,tone);
        vec3 soil=mix(vec3(.145,.052,.042),vec3(.69,.304,.046),lawn);
        soil=mix(soil,vec3(.95,.613,.189),smoothstep(.48,.83,tone));
        float green=clamp(.12+.61*rain+.38*bank-.33*dry+.66*growth-.32*parched-.57*traffic,0.,1.);
        vec3 pasture=mix(vec3(.069,.138,.043),vec3(.424,.529,.088),lawn);
        soil=mix(soil,pasture,green);
        vec3 dust=mix(vec3(.42,.133,.056),vec3(.94,.524,.179),wash.g*.61+stroke.r*.39);
        soil=mix(soil,dust,clamp(.92*trail+.86*den+.54*dry+.48*parched+.76*traffic,.0,.94));
        soil=mix(soil,vec3(.329,.124,.069)+.183*wash.r,.63*bank);
        // Harvested grass exposes red clay and pale, broken stems.
        vec3 stubble=mix(vec3(.257,.094,.036),vec3(.874,.462,.143),tone);
        stubble+=vec3(.368,.263,.09)*fleck;
        soil=mix(soil,stubble,cropped);
        soil*=1.-cracks*(.1+.24*dry+.12*bank+.17*parched+.16*cropped);
        soil=mix(soil,mix(vec3(.282,.091,.06),vec3(.708,.368,.194),stroke.r),clamp(stone+relief.y,0.,1.));
        soil=mix(soil,mix(vec3(.83,.758,.675),vec3(.56,.413,.25),cracks)+.21*grain.g,salt);
        soil*=.64+.38*wash.g+.27*stroke.g+.082*grain.g+.13*fleck;
        soil+=vec3(1.,.6,.19)*smoothstep(.91,.99,grain.b)*.139;
        soil*=mix(vec3(1.),vec3(.55,.63,.72),mud);
        // Light tide marks remain around the exposed clay when the pond
        // recedes. Their contours use the actual bed elevation.
        float basin=bank*(1.-smoothstep(-.01,.17,pos.y));
        float silt=1.-smoothstep(.04,.136,abs(fract(pos.y*6.1+grain.b*.042)-.5));
        vec3 clay=mix(vec3(.319,.109,.042),vec3(.762,.482,.284),wash.g*.63+stroke.g*.37);
        clay*=1.-(.62+.21*parched)*cracks;
        clay+=vec3(.256,.206,.16)*silt*(.38+.62*grain.r);
        soil=mix(soil,clay,basin*(.54+.38*parched));
        vec3 soot=mix(vec3(.036,.019,.02),vec3(.147,.115,.102),stroke.g);
        soot+=vec3(.32,.319,.286)*fleck*.47;
        soil=mix(soil,soot,ash);
        if(rain>.01){
          float puddles=smoothstep(.53,.8,.66*wash.r+.34*stroke.r+.15*trail)*rain;
          vec3 ray=normalize(cameraPosition-pos.xyz);
          vec3 reflected=mix(vec3(.053,.125,.153),mist,.39+.42*(1.-abs(ray.y)));
          soil=mix(soil,reflected,.78*puddles);
          soil+=vec3(.34,.56,.64)*rainWave(g,clock,pos.w)*puddles;
        }
        soil*=relief.x*mix(vec3(.41,.335,.468),vec3(1.02,1.,.98),relief.z);
        soil*=mix(vec3(1.),.58*tint+.53*fill,.57);
        soil*=mix(vec3(1.),vec3(.26,.374,.62),shadow());
        soil=mix(soil,soil*vec3(.171,.379,.83)+vec3(.009,.017,.045),moon);
        if(weather.z>.0){
          float edge=line+.56*stroke.g-.2;
          float charred=1.-smoothstep(-.03,.92,edge);
          soil=mix(soil,vec3(.067,.024,.022)*(.45+grain.r),charred);
          soil+=vec3(1.,.194,.024)*(.155+.48*fleck)*(1.-smoothstep(.18,2.8,abs(edge)));
        }
        gl_FragColor=vec4(air(soil),1.);
        #include <colorspace_fragment>
      }`,
  })
}

export function water(p: Paints, river: boolean) {
  return new T.ShaderMaterial({
    uniforms: { ...p, level: { value: 0 } },
    vertexShader: `
      varying vec4 pos,vShadow;
      varying float bed;
      uniform mat4 shadowMatrix;
      uniform float level;
      void main(){
        vec4 point=vec4(position.x,level,position.z,1.);
        vec4 eye=viewMatrix*point;
        pos=vec4(point.xyz,-eye.z);
        bed=level-position.y;
        vShadow=shadowMatrix*point;
        gl_Position=projectionMatrix*eye;
      }`,
    fragmentShader: `
      ${shadeGround}
      ${rainRipples}
      ${lightCode}
      varying float bed;
      uniform vec4 tracks[6];
      ${river ? '' : 'uniform float level;'}
      void main(){
        if(bed<.0)discard;
        float t=clock*weather.w;
        vec2 g=pos.xz;
        vec2 flow=g-vec2(.016*t,${river ? '.58' : '.06'}*t);
        vec4 wind=texture2D(paper,flow*vec2(.024,.068)+vec2(t*.008,0.));
        vec2 drift=(wind.rg-.5)*.068;
        vec4 wave=texture2D(paper,flow*vec2(.038,.186)+drift-vec2(.043,.017)*t);
        vec4 glint=texture2D(paper,g*vec2(.064,.433)+drift+vec2(.037,.008)*t);
        float gust=.24*wind.g+.43*wave.g+.33*glint.g;
        vec3 ray=normalize(pos.xyz-cameraPosition);
        vec2 rd=normalize(ray.xz+vec2(.0001));
        vec2 lamp=normalize(sun.xz);
        float toward=dot(rd,lamp);
        float width=abs(rd.x*lamp.y-rd.y*lamp.x+drift.x*2.7+.153*(wave.g-.5));
        float strip=(1.-smoothstep(.03,.319,width))*step(0.,toward);
        float glass=(1.-smoothstep(.032,.64,abs(ray.y)));
        float froth=smoothstep(.52,.69,gust);
        float shallow=1.-smoothstep(.045,.383,bed);
        float lace=1.-smoothstep(.014,.116,bed);
        float rim=1.-smoothstep(.007,.045,abs(bed-.103+drift.y*1.4));
        vec3 jade=mix(vec3(.011,.098,.109),vec3(.037,.316,.298),.22+.62*wind.r+.16*gust);
        vec3 pool=mix(jade,mix(vec3(.165,.377,.288),vec3(.613,.477,.231),lace),shallow*.85);
        vec3 mirror=mix(vec3(.091,.254,.315),mist,.21+.49*wind.r+.26*strip);
        float flicker=smoothstep(.515,.669,gust);
        pool=mix(pool,mirror,.09+.69*glass+.08*wave.r);
        ${
          river
            ? ''
            : `
          float low=smoothstep(.06,.593,-level);
          vec3 sediment=mix(vec3(.128,.213,.138),vec3(.549,.357,.116),shallow);
          pool=mix(pool,sediment,low*(.55+.22*wind.r));
        `
        }
        pool+=vec3(.51,.812,.79)*(.062*froth+.11*glint.r);
        float crest=lace*smoothstep(.26,.6,gust)+.42*rim*froth;
        if(pos.w<40.)for(int i=0;i<6;i++){
          vec4 animal=tracks[i];
          float d=distance(g,animal.xy);
          float arc=fract(.971*d-animal.z+drift.x);
          crest+=animal.w*(1.-smoothstep(.006,.104,abs(arc-.52)))*(1.-smoothstep(.33,2.76,d));
        }
        crest+=rainWave(g,t,pos.w);
        pool+=vec3(.595,.794,.698)*crest;
        pool*=mix(vec3(1.),vec3(.136,.294,.649),moon);
        vec3 light=mix(vec3(1.,.654,.241),vec3(.322,.578,1.),moon);
        float shine=1.-smoothstep(.0,.68,abs(.43*sun.y+ray.y));
        pool+=light*(.11+.18*wave.g+flicker*1.31+smoothstep(.67,.77,gust))*strip*shine*(1.-.76*weather.y);
        pool*=mix(vec3(1.),vec3(.301,.49,.676),shadow());
        gl_FragColor=vec4(air(pool),1.);
        #include <colorspace_fragment>
      }`,
  })
}
