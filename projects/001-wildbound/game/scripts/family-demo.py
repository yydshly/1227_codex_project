"""Rehearse/capture the real family journey. Vite development server on 5192.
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
out=Path('checks')/('family-'+datetime.now().strftime('%Y%m%d-%H%M%S'))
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
    pg.set_default_timeout(17500)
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
    act('family:gnu')
    pg.wait_for_timeout(500)
    snap('first')
    act('dismiss')
    if capture:
        pg.evaluate("""()=>{
          const m=gameTest().music,dest=m.ctx.createMediaStreamDestination()
          m.output.connect(dest)
          window.chunks=[];window.rec=new MediaRecorder(dest.stream,{mimeType:'audio/webm;codecs=opus',audioBitsPerSecond:192000})
          rec.ondataavailable=e=>chunks.push(e.data)
          rec.start()
        }""")
    start=time.monotonic()
    if capture:
        pg.evaluate("""()=>{let last='';window.timings=[];const start=performance.now()
        const watch=()=>{const {session:s,dialog,page,music}=gameTest()
          const state=[s?.r.story?.pending?.kind||'',music.line??'',dialog,page].join('/')
          if(last!==state){timings.push([+(0.001*(performance.now()-start)).toFixed(2),state]);last=state}
          requestAnimationFrame(watch)
        }
        requestAnimationFrame(watch)}""")
    hold(470)
    act('go')
    wait("gameTest().session?.r.s>1")
    pg.evaluate("restore()")
    wait("!gameTest().session.view.opening")
    def decide(scene,idx,tag=None,delay=3150):
        wait("gameTest().session?.r.story?.pending?.kind==='"+scene+"'&&gameTest().dialog==='story'")
        hold(delay*.56)
        snap(tag or scene)
        hold(delay*.44)
        act('decide:'+str(idx))
        wait("!gameTest().dialog")
    if not capture:step(64)
    decide('share',0)
    hold(4400)
    if mobile:act('comfort')
    else:pg.keyboard.press('f')
    wait("gameTest().session.r.care===1")
    hold(1200);snap('care');hold(1450)
    step(151)
    wait('gameTest().session.r.stray?.id===1')
    hold(1850);snap('lost')
    assert pg.evaluate("gameTest().music.stems.get('score')?.name??''")==''
    if mobile:act('comfort')
    else:pg.keyboard.press('e')
    wait("gameTest().session.r.rescuedYoung")
    hold(1840);snap('rescue');hold(3140)
    step(218)
    wait("gameTest().session.r.careCooldown===0")
    act('comfort')
    wait("gameTest().session.r.care===2")
    pg.keyboard.down('Space')
    if not capture:step(240)
    wait("gameTest().session.r.s>=241")
    snap('river')
    if capture:wait("gameTest().session.r.s>=259")
    pg.keyboard.up('Space')
    step(305)
    decide('learn',1)
    if capture:
        wait("gameTest().music.line==='guard'")
        wait("!gameTest().music.reading")
    else:hold(5100)
    step(496)
    hold(1500);snap('night');hold(1410)
    step(700)
    decide('danger',1,delay=4150)
    hold(2300);snap('farewell');hold(4050)
    step(930)
    decide('home',0)
    hold(1850)
    step(994)
    hold(790);snap('rain')
    wait("gameTest().session?.endDelay>=2.85")
    snap('arrival')
    print(pg.evaluate('gameTest().p.ancestry[0]'),flush=True)
    assert pg.evaluate("localStorage.getItem('wildbound:checkpoint:1')") is None
    pg.wait_for_selector('.report')
    hold(885);snap('report')
    assert pg.evaluate("gameTest().p.lines.gnu.generation===2"),errors
    gift=pg.evaluate("gameTest().p.lines.gnu.gift")
    hold(2100); act('chronicle')
    hold(1250);snap('album')
    pg.evaluate("""()=>{for(const el of document.querySelectorAll('.chronicle,.chronicle-entries,.chronicle *'))
      if(el.scrollHeight>el.clientHeight+20)el.scrollTo({top:el.scrollHeight,behavior:'smooth'})}""")
    hold(2100);snap('pages')
    act('dismiss')
    hold(670)
    pg.evaluate("Math.random=()=>.2801223")
    act('succeed')
    pg.evaluate("restore()")
    wait("gameTest().session?.r.family.generation===2")
    assert pg.evaluate("gameTest().session.r.family.leader==='栗子'&&gameTest().session.r.foalName==='麦穗'")
    if gift=='heart':assert pg.evaluate("gameTest().session.r.shield===1")
    wait("!gameTest().session.view.opening")
    hold(870);snap('second');hold(2780)
    assert pg.evaluate("gameTest().session.r.story.source.lesson==='guard' && gameTest().session.r.story.trace?.name==='长牙'")
    step(65)
    decide('share',1,'visitor',1600)
    step(310)
    decide('learn',0,'lesson',1700)
    step(700)
    decide('memory',0,delay=4300)
    hold(2020);snap('echo');hold(3280)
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
    if not capture:step(717)
    act('comfort')
    act('pause')
    pg.reload()
    pg.wait_for_selector('[data-action=resume]')
    assert pg.evaluate("gameTest().session.r.family.generation===2 && gameTest().session.r.care===1")
    act('quit');act('home');act('journal');act('family')
    if gift=='heart':assert '守望' in pg.locator('.kin-book').inner_text()
    act('dismiss');act('home');act('camp')
    pg.wait_for_timeout(680);snap('camp')
    act('family:gnu')
    assert '栗子' in pg.locator('.kin-book').inner_text()
    if capture:tail=time.monotonic()-end
    pg.close()
    if capture:movie=video.path()
    browser.close()
    assert not errors, errors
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
    keys=[s for s,name in trace if '//story/play' in name or name in ('///report','/share//play','/guard//play','/farewell//play','/echo//play')]
    if cuts:
        gaps=[min(cuts,key=lambda t:abs(t-offset-s))-s for s in keys]
        center=statistics.median(gaps)
        close=[v for v in gaps if abs(v-center)<.24]
        if len(close)>=6:offset=max(0,statistics.median(close))
        print('video anchors', len(close), 'of',len(keys),flush=True)
    elapsed=probe(wav)
    print('clip start',offset,'play time',duration,'audio',elapsed,flush=True)
    subprocess.run(['ffmpeg','-v','error','-n','-ss',str(offset),'-i',movie,'-i',wav,'-map','0:v','-map','1:a',
        '-t',str(min(duration,elapsed)),'-vf','fade=t=in:d=0.28,fade=t=out:st=%.3f:d=0.6'%(duration-.68),
        '-af','afade=t=in:d=0.24,afade=t=out:st=%.3f:d=0.72'%(duration-.85),
        '-c:v','libx264','-preset','fast','-crf','20','-threads','6','-pix_fmt','yuv420p','-c:a','aac','-b:a','192k',
        '-movflags','+faststart',out/'Family.mp4'],check=True)
