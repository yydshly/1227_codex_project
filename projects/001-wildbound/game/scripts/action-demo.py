"""Film the action encounters in a real journey. Vite development server on 5192.
--film records the game and captures its own post-compressor Web Audio bus.
No UI overlays are added. The jumps between scenes simulate all skipped ticks.
"""
from pathlib import Path
from datetime import datetime
from playwright.sync_api import sync_playwright
from base64 import b64decode
import subprocess,sys,time,re,statistics
capture='--film' in sys.argv
mobile='--phone' in sys.argv
out=Path('checks')/('action-'+datetime.now().strftime('%Y%m%d-%H%M%S'))
out.mkdir(parents=True)
print(out,flush=True)
size={'width':390,'height':844} if mobile else {'width':1280,'height':720}
def probe(file):
    return float(subprocess.check_output(['ffprobe','-v','error','-show_entries','format=duration','-of','csv=p=0',file]))
with sync_playwright() as pw:
    browser=pw.chromium.launch(channel='msedge',args=['--autoplay-policy=no-user-gesture-required'])
    pg=browser.new_page(viewport=size,has_touch=mobile,**({'record_video_dir':out,'record_video_size':size} if capture else {}))
    errors=[]
    pg.on('pageerror',lambda msg:errors.append(str(msg)[:320]))
    pg.on('console',lambda m:errors.append(m.text[:260]) if m.type=='error' else None)
    pg.set_default_timeout(28000)
    def hook(route):
        resp=route.fetch()
        route.fulfill(response=resp,body=resp.text()+'\nwindow.gameTest=()=>({session,dialog,p,page,music});')
    pg.route('**/src/main.ts*',hook)
    pg.route_web_socket('**/*',lambda ws:ws.on_message(lambda d:None))
    pg.goto('http://127.0.0.1:5192/')
    def wait(test): pg.wait_for_function(test)
    def act(key):
        button=pg.locator('[data-action="'+key+'"]').first
        if mobile: button.tap()
        else: button.click()
    def snap(n):
        if capture and n not in ['setup','first']:
            print(n,round(time.monotonic()-start,2),flush=True)
        pg.screenshot(path=out/(n+'.jpg'),quality=94)
    def step(s):
        if pg.evaluate("gameTest().dialog==='choice'"):pg.locator('.talent').first.click()
        print(pg.evaluate('s=>hop(s)',s),flush=True)
    def hold(t):pg.wait_for_timeout(t if capture else min(t,470))
    pg.evaluate("""async()=>{
      window.driver=(await import('/tests/driver.ts')).pilot
      const rng=Math.random; Math.random=()=>.2801223
      window.restore=()=>Math.random=rng
      window.hop=dest=>{
        const {session:s}=gameTest(),r=s.r,v=s.view,j=s.journey
        while(r.state==='running'&&r.s<dest&&j.ticks<18000){
          const cmd=driver(r,'active',()=>j.call())
          for(let i=0;i<6&&r.s<dest;i++)j.step(cmd)
          if(r.state==='choosing'&&!r.story?.pending)j.choose(['shelter','magnet','grace','reserve'].find(x=>r.choices.includes(x))??r.choices[0])
          v.camera()
        }
        s.last=performance.now()
        return [r.config.seed,r.s,r.group.length,r.bond,r.care,r.state]
      }
    }""")
    act('setup');act('mode:quick')
    wait("gameTest().music.ctx?.state==='running'")
    pg.wait_for_timeout(480)
    snap('setup')
    if capture:
        pg.evaluate("""()=>{
          const m=gameTest().music,dest=m.ctx.createMediaStreamDestination()
          m.output.connect(dest)
          window.chunks=[];window.rec=new MediaRecorder(dest.stream,{mimeType:'audio/webm;codecs=opus',audioBitsPerSecond:192000})
          rec.ondataavailable=e=>chunks.push(e.data)
          rec.start()
        }""")
    start=time.monotonic()
    pg.evaluate("""()=>{
        const now=performance.now()
        window.timings=[]
        window.stamp=name=>timings.push([+(0.001*(performance.now()-now)).toFixed(2),name])
        const held=new Set()
        function press(code,on){
          if(on===held.has(code))return
          if(on)held.add(code);else held.delete(code)
          document.dispatchEvent(new KeyboardEvent(on?'keydown':'keyup',{key:code,code,cancelable:true,bubbles:true}))
        }
        const tap=k=>{press(k,true);press(k,false)}
        let last='',lastKey=0
        window.stopDriving=false
        function drive(){
          if(stopDriving)return
          requestAnimationFrame(drive)
          const {session:s,dialog}=gameTest()
          if(!s)return
          const r=s.r,a=r.action,q=a.rush,f=a.arena,b=a.barrier
          const state=r.story?.pending?.kind||f?.kind||'play'
          if(state!==last){
            stamp(state==='play'&&last?({share:'resume',gather:'return',defend:'closing'}[last]||'play'):state)
            last=state
          }
          if(dialog){
            for(const k of [...held])press(k,false)
            return
          }
          if(r.elapsed-lastKey<.05)return
          lastKey=r.elapsed
          let dx=0,dz=0
          if(q){
            const sign=q.x>0?-1:1
            dx=q.duration-q.time>.62?q.x+sign*6.7-r.x-r.vx*.12:0
          }else if(f){
            const gap=p=>Math.hypot(p.x-f.x,p.z-f.z)
            const goal=f.kind==='gather'?f.pickups.filter(p=>!p.taken).sort((a,b)=>gap(a)-gap(b))[0]:
              f.foe&&!f.foe.stun?f.foe:{x:0,z:-1}
            if(goal){
              dx=goal.x-f.x-f.dx*.095;dz=goal.z-f.z-f.dz*.095
              if(f.kind==='defend'&&goal===f.foe&&Math.hypot(goal.x,goal.z)>7.1){dx=0;dz=0}
            }
          }else{
            dx=(r.s>104?-3:0)-r.x-r.vx*.12
            if(r.stray)tap('KeyE')
            if(b&&b.s>r.s&&b.s-r.s<r.v*.64&&!a.cooldown)tap('KeyJ')
          }
          press('KeyA',dx<-.57);press('KeyD',dx>.57)
          press('KeyS',dz<-.57);press('KeyW',dz>.57)
          if(f&&!a.cooldown&&Math.hypot(dx,dz)>4.8){
            if(f.kind==='gather'&&f.score%2===1||f.kind==='defend'&&f.foe&&!f.foe.stun)tap('KeyJ')
          }
        }
        requestAnimationFrame(drive)
    }""")
    hold(360)
    act('go')
    wait("gameTest().session?.r.s>0")
    pg.evaluate("()=>{restore();window.r=gameTest().session.r;window.a=r.action}")
    wait('a.rush?.wave===1&&a.rush.time<1.96')
    snap('attack')
    wait('a.rush?.wave===2&&a.rush.time<.68')
    snap('escape')
    wait("gameTest().dialog==='story'")
    assert pg.evaluate("r.story.pending.kind==='share'")
    hold(1800)
    act('decide:0')
    wait("a.arena?.kind==='gather'&&a.arena.time<14.3")
    snap('gather')
    wait('!a.arena')
    hold(850)
    wait('r.s>155')
    wait("r.rescuedYoung&&!gameTest().music.line")
    wait('a.jump>1.54')
    snap('jump')
    wait("r.s>208")
    pg.evaluate("stamp('cut')")
    step(305)
    wait("gameTest().dialog==='story'")
    hold(1180)
    act('decide:0')
    step(339)
    wait("a.arena?.kind==='defend'&&a.arena.foe")
    snap('defend')
    wait("a.arena?.foe?.stun>0")
    snap('block')
    wait("!a.arena")
    print(pg.evaluate("()=>[a.best,a.wins,a.medals,r.story.entries.map(e=>e.title)]"),flush=True)
    assert pg.evaluate("a.wins>=3 && a.good")
    hold(1670)
    pg.evaluate("stopDriving=true")
    if capture:
        wav=out/'game.webm'
        end=time.monotonic()
        encoded=pg.evaluate("""async()=>{
          await new Promise(ok=>{rec.onstop=ok;rec.stop()})
          return await new Promise(ok=>{const f=new FileReader();f.onload=()=>ok(f.result.split(',')[1]);f.readAsDataURL(new Blob(chunks))})
        }""")
        wav.write_bytes(b64decode(encoded))
        pg_timing=pg.evaluate('timings')
        (out/'timing.txt').write_text(str(pg_timing), encoding='utf8')
        video=pg.video
    if capture:tail=time.monotonic()-end
    pg.close()
    if capture:movie=video.path()
    browser.close()
    assert not errors,errors
    print('PASS',flush=True)
