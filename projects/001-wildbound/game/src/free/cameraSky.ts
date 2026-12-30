import * as T from 'three'
import { cloudField, ranges } from '../view/horizon'
import { clamp, ease, damp } from '../core/math'
import type { Light } from '../view/pool'
import type { Savanna } from './model'

const fade = (a: number, b: number, x: number) => ease(clamp((x - a) / (b - a), 0, 1))
const overhead = new T.Color('#fff4cc'),
  twilight = new T.Color('#b9cbff')
const azure = new T.Color('#c1d6ed'),
  violet = new T.Color('#919ddd')
const haze = new T.Color('#a9cad0'),
  deep = new T.Color('#545683')
const ivory = new T.Color('#f1ce7a'),
  indigo = new T.Color('#7263a5')
const rain = new T.Color('#9197ae'),
  smoke = new T.Color('#ed8f42')
const fragment = `
 varying vec3 fromEye;
 uniform sampler2D clouds,mountains;
 uniform vec3 lamp;
 uniform float day,night,clock,wet,ash,dusk;
 void main(){
   vec3 d=normalize(fromEye);
   float y=d.y;
   float u=.5+atan(d.x,-d.z)*.15915494;
   float gap=length(lamp-d);
   float flare=exp(-gap*4.6);
   float rim=exp(-gap*10.);
   float warm=flare*.56+rim*.53;
   float weather=max(wet,ash);
   vec2 chart=vec2(3.*u+.37+clock*.00063,y*1.736+.399);
   vec4 wash=texture2D(clouds,chart);
   vec4 thin=texture2D(clouds,chart*vec2(1.33333,.89)-vec2(clock*.0019,.14));
   float grain=texture2D(clouds,chart*vec2(5.,6.)).a-.5;
   float grit=wash.b-.5;
   float h=y+.022*grit;
   vec3 gold=mix(vec3(1.,.741,.389),vec3(1.,.552,.32),dusk);
   vec3 edge=mix(vec3(.977,.554,.367),vec3(.87,.36,.308),dusk);
   vec3 zenith=mix(vec3(.413,.267,.449),vec3(.275,.144,.366),dusk);
   vec3 high=mix(vec3(.24,.57,.733),vec3(.031,.234,.496),smoothstep(.115,.72,h));
   vec3 color=mix(gold,edge,smoothstep(.023,.219,h));
   color=mix(color,zenith,smoothstep(.109,.467,h));
   color=mix(color,mix(vec3(.966,.894,.702),high,smoothstep(.016,.291,h)),day);
   color=mix(color,mix(vec3(.458,.298,.451),vec3(.038,.068,.208),smoothstep(.02,.309,h)),night);
   vec3 light=mix(vec3(1.,.724,.193),vec3(.441,.73,1.),night);
   color+=warm*light*(.683-.38*day-.316*night);
   color+=vec3(1.,.423,.22)*(.15-.104*day)*(1.-night)*smoothstep(.011,.207,y)*(1.-smoothstep(.20,.28,y));
   if(night>.013&&y>.022){
     vec2 cell=vec2(u*471.,y*78.);
     float seed=texture2D(clouds,(floor(cell)+.5)/vec2(1024.,256.)).a;
     vec2 p=fract(cell)-.179-.654*fract(seed*vec2(103.,6.32));
     float spark=smoothstep(.877,.979,seed)*(.86+.14*sin(clock*1.68+seed*39.));
     float radius=length(p);
     float stars=spark*(1.-smoothstep(.04,.137,radius)+.19*(1.-smoothstep(.13,.36,radius)));
     float band=y-.343+.199*sin(12.56637*u)+.071*grit;
     float galaxy=exp(-abs(band)*21.)*wash.b;
     color+=night*smoothstep(.019,.139,y)*vec3(.81,.904,1.)*(stars+.224*galaxy);
   }
   float c=wash.r+.029*grain;
   float p=thin.g+.04*grit;
   float rainLine=.413-.328*wet-.16*ash;
   float cover=smoothstep(rainLine-.098,rainLine+.062,h+.193*(thin.b-.6));
   float along=(1.-smoothstep(.369,.82,y))*smoothstep(.015,.081,y);
   float narrow=smoothstep(.355,.436,c)*(1.-smoothstep(.448,.561,c));
   float detail=.36*smoothstep(.421,.557,c)+.26*smoothstep(.54,.683,c)+.31*smoothstep(.79,.87,c);
   vec3 lit=mix(mix(gold,vec3(1.,.953,.726),.43+.491*flare),vec3(1.,.985,.9),day);
   vec3 shaded=mix(mix(zenith,edge,.29+.42*flare),vec3(.578,.726,.826),day);
   vec3 body=mix(lit,shaded,detail)+narrow*light*(.24+.67*flare);
   vec3 cool=mix(vec3(.24,.29,.47),vec3(.089,.101,.214),detail);
   float visible=along*(1.-rim*.626);
   color=mix(color,mix(lit,cool,night),smoothstep(.467,.508,p)*.371*visible);
   color=mix(color,mix(body,cool,night),smoothstep(.389,.442,c)*visible);
   float radius=mix(.056,.028,day)-night*.014;
   vec3 disk=mix(vec3(1.,1.,.829),vec3(.883,.946,1.),night);
   color+=light*(.12*flare+.56*rim);
   color=mix(color,disk+.034*grit,1.-smoothstep(radius-.00086,radius+.00086,gap));
   float veil=1.-smoothstep(.089,.158,y);
   color=mix(color,mix(gold,cool,night),veil*.54*smoothstep(.54,.603,p));
   if(weather>.001){
     vec3 tint=mix(vec3(.92,.434,.156),vec3(.596,.656,.752),wet);
     vec3 top=mix(vec3(.374,.131,.172),vec3(.181,.206,.338),wet);
     vec3 storm=mix(tint,top,cover*.735+.256*(wash.b+thin.b-.5));
     color=mix(color,storm*(1.-.47*night)+light*.126*rim,weather*(.267+.61*cover+.067*grit));
   }
   // The ridgeline is fixed to the world. Cloud motion and camera orbit never move the mountains.
   vec4 far=texture2D(mountains,vec2(u,.5));
   vec4 flank=texture2D(mountains,vec2(u+.0014,.5));
   vec4 r=texture2D(mountains,vec2(u*2.+.26,.5));
   float mesa=smoothstep(.508,.638,far.a);
   float hills=.012+.028*far.g+.065*far.r;
   float spine=hills+(.038+.028*far.b)*mesa;
   float rock=.023+.049*far.b+.012*r.g+.022*smoothstep(.59,.716,r.a);
   float plain=.008+.041*far.g+.015*r.b;
   float facet=smoothstep(-.004,.044,flank.r-far.r+.051*grit+.01*grain);
   vec3 shade=mix(vec3(.584,.243,.266),vec3(.45,.56,.607),day);
   shade=mix(shade,vec3(.137,.154,.301),night);
   vec3 amber=mix(vec3(.296,.166,.067),vec3(.138,.159,.131),day)*(1.-.741*night);
   vec3 cliff=shade+amber*(.29+.439*facet+.113*step(.49,r.r))+.05*grit;
   vec3 earth=mix(cliff,.85*shade+.24*amber,1.-smoothstep(rock-.00067,rock+.00067,y));
   earth=mix(earth,.682*shade+.041*grain,1.-smoothstep(plain-.00067,plain+.00067,y));
   earth+=light*(.57*rim+.23*flare)*(1.-.62*night);
   vec3 base=mix(mix(vec3(.949,.621,.362),vec3(.66,.769,.787),day),vec3(.286,.307,.483),night);
   earth=mix(earth,base,.145+.347*(1.-smoothstep(-.003,.081,y))+.164*weather);
   float boundary=max(max(spine,rock),plain);
   color=mix(color,earth,1.-smoothstep(boundary-.00061,boundary+.00061,y));
   color=mix(color,base,1.-smoothstep(-.146,.017,y));
   gl_FragColor=vec4(color+.014*grain,1.);
 }`

