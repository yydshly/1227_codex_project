"""Hunt, teach and hand over at normal speed using keyboard and mouse, with an optional movie.
Start Vite on port 5196. The observer only reads state for aiming and assertions.
"""
from pathlib import Path
from datetime import datetime
from playwright.sync_api import sync_playwright
from base64 import b64decode
import time,subprocess,json,argparse
out=Path('checks')/('pride-'+datetime.now().strftime('%Y%m%d-%H%M%S'))
out.mkdir(parents=True)
print(out,flush=True)
parser=argparse.ArgumentParser(description=__doc__)
parser.add_argument('--port',type=int,default=5196)
parser.add_argument('--film',action='store_true')
args=parser.parse_args()
capture=args.film
size={'width':1280,'height':720}
with sync_playwright() as pw:
 browser=pw.chromium.launch(channel='msedge',args=['--autoplay-policy=no-user-gesture-required'])
 page=browser.new_page(viewport=size,**({'record_video_dir':out,'record_video_size':size} if capture else {}))
 page.set_default_timeout(18000)
 errors=[]
 page.on('pageerror',lambda e:errors.append(str(e)))
 page.on('console',lambda e:errors.append(e.text[:180]) if e.type=='error' else None)
 def observe(route):
  response=route.fetch()
  route.fulfill(response=response,body=response.text()+'\nwindow.field=()=>range;window.sound=music;')
 page.route('**/src/main.ts*',observe)
 page.route_web_socket('**/*',lambda s:s.on_message(lambda d:None))
 page.goto(f'http://127.0.0.1:{args.port}/')
 page.wait_for_selector('.lion-door')
 page.wait_for_timeout(600)
 page.evaluate("""()=>{
    const save=Math.random
    window.restore=()=>Math.random=save
    Math.random=()=>42/4294967295
    window.trace=[]
    window.where=()=>{let p=field().s.animals[0];return [p.x,p.z]}
    window.statusNow=()=>{const s=field().s;return [s.t,...where(),s.weather,s.eco.step,s.eco.trips.length,s.eco.target,s.food,s.water,s.animals.find(a=>a.role==='young').age,s.pride.range,s.pride.alert,s.pride.meat,s.pride.trial,s.home,s.generation,s.status,s.prompt,s.alert,s.feed].map(x=>typeof x==='number'?+x.toFixed(1):x)}
 }""")
 page.locator('.lion-door').click()
 page.wait_for_selector('.f-game')
 page.evaluate("restore()")
 if capture:
  page.evaluate("""()=>{
   const bus=sound.ctx.createMediaStreamDestination()
   sound.output.connect(bus)
   window.chunks=[];window.rec=new MediaRecorder(bus.stream,{mimeType:'audio/webm;codecs=opus',audioBitsPerSecond:128000})
   rec.ondataavailable=e=>chunks.push(e.data)
   rec.start()
  }""")
 start=time.monotonic()
 marks={}
 def snap(n):
  ts=round(time.monotonic()-start,2)
  marks[n]=ts
  print(n,ts,page.evaluate('statusNow()'),flush=True)
  page.screenshot(path=out/(n+'.jpg'),quality=95)
 def pause(ms):page.wait_for_timeout(ms)
 def tap(key,hold=220):
  page.keyboard.press(key);pause(hold)
 def read(expr):
  return page.evaluate("()=>{const s=field().s,l=s.pride,p=s.animals[0],e=s.eco,k=s.animals.find(a=>a.role==='young');return "+expr+"}")
 def mark(home=False):
  pair=read("""(()=>{const a="""+("s.sites[s.home]" if home else "s.animals.find(v=>v.id===l.prey)")+"""
  if(!a)return null
  const t=field().hud.markers.hotspots.find(({point:b})=>Math.hypot(a.x-b.x,a.z-b.z)<.75)
  if(!t)return null
  const [x,y,r,b]=t.box;return [(x+r)/2,(y+b)/2]})()""")
  if pair:page.mouse.click(*pair)
  return pair
 def pursue(i,trial=False):
  if not read("l.sneak"):tap("Space",320)
  tap('r',170)
  for n in range(115):
   if read("l.ready && (s.hint.includes('发令')&&!s.hint.includes('等')&&s.care<=0)" if trial else 'l.ready'):
    snap('aim'+str(i))
    if read('!l.ready'):continue
    tap('f' if trial else 'j',180)
    snap('jump'+str(i))
    pause(630)
    if read('!!l.trial' if trial else 'l.meat>0'):return
   if not mark():
    if read("s.call===0"):tap('r',100)
    elif not read("s.destination"):
     page.keyboard.down('w');pause(260);page.keyboard.up('w')
   pause(350)
  raise AssertionError("Cannot catch prey")
 def home(i):
  for n in range(100):
   if read("l.atDen"):break
   if read("s.alert.includes('抢食')&&s.care<=0"):
    if i==1:snap("thief")
    tap("f",160)
   if not read("s.destination"):mark(True)
   pause(300)
  assert read("l.atDen")
  pause(950)
  snap("den"+str(i))
 def route():
  target=read('e.target')
  assert target>=0
  button=page.locator('[data-free=guide]:visible').first
  for n in range(105):
   if read('e.target')!=target:return
   if not read('s.destination'):
    if not button.is_visible():return
    button.click(timeout=2500)
   pause(285)
  raise AssertionError(('Cannot reach marker',target))
 def drink():
  if read("s.prompt.includes('饮水')"):tap('e',1200)
 def practice():
  # The story and both field lessons share the HUD route button. The second
  # lesson needs a timed call after the hyena enters defensive range.
  for i in range(30):
   assert read("s.status==='playing'&&s.t<275")
   if read('k.age===1&&e.trips.length===2&&e.step===4'):return
   if read("e.target>=0&&(e.step<3||e.outing>=0)"):
    route()
    pause(720)
    tap('e',350)
    for n in range(32):
     if not read('e.enemy'):break
     if read('s.animals.some(a=>a.id===e.enemy&&Math.hypot(a.x-p.x,a.z-p.z)<12)'):
      tap('r',300)
     pause(155)
    snap('lesson'+str(i))
   else:
    if read('e.target>=0&&!s.destination'):route()
    pause(4200)
  raise AssertionError('Maturity not reached')
 try:
  pause(900);snap('lion')
  for i in range(1,6):
   pursue(i);snap('catch'+str(i))
   drink()
   home(i)
   for n in range(5):
    if not read('l.meat'):break
    tap('e',1300)
   if read('l.shared&&!l.follow'):
    page.wait_for_function('field().s.care<=0')
    tap('f',1100)
   snap('share'+str(i))
   if read('l.shared===3&&l.taught'):break
  assert read("l.shared===3&&l.taught&&l.follow&&k.age<1")
  practice()
  snap('adult')
  assert read('e.firePassed&&e.springs.length&&e.refuge.length')
  pursue('cub',True);snap('trial');home('cub')
  for n in range(6):
   if read("s.status==='victory'"):break
   tap('e',900)
  snap('succession')
  assert read("s.generation===2&&s.status==='victory'&&l.skills.length===1&&e.story==='elephant'")
  pause(1200)
  page.locator('[data-free=resume]:visible').first.click()
  pause(900);snap('newpride');tap('g',750);snap('lineage');pause(700)
 except Exception:
  snap('error')
  print(errors)
  raise
 if capture:
  end=time.monotonic()
  raw=page.evaluate("""async()=>{
   await new Promise(res=>{rec.onstop=res;rec.stop()})
   return await new Promise(ok=>{const f=new FileReader();f.onload=()=>ok(f.result.split(',')[1]);f.readAsDataURL(new Blob(chunks))})
  }""")
  (out/'bus.webm').write_bytes(b64decode(raw))
  video=page.video
  marks.update(duration=end-start)
 page.close()
 if capture:
  tail=time.monotonic()-end
  movie=video.path()
  duration=float(subprocess.check_output(['ffprobe','-v','error','-show_entries','format=duration','-of','csv=p=0',str(movie)]))
  offset=max(0,duration-marks['duration'])
  marks.update(offset=offset,tail=tail)
  (out/'timing.json').write_text(json.dumps(marks))
  subprocess.run(['ffmpeg','-loglevel','error','-ss',str(offset),'-i',str(movie),'-i',str(out/'bus.webm'),'-map','0:v','-map','1:a','-t',str(marks['duration']),'-vcodec','libx264','-pix_fmt','yuv420p','-crf','19','-preset','fast','-acodec','aac','-b:a','160k','-movflags','+faststart',str(out/'Pride.mp4')],check=True)
 browser.close()
 assert not errors,errors
 print('PASS',flush=True)