if capture:
    # The browser may flush extra frames after recording stops. Calibrate the
    # two streams from several hard in-game cuts, including the first and
    # last decisions. Validate the timing visually before distributing.
    duration=end-start
    offset=max(0,probe(movie)-tail-duration)
    trace=pg_timing
    frames=subprocess.run(['ffmpeg','-v','info','-i',movie,'-vf',
        "scale=240:-2,select='gt(scene,0.18)',showinfo",'-an','-f','null','-'],capture_output=True,check=True)
    cuts=[float(v) for v in re.findall(rb'pts_time:([0-9.]+)',frames.stderr)]
    keys=[s for s,name in trace if name in ('play','share','gather','defend','resume','cut','return','closing')]
    if cuts:
        gaps=[min(cuts,key=lambda t:abs(t-offset-s))-s for s in keys]
        center=statistics.median(gaps)
        close=[v for v in gaps if abs(v-center)<.24]
        if len(close)>=5:offset=max(0,statistics.median(close))
        print('video anchors', len(close), 'of',len(keys),flush=True)
    elapsed=probe(wav)
    print('clip start',offset,'play time',duration,'audio',elapsed,flush=True)
    subprocess.run(['ffmpeg','-v','error','-n','-ss',str(offset),'-i',movie,'-i',wav,'-map','0:v','-map','1:a',
        '-t',str(min(duration,elapsed)),'-vf','fade=t=in:d=0.28,fade=t=out:st=%.3f:d=0.6'%(duration-.68),
        '-af','afade=t=in:d=0.24,afade=t=out:st=%.3f:d=0.72'%(duration-.85),
        '-c:v','libx264','-preset','fast','-crf','20','-threads','6','-pix_fmt','yuv420p','-c:a','aac','-b:a','192k',
        '-movflags','+faststart',out/'Action.mp4'],check=True)