export class SavannaSky {
  private clouds = cloudField()
  private ranges = ranges()
  private lamp = new T.Vector3()
  private mesh: T.Mesh<T.SphereGeometry, T.ShaderMaterial>
  wet = 0
  ash = 0
  private last = -1
  constructor(
    scene: T.Scene,
    private light: Light
  ) {
    const material = new T.ShaderMaterial({
      side: T.BackSide,
      depthWrite: false,
      uniforms: {
        clouds: { value: this.clouds },
        mountains: { value: this.ranges },
        lamp: { value: this.lamp },
        day: { value: 0 },
        dusk: { value: 0 },
        clock: { value: 0 },
        night: light.moon,
        wet: { value: 0 },
        ash: { value: 0 },
      },
      vertexShader: `varying vec3 fromEye; void main(){
       fromEye=position;
       gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
       gl_Position.z=gl_Position.w*.999999;
     }`,
      fragmentShader: fragment,
    })
    this.mesh = new T.Mesh(new T.SphereGeometry(265, 28, 22), material)
    this.mesh.frustumCulled = false
    this.mesh.renderOrder = 25
    scene.add(this.mesh)
  }
  frame(s: Savanna, cam: T.PerspectiveCamera, motion: boolean) {
    const { light: l, mesh } = this
    const phase = s.sun
    const day = fade(0.023, 0.242, phase) * (1 - fade(0.4, 0.651, phase))
    const dark = fade(0.669, 0.766, phase) * (1 - fade(0.915, 1, phase))
    const dusk = fade(0.35, 0.65, phase) * (1 - fade(0.766, 0.944, phase))
    const dt = s.t - this.last
    const u = mesh.material.uniforms
    const duration = this.last < 0 || dt < 0 || !motion ? 10 : dt
    this.last = s.t
    // Local thunderheads share the rain lighting and cloud layer. The
    // seasonal weather clock keeps running underneath the encounter.
    const storm = s.eco?.rush?.storm
    const rate = storm ? 1.85 : 1.1
    const dust = s.weather === 'fire' ? 1 : s.weather === 'drought' ? 0.36 : 0
    this.wet = damp(this.wet, storm || s.weather === 'rain' ? 1 : 0, rate, duration)
    this.ash = damp(this.ash, storm ? 0 : dust, rate, duration)
    const wet = this.wet,
      ash = this.ash,
      severity = wet + 0.729 * ash
    const az = -0.26 + 0.548 * fade(0.026, 0.618, phase) - 0.548 * fade(0.721, 0.984, phase)
    const height = 0.126 + 0.463 * day + 0.061 * dark + 0.052 * Math.sin(phase * 6.283) * day
    this.lamp.set(Math.sin(az), height, -Math.cos(az)).normalize()
    l.clock.value = s.t
    l.moon.value = dark
    l.sun.value.set(Math.sin(az), 0.425 + 0.72 * day + 0.138 * dark, -Math.cos(az)).normalize()
    l.tint.value
      .set('#ffbb73')
      .multiplyScalar(1.478)
      .lerp(overhead, day)
      .lerp(twilight, dark)
      .multiplyScalar(1 - 0.36 * severity)
    l.fill.value
      .set('#c88b91')
      .lerp(azure, 0.864 * day)
      .lerp(violet, dark)
      .lerp(rain, 0.411 * wet)
      .multiplyScalar(1 - 0.196 * dark)
    l.bounce.value
      .set('#ed793d')
      .lerp(ivory, 0.641 * day)
      .lerp(indigo, dark)
    l.mist.value
      .set('#ed9f59')
      .lerp(haze, day)
      .lerp(smoke, 0.594 * ash)
      .lerp(rain, wet * 0.736)
      .lerp(deep, dark * 0.936)
    l.horizon.value.set(16 + day * 8 - 8 * severity, 122 + day * 14 - 43 * severity - 17 * dark)
    u.day.value = day
    u.dusk.value = dusk
    u.clock.value = motion ? s.t : 0
    u.wet.value = wet
    u.ash.value = ash
    mesh.position.copy(cam.position)
  }
  dispose() {
    this.clouds.dispose()
    this.ranges.dispose()
    this.mesh.geometry.dispose()
    this.mesh.material.dispose()
    this.mesh.removeFromParent()
  }
}
