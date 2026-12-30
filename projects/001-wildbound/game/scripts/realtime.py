"""Real-time browser run. Test-only access reads state, all actions use keyboard events and buttons."""
from pathlib import Path
from datetime import datetime
from playwright.sync_api import sync_playwright
import json,sys,time,subprocess
CODE=sys.argv[1] if len(sys.argv)>1 else 'WD1-AQ1-352110'
WIDTH=int(sys.argv[2]) if len(sys.argv)>2 else 1152
HEIGHT=int(sys.argv[3]) if len(sys.argv)>3 else 720
Path("checks").mkdir(exist_ok=True)
edge='--edge' in sys.argv
record='--record' in sys.argv
label=CODE+('-edge' if edge else '')+('-record' if record else '')
recording=Path('checks')/('capture-'+datetime.now().strftime('%Y%m%d-%H%M%S-%f'))
if record:recording.mkdir()
with sync_playwright() as pw:
    b=pw.chromium.launch(channel='msedge' if edge else None,args=[] if edge else ['--enable-unsafe-swiftshader'])
    size={'width':WIDTH,'height':HEIGHT}
    pg=b.new_page(viewport=size,**({'record_video_dir':recording,'record_video_size':size} if record else {}))
    print(pg.evaluate("""()=>{const gl=document.createElement("canvas").getContext("webgl2"); const ext=gl.getExtension('WEBGL_debug_renderer_info');return ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL):'WebGL 2'}"""),flush=True)
    errors=[]
    pg.on('pageerror',lambda e:errors.append(str(e)[:350]))
    pg.on('console',lambda m:errors.append(m.text[:240]) if m.type=='error' else None)
    def hook(route):
        resp=route.fetch()
        route.fulfill(response=resp,body=resp.text()+'\nwindow.observe=()=>({session,dialog,page});')
    pg.route('**/src/main.ts*',hook)
    pg.route_web_socket('**/*',lambda ws:ws.on_message(lambda _data:None))
    pg.goto('http://127.0.0.1:5192/')
    def click(key):
        pg.locator('[data-action="'+key+'"]').first.click()
    click('setup')
    if CODE=='family':
        click('mode:quick')
        pg.evaluate("()=>{window.previousRandom=Math.random;Math.random=()=>.2801223}")
        click('go')
        pg.evaluate("()=>{Math.random=previousRandom}")
    else:
        click('challenge')
        pg.fill('#route-code',CODE)
        click('join-route')
    pg.wait_for_selector('.hud')
    pg.evaluate("""()=>{
      const held=new Set()
      const press=(code,on)=>{
        if(held.has(code)===on)return
        if(on)held.add(code)
        else held.delete(code)
        document.dispatchEvent(new KeyboardEvent(on?'keydown':'keyup',{key:code,code,cancelable:true,bubbles:true}))
      }
      const start=performance.now()
      let last=0,frames=0,lastInput=0
      window.series=[]
      const sample=()=>{
        const current=observe(),s=current.session
        if(!s)return
        const r=s.r,t=performance.now()
        frames++
        if(!last)last=t
        if(t-last>=5000){
          const info=s.view.render.info
          series.push({wall:Math.round((t-start)/1000),simulated:+r.elapsed.toFixed(2),herd:r.group.length,
            wins:r.action?.wins,combo:r.action?.combo,trial:r.action?.title,distance:Math.round(r.s),fps:+(1000*frames/(t-last)).toFixed(2),calls:info.render.calls,
            triangles:info.render.triangles,width:document.querySelector('#world').width,
            programs:info.programs.length,geometries:info.memory.geometries})
          frames=0;last=t
        }
        if(current.dialog==='story'){
          for(const k of [...held])press(k,false)
          const pick=r.story.pending.kind==='danger'?1:0
          if(s.storySeconds>=1.25)document.querySelector('[data-action="decide:'+pick+'"]')?.click()
        }else if(current.dialog==='choice'){
          for(const k of [...held])press(k,false)
          const cards=[...document.querySelectorAll('.talent')]
          if(cards.length)(cards.find(x=>/天生护甲|远行储备|丰饶之地/.test(x.innerText))||cards[0]).click()
        }else if(current.dialog==='pause')document.querySelector('[data-action=resume]').click()
        else if(r.state==='running'&&t-lastInput>110){
          lastInput=t
          const action=r.action,field=action?.arena
          if(field){
            const gap=p=>Math.hypot(p.x-field.x,p.z-field.z)
            const aim=field.kind==='gather'?field.pickups.filter(p=>!p.taken).sort((a,b)=>gap(a)-gap(b))[0]:
              field.foe&&!field.foe.stun?field.foe:{x:0,z:0}
            for(const k of ['ShiftLeft','Space','KeyX'])press(k,false)
            if(aim){
              const dx=aim.x-field.x-field.dx*.15,dz=aim.z-field.z-field.dz*.15
              press('KeyA',dx<-.66);press('KeyD',dx>.66)
              press('KeyS',dz<-.66);press('KeyW',dz>.66)
              if(!action.cooldown&&gap(aim)>4.1&&(field.kind==='gather'||field.foe&&!field.foe.stun)){
                press('KeyJ',true);press('KeyJ',false)
              }
            }
            requestAnimationFrame(sample)
            return
          }
          press('KeyS',false)
          if(action?.barrier&&action.barrier.s>r.s&&(action.barrier.s-r.s)/r.v<.68&&action.cooldown===0){
            press('KeyJ',true);press('KeyJ',false)
          }
          if(!r.config.challenge&&r.foal&&!r.stray&&!r.careBlock&&r.water>32&&r.elapsed>9){
            press('KeyF',true);press('KeyF',false)
          }
          const danger=i=>['rock','fire','hunter','ambush'].includes(i.kind)
          const near=r.active.filter(i=>!i.used&&i.s>=r.s-1&&i.s<r.s+24)
          const bad=near.find(i=>danger(i)&&Math.abs(i.x-r.x)<i.r+2&&i.s-r.s<9)
          const find=k=>near.find(i=>i.kind===k)
          const goal=(r.water<75&&find('supply'))||find('ally')||find('rare')||find('cover')||find('food')||find('supply')
          const ford=r.path.rivers.find(i=>i.from-21<r.s&&i.to>r.s)
          const target=action?.rush?action.rush.x+(action.rush.x>0?-7:7):ford?.lane??goal?.x??0
          const altitude=ford?.deep??goal?.y??0
          const dx=target-r.x-r.vx*.12
          press('KeyA',dx<-.82);press('KeyD',dx>.82)
          press('KeyW',r.planes&&r.vertical<altitude-.15);press('KeyX',r.planes&&r.vertical>altitude+.15)
          press('Space',!!bad&&!['ambush','hunter'].includes(bad.kind)&&r.heat<.5)
          press('ShiftLeft',!action?.rush&&!!bad&&['ambush','hunter'].includes(bad.kind)&&r.energy>16)
          if(r.stray||r.hunt||(find('ally')&&Math.abs(find('ally').x-r.x)>8)){
            press('KeyE',true);press('KeyE',false)
          }
        }
        requestAnimationFrame(sample)
      }
      requestAnimationFrame(sample)
    }""")
    began=time.monotonic()
    while not pg.locator('.report').count() and time.monotonic()-began<500:
        pg.wait_for_timeout(2000 if record else 10000)
        state=pg.evaluate("()=>({page:observe().page,sample:series[series.length-1]})")
        print(state,flush=True)
    rows=pg.evaluate("series")
    name="checks/realtime-"+label
    Path(name+'.json').write_text(json.dumps(rows,indent=2))
    pg.screenshot(path=name+'.jpg',quality=92)
    assert pg.locator('.report').count() and rows and not errors,errors
    print(pg.locator('.report').inner_text(),flush=True)
    if CODE=='family':
        assert pg.locator('[data-action=succeed]').count() and '栗子' in pg.locator('.history').inner_text()
        click('succeed')
        pg.wait_for_function("observe().session?.r.family.generation===2 && observe().session.r.foalName==='麦穗'")
        print('next generation PASS')
    print('mean browser fps',round(sum(a['fps'] for a in rows)/len(rows),1),'errors',errors)
    if record:
        pg.wait_for_timeout(1100)
        video=pg.video
        pg.close()
        webm=video.path()
    b.close()
if record:
    dest=recording/'Wildbound-Playthrough.mp4'
    subprocess.run(['ffmpeg','-hide_banner','-loglevel','error','-nostdin','-n','-i',str(webm),
                    '-c:v','libx264','-crf','17','-pix_fmt','yuv420p','-preset','fast','-threads','5',
                    '-movflags','+faststart',str(dest)],check=True)
    print(dest)
