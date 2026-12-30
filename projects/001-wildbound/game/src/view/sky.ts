import * as T from 'three'
import type { Run } from '../core/run'
import type { Light } from './pool'
import { stormStrength, rainStrength } from './climate'
import { cloudField, ranges } from './horizon'

// sRGB key colours for the dome. The ground and animals use linear lights.
const worlds = {
  savanna: ['#571832', '#d34122', '#ff983d', '#fc8f4f', '#fff0ad', '#ffbf69', '#bb8390', '#dd8c49'],
  tundra: ['#03112d', '#084263', '#e18c85', '#8fa0ba', '#fff6d1', '#ffbb83', '#94bdf1', '#759ac8'],
  ocean: ['#49ecd5', '#159dc3', '#075078', '#0a4365', '#d9fff7', '#85faff', '#74c7ff', '#117797'],
  sky: ['#463a78', '#be668d', '#febb83', '#ffd8a2', '#ffedb0', '#ffdab0', '#e9b8d6', '#e7afab'],
  ancient: ['#662238', '#de473a', '#ff994b', '#ffa464', '#fff6c9', '#ffbd5a', '#8eb99c', '#89a18b'],
} as const
const moonTint = new T.Color('#accaff'),
  nightFill = new T.Color('#afbbfb'),
  nightMist = new T.Color('#565685'),
  midnightWater = new T.Color('#153468'),
  weatherTint = {
    savanna: new T.Color('#dc9848'),
    tundra: new T.Color('#a5baca'),
    ancient: new T.Color('#ae674c'),
    ocean: new T.Color('#4c95bb'),
    sky: new T.Color('#8b89b1'),
  }
