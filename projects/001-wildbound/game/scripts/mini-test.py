"""Browser substitution of host primitives. No platform account, upload, ads or device code."""
from pathlib import Path
from playwright.sync_api import sync_playwright
import sys
def smoke(kind,w=390,h=844,gl1=False):
    target='tt' if kind=='douyin' else 'wx'
    with sync_playwright() as pw:
        b=pw.chromium.launch(args=['--enable-unsafe-swiftshader'])
        page=b.new_page(viewport={'width':w,'height':h})
        page.set_default_timeout(17500)
        errors=[]
        page.on('pageerror',lambda e:errors.append(str(e)[:300]))
        page.on('console',lambda m:errors.append(m.text[:400]) if m.type=='error' else None)
        page.goto('http://127.0.0.1:5192/release/'+kind+'/game.json')
        code=(Path('release')/kind/'game.js').read_text('utf-8')
        mount="""([target,code,gl1])=>{
            document.open();document.write('<!doctype html><html><style>body{margin:0}canvas{display:block;width:100vw;height:100vh}</style><body></body></html>');document.close()
            const hook=window.hook={};window.labels=[];window.targets=[];window.voices=[];window.seen=new Set()
            let canvas=null
            const host=window[target]={
             createCanvas(){const v=document.createElement('canvas')
               if(!canvas){
                 document.body.append(v);canvas=v
                 if(gl1){
                   const native=v.getContext.bind(v)
                   v.getContext=(kind,opt)=>kind==='webgl2'?null:native(kind,opt)
                 }
               }
               else{
                 const ctx=v.getContext('2d')
                 const fn=ctx.fillText.bind(ctx)
                 const clear=ctx.clearRect.bind(ctx)
                 ctx.clearRect=(...a)=>{window.labels=[];window.targets=[];clear(...a)}
                 ctx.fillText=(s,x,y,...a)=>{window.seen.add(s);window.labels.push(s);window.targets.push([s,x,y]);fn(s,x,y,...a)}
               }
               return v
             },
             getStorageSync:k=>localStorage.getItem(k),setStorageSync:(k,v)=>localStorage.setItem(k,v),
             getSystemInfoSync:()=>({windowWidth:innerWidth,windowHeight:innerHeight,pixelRatio:1.5,safeArea:{top:37,bottom:innerHeight-30}}),
             createImage:()=>new Image(),createInnerAudioContext:()=>{
               const clip=new Audio()
               clip.addEventListener('playing',()=>{
                 if(clip.src.endsWith('narrator.mp3'))window.voices.push(clip.currentTime)
               })
               return clip
             },
             loadFont:s=>{const f=new FontFace('Brush','url('+s+')');f.load().then(v=>document.fonts.add(v));return 'Brush'},
             showModal:e=>console.error(JSON.stringify(e))
            }
            for (const name of ['TouchStart','TouchEnd','TouchMove','TouchCancel','Hide','Show','WindowResize'])host['on'+name]=fn=>hook[name]=fn
            // Run the bundle in a closure without common DOM globals. Only host primitives capture a browser reference.
            const globals=['window','document','localStorage','HTMLCanvasElement','HTMLImageElement','Image','navigator','Audio']
            const start=new Function(target,'requestAnimationFrame','cancelAnimationFrame','self',...globals,code)
            start(host,requestAnimationFrame.bind(window),cancelAnimationFrame.bind(window),{})
        }"""
        page.evaluate(mount,[target,code,gl1])
        def wait(label):
            try:page.wait_for_function('s=>labels.some(v=>v.includes(s))',arg=label)
            except Exception:
                print('FAILED',label,errors,page.evaluate('window.labels'))
                raise
        def painted(label):
            # A transient HUD message may already have faded by the time
            # Chromium finishes presenting a shader-heavy frame.
            page.wait_for_function('s=>[...seen].some(t=>t.includes(s))',arg=label)
        def touch(x,y,key='tap',idx=1):
            page.evaluate("""([x,y,k,i])=>{const e={changedTouches:[{clientX:x,clientY:y,identifier:i}]}
            if(k==='tap'){hook.TouchStart(e);hook.TouchEnd(e)}else hook[k](e)}""",[x,y,key,idx])
            page.wait_for_timeout(170)
        def click(label):
            wait(label)
            x,y=page.evaluate("s=>(targets.find(([t])=>t===s)||targets.find(([t])=>t.includes(s))).slice(1)",label)
            touch(x,y)
        def tape():return page.evaluate("JSON.parse(localStorage.getItem('wildbound:checkpoint:1'))")
        def heard(line):
            at=page.evaluate("async line=>(await import('/src/data/narration.ts')).narration[line][0]",line)
            page.wait_for_function("a=>voices.some(t=>Math.abs(t-a)<0.65)",arg=at)
        def snap(mark, settle=110):
            # Text-only checks cannot detect a lost GL surface or a blank title frame.
            page.wait_for_function("""()=>{const canvas=document.querySelector('canvas')
             return !(canvas.getContext('webgl2') || canvas.getContext('webgl')).isContextLost()}""")
            if settle:page.wait_for_timeout(settle)
            mark_path=Path('checks')/(target+'-'+mark+'.jpg')
            shot=page.screenshot(path=str(mark_path),quality=92)
            assert len(shot)>9600,(target,gl1,mark,len(shot))
        wait('开始迁徙');page.wait_for_timeout(500);snap('title')
        def reset_gl():
            page.evaluate("""()=>{
              const canvas=document.querySelector('canvas')
              const gl=canvas.getContext('webgl2') || canvas.getContext('webgl')
              const ext=gl.getExtension('WEBGL_lose_context')
              if(!ext)throw Error('Missing test extension')
              window.didRestore=false
              canvas.addEventListener('webglcontextrestored',()=>window.didRestore=true,{once:true})
              canvas.addEventListener('webglcontextlost',()=>setTimeout(()=>ext.restoreContext(),175),{once:true})
              ext.loseContext()
            }""")
            page.wait_for_function('window.didRestore')
        reset_gl();snap('redraw')
        click('旁白开');wait('旁白关')
        page.reload();page.evaluate(mount,[target,code,gl1])
        click('旁白关');wait('旁白开')
        touch(311,112);wait('开始今日挑战');snap('challenge')
        touch(48,61);wait('开始迁徙')
        touch(346,620);wait('冰雪远征')
        touch(180,700);wait('选择领队');snap('leader')
        click('动作指南');wait('跳过障碍');snap('guide');click('返回')
        touch(125,270);touch(211,760);wait('族群')
        click('跳跃')
        touch(155,500,'TouchStart')
        touch(262,772,'TouchStart',2)
        touch(205,500,'TouchMove');page.wait_for_timeout(420);snap('play')
        heard('tundra')
        touch(262,772,'TouchEnd',2);touch(205,500,'TouchEnd')
        wait('躲避扑击');snap('rush')
        reset_gl();wait('旅途暂停');snap('gpu-pause')
        assert tape()['config']['action'] and sum(bool(row[3]&8) for row in tape()['movement'])==1
        click('动作指南');wait('限时采集');click('返回')
        touch(141,462);wait('族群')
        page.evaluate('hook.Hide();hook.Show()');wait('旅途暂停');snap('pause')
        page.evaluate('hook.Hide()')
        previous=tape()
        page.reload()
        page.evaluate(mount,[target,code,gl1])
        wait('旅途暂停');painted('已恢复')
        assert tape()==previous
        touch(141,462);wait('族群')
        touch(346,73);wait('旅途暂停')
        click('离开本局');wait('开始迁徙')
        touch(60,778);wait('万物图鉴');snap('atlas')
        # Feed an authentic input tape into the unmodified bundle. Reopen at a choice,
        # then just before arrival to cover settlement, currency, cosmetics and retry.
        page.evaluate("""async()=>{
          const [{Journey,CHECKPOINT},{parseRoute}]=await Promise.all([
            import('/src/core/checkpoint.ts'),import('/src/core/challenge.ts')
          ])
          const j=new Journey({...parseRoute('WD1-AQ1-352110'),lineage:1}), r=j.r
          let pause
          while(r.s<r.path.length-6){
            if(r.state==='choosing'){
              if(!pause)pause=j.snapshot()
              j.choose(r.choices[0])
            }
            if(r.state!=='running')throw Error('Invalid fixture at '+r.s)
            const ahead=r.active.filter(i=>!i.used&&i.s>r.s&&i.s<r.s+24)
            const goal=ahead.find(i=>i.kind==='supply')||ahead.find(i=>i.kind==='ally'||i.kind==='rare'||i.kind==='food')
            const river=r.path.rivers.find(a=>a.from-20<r.s&&a.to>r.s)
            if(r.stray||r.hunt)j.call()
            const x=river?.lane??goal?.x??0
            const v=x-r.x-r.vx*.12
            const cmd={axis:Math.abs(v)>.7?Math.sign(v):0,brake:false,vertical:0,sprint:false,
               gather:ahead.some(i=>['hunter','rock','ambush'].includes(i.kind)&&i.s-r.s<7)}
            for(let i=0;i<6;i++)j.step(cmd)
          }
          if(!pause)throw Error('Missing choice')
          sessionStorage.setItem('fixture',j.snapshot())
          localStorage.setItem(CHECKPOINT,pause)
        }""")
        page.reload();page.evaluate(mount,[target,code,gl1])
        wait('选择成长');snap('choice')
        touch(141,345);wait('族群')
        assert not page.evaluate("labels.includes('跳跃')"),'Legacy checkpoint changed'
        page.evaluate("hook.Hide();localStorage.setItem('wildbound:checkpoint:1',sessionStorage.getItem('fixture'))")
        page.reload();page.evaluate(mount,[target,code,gl1])
        wait('旅途暂停')
        touch(141,462);wait('返回家园')
        page.wait_for_timeout(1000)
        wait('抵达雨季草甸')
        assert not page.evaluate("labels.some(s=>s.includes('观看激励视频'))")
        snap('result')
        def saved():return page.evaluate("JSON.parse(localStorage.getItem('wildbound:fieldbook:1'))")
        profile=saved()
        assert profile['wins']==1 and len(profile['records'])==1
        assert profile['records'][0]['distance']==1010 and profile['amber']>=18
        assert not page.evaluate("localStorage.getItem('wildbound:checkpoint:1')")
        touch(284,721);wait('开始迁徙')
        touch(306,774);wait('潮汐足迹')
        touch(300,242)
        assert saved()['skin']=='aqua' and saved()['amber']==profile['amber']-18
        page.reload();page.evaluate(mount,[target,code,gl1])
        wait('开始迁徙');touch(185,775);wait('1010 m');snap('book')
        touch(188,135);wait('族群');wait('跳跃')
        assert saved()['runs']==1 and saved()['skin']=='aqua'
        assert not saved()['records'][0].get('story')
        # Produce a second input tape with the very same route, now as a family
        # journey. Both story choices and growth offers must survive replays.
        cut=page.evaluate("""async alternative=>{
          hook.Hide()
          const [{Journey,CHECKPOINT},{inheritance},{household},{pilot}]=await Promise.all([
            import('/src/core/checkpoint.ts'),import('/src/core/story.ts'),
            import('/src/core/family.ts'),import('/tests/driver.ts')
          ])
          const profile=JSON.parse(localStorage.getItem('wildbound:fieldbook:1'))
          const world='savanna', starter='gnu',family=household(profile,world,starter)
          const j=new Journey({world,starter,mode:'quick',seed:352110,action:true,lineage:family.generation,family,
            history:inheritance(profile,world,starter)}),r=j.r
          let first, prompt, scenes=0, growth=0
          const saved=new Set()
          while(r.s<r.path.length-6) {
            const kind=r.action.arena?.kind ?? (r.action.barrier?'barrier':'')
            if(kind && !saved.has(kind)){
              saved.add(kind)
              const start=j.snapshot()
              sessionStorage.setItem(kind,start)
              if(kind===(alternative?'defend':'gather')){
                // Never touch the controls. Keep a short tape ending on the
                // final second to exercise a genuine time-out in the release.
                const idle=Journey.resume(start)
                let late
                while(idle.r.action.arena && idle.ticks-j.ticks<2400){
                  if((idle.ticks-j.ticks)%90===0)late=idle.snapshot()
                  idle.step({axis:0,vertical:0,brake:false,gather:false,sprint:false})
                }
                if(idle.r.action.arena || idle.r.action.good)throw Error('Idle arena did not fail')
                sessionStorage.setItem('idle',late)
              }
            }
            if(r.state==='choosing'){
              if(r.story.pending){
                if(!first){first=j.snapshot();prompt=r.story.pending}
                scenes++
                if(!j.decide(Number(alternative && r.story.pending.kind==='danger')))throw Error('Story choice rejected')
              } else {j.choose(r.choices[0]);growth++}
            }
            if(r.state!=='running')throw Error('Invalid family fixture at '+r.s)
            const cmd=pilot(r,'active',()=>j.call())
            for(let i=0;i<8;i++)j.step(cmd)
          }
          if(!first || scenes<3 || !growth || saved.size!==3)throw Error('Story, action or growth missing')
          sessionStorage.setItem('homeward',j.snapshot())
          localStorage.setItem(CHECKPOINT,first)
          return prompt
        }""",gl1)
        page.reload();page.evaluate(mount,[target,code,gl1]);wait(cut['title'])
        for opt in cut['options']:
            wait(opt['title']);wait(opt['cost'][:7])
        before=tape()
        page.wait_for_timeout(850)
        snap('story')
        assert not page.evaluate('window.voices.length')
        if gl1:
            page.set_viewport_size({'width':w,'height':650});page.evaluate('hook.WindowResize()')
            wait(cut['title']);snap('compact')
            page.set_viewport_size({'width':w,'height':h});page.evaluate('hook.WindowResize()')
        page.evaluate('hook.Hide();hook.Show()')
        click('暂停');wait('旅途暂停')
        assert tape()['ticks']==before['ticks']
        click('继续旅程');wait(cut['title'])
        index=int(gl1)
        click(cut['options'][index]['title']);wait('族群')
        assert tape()['decisions'][-1]==[before['ticks'],'story'+str(index)]
        if not gl1:heard('share')
        click('暂停');click('沿途故事');wait(cut['options'][index]['title']);snap('journal')
        def reopen(fixture):
            page.evaluate("key=>{hook.Hide();localStorage.setItem('wildbound:checkpoint:1',sessionStorage.getItem(key))}",fixture)
            page.reload();page.evaluate(mount,[target,code,gl1]);click('继续旅程')
        reopen('gather')
        wait('限时采集');snap('gather');click('冲撞');wait('1 / 5')
        touch(75,740,'TouchStart');touch(110,706,'TouchMove')
        snap('steer');touch(110,706,'TouchEnd')
        click('暂停');wait('旅途暂停')
        rows=tape()['movement']
        assert any(row[1]>0.5 and row[2]>0.5 for row in rows[-5:])
        assert any(row[3]&8 for row in rows[-8:])
        page.reload();page.evaluate(mount,[target,code,gl1]);click('继续旅程')
        wait('限时采集');wait('1 / 5')
        reopen('barrier')
        wait('绿区时跳跃');snap('approach')
        page.wait_for_function("""()=>{
            if(!labels.includes('现在跳跃！'))return false
            const [,clientX,clientY]=targets.find(([name])=>name==='跳跃')
            const tap={changedTouches:[{identifier:2,clientX,clientY}]}
            hook.TouchStart(tap);hook.TouchEnd(tap)
            return true
        }""")
        painted('腾空中');snap('jump',0);painted('跃过倒木')
        reopen('defend')
        wait('护崽拦截');wait('挡在');snap('defend');click('冲撞')
        click('暂停');wait('旅途暂停')
        assert any(row[3]&8 for row in tape()['movement'][-3:])
        reopen('idle')
        painted('防线失守' if gl1 else '错过收获');wait('族群');snap('failed-arena')
        reopen('homeward')
        wait('返回家园');wait('回看故事');snap('family-result')
        heard('home')
        profile=saved()
        assert profile['runs']==2 and profile['wins']==2
        rec=profile['records'][0]
        assert rec['action']['wins']>0 and rec['action']['medals']>0 and rec['action']['best']>0
        assert rec['story']['next']==profile['stories']['gnu']
        assert rec['story']['ending']==('farewell' if gl1 else 'together')
        assert sum(1 for e in rec['story']['entries'] if e.get('choice'))>=3
        click('回看故事');wait('沿途故事');snap('chronicle')
        if page.evaluate("labels.includes('下一页')"):
            click('下一页');wait('上一页');snap('legacy')
        click('返回');click('返回家园')
        page.reload();page.evaluate(mount,[target,code,gl1]);click('迁徙手记')
        click('故事');wait('沿途故事');click('返回')
        click('重走');wait('族群');page.wait_for_timeout(570);snap('inherit')
        heard('inherit')
        click('暂停');wait('旅途暂停')
        assert tape()['config']['history']==rec['story']['next']
        # Follow the actual inherited family and pause at the marker left on
        # the previous expedition. The first choice should replay its memory.
        title=page.evaluate("""async()=>{
          hook.Hide()
          const [{Journey,CHECKPOINT},{pilot}]=await Promise.all([
            import('/src/core/checkpoint.ts'),import('/tests/driver.ts')
          ])
          const j=Journey.resume(localStorage.getItem(CHECKPOINT)),r=j.r
          while(r.story.pending?.kind!=='memory'){
            if(r.state==='choosing'){
              if(r.story.pending)j.decide(0)
              else j.choose(r.choices[0])
            }
            if(r.state!=='running')throw Error('Missing family trace')
            const cmd=pilot(r,'active',()=>j.call())
            for(let i=0;i<8;i++)j.step(cmd)
          }
          localStorage.setItem(CHECKPOINT,j.snapshot())
          return r.story.pending.title
        }""")
        page.reload();page.evaluate(mount,[target,code,gl1]);wait(title);snap('memory')
        click('循着旧迹')
        if gl1:heard('echo')
        else:
            wait('沿着长牙')
            assert not page.evaluate('window.voices.length')
        snap('echo')
        assert saved()['runs']==2
        print(kind,'webgl1' if gl1 else 'webgl2','PASS controls, restore, growth, arrival, cosmetic, retry, choices, chronicle, narration, inheritance, memory, rush, jump, gather, defend, timeout','errors',errors,flush=True)
        assert not errors
        b.close()
if __name__=='__main__':
    for name in sys.argv[1:] or ['douyin','wechat']:
        smoke(name)
        smoke(name,gl1=True)