const srgb = (str: string) => new T.Color(str).convertLinearToSRGB()
const fragment = `
uniform sampler2D bank,ridges;
uniform float clock,moon,storm,degree,elevation,drift,wet,crater;
uniform vec3 deep,mid,gold,haze,disc;
varying vec3 dir;
float silhouette(float a,float y){return smoothstep(y-.0006,y+.0006,a);}
void main(){
 vec3 d=normalize(dir);
 float h=d.y;
 float u=atan(d.x,-d.z)/6.2831853+.5;
 vec2 uv=vec2(u*3.+.53+clock*.00075,h*1.58+.21);
 vec4 f=texture2D(bank,uv);
 float grain=texture2D(bank,uv*vec2(6.3333333,6.4)).a-.5;
 float noise=f.b-.5;
 vec3 light=normalize(vec3(sin(degree),elevation,-cos(degree)));
 float dist=length(light-d);
 float near=exp(-dist*3.3);
 #ifdef OCEAN
   vec2 water=d.xz/max(.13,h+.13)*vec2(.41,.62);
   float beam=texture2D(bank,vec2(u*7.+clock*.00097,.24+h*.08)).b;
   float ripples=texture2D(bank,water*.47+vec2(clock*.01,0.)).b;
   vec3 col=mix(vec3(.01,.19,.35),vec3(.025,.66,.74),smoothstep(-.31,.91,h+.12*beam));
   col+=near*(.46+.6*beam)*vec3(.5,1.,.86);
   col+=mix(vec3(.025,.11,.13),vec3(.58,.91,.76),smoothstep(.62,.86,ripples))*smoothstep(.08,.43,h);
   vec3 deepSea=vec3(.015,.028,.184)+vec3(.037,.285,.37)*smoothstep(-.16,.71,h);
   col=mix(col,deepSea+col*.31,moon*.82);
   if(storm>.001){
     vec4 billow=texture2D(bank,vec2(u*3.-clock*.012,h*2.6+noise*.18));
     float shelf=.21+.15*noise+.064*billow.b;
     float cloud=smoothstep(.05,.79,billow.b)*smoothstep(shelf+.12,shelf+.36,h);
     vec3 cold=mix(vec3(.042,.237,.411),vec3(.43,.79,.882),smoothstep(shelf-.34,shelf+.053,h)*(.46+.31*billow.g));
     col=mix(col,cold+cloud*.19,storm*.59);
   }
 #else
   vec3 col=mix(gold,mid,smoothstep(.025,.31,h));
   col=mix(col,deep,smoothstep(.08,.49,h+.08*noise));
   col=mix(col,haze,1.-smoothstep(-.045,.071,h));
   float rim=exp(-8.*dist);
   #ifdef TUNDRA
     col=mix(mix(vec3(.094,.26,.394),deep,smoothstep(.058,.37,h)),gold,rim*.49);
     col+=vec3(.18,.13,.06)*rim;
   #else
     col=mix(col,deep,.51*smoothstep(.26,1.21,dist));
     col+=near*vec3(.21,.115,.016)+vec3(.29,.24,.06)*rim;
   #endif
   col=mix(col,mix(vec3(.36,.34,.56),vec3(.027,.034,.16),smoothstep(-.06,.37,h)),moon);
   vec3 flare=mix(vec3(1.,.71,.2),vec3(.48,.69,1.),moon);
   vec3 lamp=mix(disc,vec3(.84,.95,1.),moon);
   col+=flare*(.42*exp(-16.*dist)+.043*near);
   // A stable azimuth grid keeps even the faintest stars fixed to the dome.
   if(moon>.08 && h>.034) {
     vec2 grid=vec2(u*526.,h*86.);
     vec4 skyNoise=texture2D(bank,(floor(grid)+.5)/vec2(1024.,256.));
     float seed=skyNoise.a;
     vec2 point=fract(grid)-.22-.56*fract(seed*vec2(97.,351.));
     float mag=smoothstep(.902,.992,seed);
     float twinkle=.84+.16*sin(clock*2.4+seed*391.);
     float r=length(point);
     float core=1.-smoothstep(.012,.079+.075*mag,r);
     float halo=1.-smoothstep(.02,.31,r);
     vec3 star=mix(vec3(.66,.81,1.),vec3(1.,.93,.72),fract(seed*29.));
     float band=h-.276+.126*sin(u*12.56637-.78);
     float galaxy=exp(-abs(band+.038*noise)*20.)*f.b;
     vec3 lights=star*(core+.22*halo)*mag*twinkle+vec3(.145,.217,.33)*galaxy;
     // Occasional meteor, a tapered streak with a short luminous head.
     float age=mod(clock,19.);
     if(age<1.45){
       float bearing=-.13+.51*sin(floor(clock/19.)*5.43);
       float dx=fract(u-.5-bearing*.159155+.5)-.5;
       float x=dx*6.2831853+.29-age*.54;
       float y=h-.252+.088*age+x*.163;
       float tail=smoothstep(-.235,.0,x)*(1.-smoothstep(.0,.007,x));
       float flash=smoothstep(.0,.31,age)*(1.-smoothstep(.84,1.45,age));
       lights+=vec3(.64,.89,1.)*flash*(tail*(1.-smoothstep(.0,.0038,abs(y)))+.5*exp(-length(vec2(x,y))*104.));
     }
     col+=lights*smoothstep(.034,.16,h)*smoothstep(.076,.33,dist)*smoothstep(.08,.84,moon);
   }
   #ifdef TUNDRA
     float arc=sin(u*31.4159+.21*clock+sin(u*50.265-.16*clock))*.055;
     float curtain=h-.205-arc-.048*sin(u*81.68141+clock*.13+arc*12.);
     float shimmer=texture2D(bank,vec2(u*18.+h*.83-clock*.006,.6)).b;
     float lightwave=smoothstep(-.013,.006,curtain)*(1.-smoothstep(.0,.113,curtain));
     col+=mix(vec3(.02,.78,.52),vec3(.08,.29,.58),smoothstep(.0,.088,curtain))*lightwave*(.47+shimmer*.47+.27*moon);
     col+=.56*vec3(.0,.63,.53)*exp(-abs((h-.28+arc-.04*sin(u*37.699-clock*.17))*36.))*(.34+shimmer);
   #endif
   vec3 underside=mix(deep,mid,.22+near*.63);
   vec3 cloudLight=mix(mid,haze,.34+.56*near)+near*vec3(.14,.17,.015);
   #ifdef TUNDRA
    underside=mix(deep,mid,.53);
    cloudLight=mix(mid,vec3(.99,.58,.45),.66);
   #endif
   float p=texture2D(bank,uv*vec2(1.33333333,.88)-vec2(.15+clock*.0014,.0)).g;
   float c=f.r+.037*grain;
   float heightMask=smoothstep(.026,.088,h)*(1.-smoothstep(.4,.496,h));
   float edge=smoothstep(.395,.46,c)*(1.-smoothstep(.46,.55,c));
   vec3 lit=mix(cloudLight,underside,.63*smoothstep(.45,.52,c)+.25*smoothstep(.63,.66,c)+.12*smoothstep(.82,.86,c));
   lit+=edge*.43*flare*(.17+.83*near);
   vec3 dim=mix(vec3(.28,.29,.53),vec3(.085,.089,.237),smoothstep(.38,.7,c));
   float weatherMask=heightMask*(1.-.74*rim);
   #ifdef TUNDRA
    weatherMask*=.89*(1.-smoothstep(.08,.21,h));
   #endif
   col=mix(col,mix(cloudLight,dim,moon),smoothstep(.46,.5,p)*.44*weatherMask);
   col=mix(col,mix(lit,dim,moon),smoothstep(.413,.454,c)*weatherMask);
   col+=.18*rim*flare;
   float rad=mix(.060,.043,moon);
   #ifdef TUNDRA
    rad=.045;
   #endif
   col=mix(col,lamp+noise*.035,1.-smoothstep(rad-.0007,rad+.0007,dist));
   // Streaks across the lower limb of the sun.
   col=mix(col,mix(gold,dim,moon),.54*smoothstep(.54,.61,p)*(1.-smoothstep(.035,.127,h)));
   vec4 range=texture2D(ridges,vec2(u+drift*.003,.5));
   vec4 adj=texture2D(ridges,vec2(u+drift*.003+.0018,.5));
   float mountain=range.r*.207-.022;
   float foothill=range.g*.096-.018;
   float ridge=range.b*.06-.012;
   float facet=smoothstep(-.02,.05,adj.r-range.r+noise*.04);
   vec3 face=vec3(.65,.30,.24)+vec3(.26,.18,.055)*facet;
   vec3 base=vec3(.55,.24,.22),front=vec3(.44,.162,.17);
   #ifdef SAVANNA
    float plateau=smoothstep(.53,.61,range.a);
    mountain=.019+.073*range.r+plateau*(.032+.032*range.g);
    foothill=.013+range.b*.070;
    ridge=.004+range.g*.047;
    face+=.048*step(.68,texture2D(ridges,vec2(3.*u-h*.047,.5)).g);
   #endif
   #ifdef TUNDRA
    // Jagged high glacial chain with slanting creases on the snow line.
    float ax=u+drift*.003;
    float a1=1.-2.*abs(fract(ax*17.+.26+range.b*.22)-.5);
    float a2=1.-2.*abs(fract(ax*32.+range.r*.65)-.5);
    float a3=1.-2.*abs(fract(ax*57.+range.a*.43)-.5);
    mountain=.023+.058*range.r+a1*.087+a2*.044+a3*.018+.011*noise+.002*grain;
    foothill=.014+range.b*.095+a2*.039+a3*.016+.007*noise;
    ridge=range.a*.091-.016;
    float creaseUV=ax*5.+abs(mountain-h)*.253;
    vec3 cr=texture2D(ridges,vec2(creaseUV+.012*noise,.5)).rgb;
    float crease=cr.x*.68+cr.y*.18+cr.z*.14+.12*noise;
    float sunlight=smoothstep(.01,.12,a1-a2*.65+crease*.9-.72);
    float snow=smoothstep(.062,.075,h-.20*(mountain-h)+.13*(crease-.47)+.014*noise);
    face=mix(vec3(.08,.194,.352),mix(vec3(.25,.42,.68),vec3(1.,.82,.73),sunlight),snow);
    face+=.14*step(.56,crease)*snow+.07*step(.62,cr.y);
    base=mix(vec3(.046,.15,.279),vec3(.31,.49,.7),smoothstep(.067,.107,foothill+h*.27+noise*.046+cr.y*.03));
    front=vec3(.018,.086,.19);
   #endif
   #ifdef SKY
    mountain=range.g*.21-.044;
    foothill=range.b*.145-.038;
    ridge=range.a*.091-.029;
    face=vec3(.38,.31,.53)+vec3(.25,.1,.04)*facet;
    base=vec3(.247,.243,.41);
    front=vec3(.195,.16,.355);
   #endif
   #ifdef ANCIENT
    mountain=pow(range.r,2.)*.16+.035;
    // Off-axis crater and a leeward plume. Lava stays pinned to the cone as the camera turns.
    float axis=d.x*cos(crater)+d.z*sin(crater);
    float peak=.194;
    float alt=h-peak;
    float off=abs(axis);
    float peakSide=peak-pow(max(.0,off-.034),.77)*.292+.015*noise+.002*grain;
    float smokeRadius=.017+max(0.,alt)*.88;
    vec2 smokeUV=vec2(axis*1.72+.1,h*2.-clock*.076);
    float soot=texture2D(bank,smokeUV).b+.36*texture2D(bank,smokeUV*1.75).b;
    float smokeDist=abs(axis-.58*max(0.,alt)-sin(alt*31.-clock*.7)*.008)/smokeRadius;
    float smoke=(1.-smoothstep(.36,.99,smokeDist-.74*(soot-.63)))*smoothstep(-.017,.023,alt);
    float heat=exp(-length(vec2(axis,alt*1.45))*18.);
    col=mix(col,mix(vec3(.132,.076,.161),vec3(.48,.137,.142),soot),smoke*.9);
    col+=vec3(1.,.406,.057)*heat*(.67+soot*.51);
    foothill=range.b*.14-.014;
    ridge=range.a*.088-.012;
    face=vec3(.38,.30,.37)+vec3(.18,.08,.03)*facet;
    base=vec3(.18,.31,.29);
    front=vec3(.065,.188,.18);
    if(peakSide>mountain) {
      float slope=max(0.,-alt);
      float ravine=(axis+noise*.025)/(.056+slope*1.92);
      float scar=abs(sin(ravine*16.+noise*.48+axis*33.+grain*.1));
      float hot=(1.-smoothstep(.022,.089,scar))*smoothstep(-.168,.0,alt);
      float crack=smoothstep(.22,.92,scar);
      float channel=1.-smoothstep(.03,.064,abs(axis+noise*.056+slope*1.06));
      face=mix(vec3(.11,.095,.17),vec3(.31,.135,.196),crack)+noise*.079;
      face+=vec3(1.,.27,.014)*((.73+channel)*hot+heat*.82+channel*.14);
      mountain=peakSide;
    }
   #endif
   vec3 land=mix(face,base,silhouette(foothill,h));
   land=mix(land,front,silhouette(ridge,h));
   land=mix(land,haze,.095+.33*near+.16*(1.-smoothstep(.0,.1,h)));
   land=mix(land,land*vec3(.21,.26,.52)+vec3(.042,.058,.151),moon);
   #ifdef TUNDRA
    land+=flare*rim*.15;
   #else
    land+=flare*rim*.36;
   #endif
   col=mix(col,land,silhouette(max(ridge,max(foothill,mountain)),h));
   col=mix(col,mix(haze,vec3(.34,.32,.55),moon),1.-smoothstep(-.1,.026,h));
   // The broad storm edge arrives before the near-field wind and precipitation.
   float intensity=max(storm,wet);
   if (intensity>.001) {
     vec2 weatherUV=vec2(u*2.-clock*.0049,h*1.74+u*2.);
     vec4 cloud=texture2D(bank,weatherUV);
     float layer=cloud.b*.57+noise*.23+f.b*.33+cloud.r*.1;
     float bottom=.313-.248*intensity+.133*(layer-.5);
     float pressure=smoothstep(bottom-.068,bottom+.074,h);
     float volume=smoothstep(.056,.66,layer);
     vec3 high=vec3(.156,.179,.328), low=vec3(.604,.59,.643);
     #ifdef SAVANNA
       high=mix(vec3(.385,.18,.194),high,wet);
       low=mix(vec3(.977,.68,.285),vec3(.588,.66,.762),wet);
     #endif
     #ifdef TUNDRA
       high=vec3(.225,.32,.47);
       low=vec3(.676,.781,.862);
     #endif
     #ifdef ANCIENT
       high=vec3(.157,.069,.128);
       low=vec3(.627,.315,.242);
     #endif
     vec3 cloudPaint=mix(low,high,pressure*(.74+.21*volume));
     cloudPaint*=1.-moon*vec3(.53,.54,.33);
     float beam=1.-smoothstep(.02,.137,dist);
     cloudPaint+=flare*rim*.18+near*.065;
     float coverage=.245+.60*pressure+.096*volume;
     #ifdef ANCIENT
       coverage*=1.-.55*heat;
     #endif
     col=mix(col,cloudPaint,coverage*intensity*(1.-.62*beam));
     #if defined(SKY) || defined(SAVANNA)
       // A soft glow inside the clouds, never a full-screen lightning flash.
       float glowTime=mod(clock,8.8);
       float glow=smoothstep(2.,2.35,glowTime)*(1.-smoothstep(2.35,3.24,glowTime));
       col+=vec3(.124,.132,.213)*pressure*wet*glow*volume;
     #endif
   }
 #endif
 gl_FragColor=vec4(col+grain*.022,1.);
}
`
const moonSun = new T.Color('#d7e2ff')
export class Sky {
  mesh: T.Mesh<T.SphereGeometry, T.ShaderMaterial>
  private ridges = ranges()
  private palette
  private bank = cloudField()
  constructor(
    public scene: T.Scene,
    public r: Run,
    public lights: Light
  ) {
    this.palette = worlds[r.world.id]
    const [deep, mid, gold, haze, disc] = this.palette
    const mat = new T.ShaderMaterial({
      defines: { [r.world.id.toUpperCase()]: 1 },
      side: T.BackSide,
      depthWrite: false,
      uniforms: {
        ...lights,
        bank: { value: this.bank },
        clock: { value: 0 },
        ridges: { value: this.ridges },
        degree: { value: 0 },
        crater: { value: 0 },
        elevation: { value: 0 },
        storm: { value: 0 },
        wet: { value: 0 },
        drift: { value: 0 },
        deep: { value: srgb(deep) },
        mid: { value: srgb(mid) },
        gold: { value: srgb(gold) },
        haze: { value: srgb(haze) },
        disc: { value: srgb(disc) },
      },
      vertexShader: `varying vec3 dir;
        void main(){dir=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);gl_Position.z=gl_Position.w*.999999;}`,
      fragmentShader: fragment,
    })
    this.mesh = new T.Mesh(new T.SphereGeometry(270, 30, 20), mat)
    this.mesh.renderOrder = 20
    this.mesh.frustumCulled = false
    scene.add(this.mesh)
  }
  frame(cam: T.Camera, prologue = false, motion = true) {
    const { r, lights: l } = this,
      n = r.night,
      t = r.progress,
      w = r.world.id
    const storm = stormStrength(r)
    const wet = rainStrength(r)
    const front = Math.max(storm, wet)
    const u = this.mesh.material.uniforms
    const warm = w === 'savanna' || w === 'ancient'
    const az =
      (prologue ? Math.atan2(-cam.matrixWorld.elements[8], cam.matrixWorld.elements[10]) : 0) +
      (prologue ? 0.245 : 0.176) +
      0.077 * Math.sin(t * 17.9) -
      0.21 * n
    const elevation =
      (w === 'ocean' ? 0.46 : w === 'tundra' ? 0.185 : prologue ? 0.133 : 0.113) +
      n * 0.031 +
      0.01 * Math.sin(t * 14.7)
    l.clock.value = r.elapsed
    u.clock.value = motion ? r.elapsed : 0
    l.moon.value = n
    l.sea.value = Number(w === 'ocean')
    l.bounce.value.set(w === 'ocean' ? '#427fc4' : warm ? '#e87d34' : '#cadaee').lerp(nightMist, n)
    l.sun.value
      .set(
        Math.sin(az),
        w === 'ocean' ? 1.2 : 0.54 + elevation * 0.4 - 0.044 + 0.08 * Math.sin(t * 8),
        -Math.cos(az)
      )
      .normalize()
    l.tint.value
      .set(this.palette[5])
      .multiplyScalar(warm ? 1.49 : 1.23)
      .lerp(moonTint, n)
      .lerp(moonSun, wet * 0.45)
      .multiplyScalar(1 - front * 0.29)
    l.fill.value
      .set(this.palette[6])
      .lerp(nightFill, n * 0.72)
      .multiplyScalar(1.0 - n * 0.32)
    l.mist.value
      .set(this.palette[7])
      .lerp(w === 'ocean' ? midnightWater : nightMist, n * 0.97)
      .lerp(weatherTint[w], storm * (0.72 - 0.38 * n))
      .lerp(moonSun, wet * 0.18)
      .multiplyScalar(1 - front * 0.17)
    const far = w === 'ocean' ? 84 : 125
    l.horizon.value.set((w === 'ocean' ? 9 : 17) - front * 6, far * (1 - front * 0.35))
    u.degree.value = az
    u.crater.value = prologue ? az + 0.192 : 0.17
    u.elevation.value = elevation
    u.storm.value = storm
    u.wet.value = wet
    u.drift.value = Math.sin(t * 7) + 0.07 * r.x
    this.mesh.position.copy(cam.position)
  }
  dispose() {
    this.bank.dispose()
    this.ridges.dispose()
    this.mesh.geometry.dispose()
    this.mesh.material.dispose()
    this.mesh.removeFromParent()
  }
}
