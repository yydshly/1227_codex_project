"""Compare the rendering load for a final-size moving group, via an isolated test response."""
from pathlib import Path
from playwright.sync_api import sync_playwright
import sys,json
Path('checks').mkdir(exist_ok=True)
args=sys.argv[1:] or ['aa','plain']
with sync_playwright() as p:
    b=p.chromium.launch(args=['--enable-unsafe-swiftshader'])
    for config in args:
        pg=b.new_page(viewport={'width':1152,'height':720})
        errors=[]
        pg.on('pageerror',lambda e:errors.append(str(e)[:170]))
        pg.on('console',lambda m:errors.append(m.text[:250]) if m.type=='error' else None)
        def hook(route):
            resp=route.fetch()
            route.fulfill(response=resp,body=resp.text()+'\nwindow.test=()=>session;')
        pg.route('**/src/main.ts*',hook)
        pg.route_web_socket('**/*',lambda ws:ws.on_message(lambda _data:None))
        if config=='plain':
            pg.add_init_script("""{
              const get=HTMLCanvasElement.prototype.getContext
              HTMLCanvasElement.prototype.getContext=function(t,o){
                return get.call(this,t,t==='webgl2'?{...o,antialias:false}:o)
              }
            }""")
        pg.goto('http://127.0.0.1:5192/')
        for a in ['setup','challenge']:pg.locator('[data-action="'+a+'"]').first.click()
        pg.fill('#route-code','WD1-AQ1-352110')
        pg.press('#route-code','Enter')
        pg.wait_for_selector('.hud')
        pg.evaluate("""()=>{
          const s=test(),r=s.r
          s.pause()
          s.auto=.76
          s.view.cut=true
          r.active=[];r.nextItem=r.path.items.length
          for(const a of r.world.animals.slice(0,7))r.recruit(a.id,26,0)
          s.view.span=Math.sqrt(r.group.length-4)
          for(const m of r.group){m.x=m.ox;m.s=m.os}
          s.resize()
        }""")
        info=pg.evaluate("""async()=>{
          const s=test(),r=s.r
          const cmd={axis:0,vertical:0,sprint:false,gather:false,brake:false}
          const frames=[],start=performance.now()
          let t0=0,count=0
          for(let i=0;i<90;i++){
            await new Promise(requestAnimationFrame)
            r.step(.025,cmd)
            s.paint()
            if(i===12)t0=performance.now()
            if(i>12){frames.push(s.view.render.info.render.triangles);count++}
          }
          return {count,elapsed:(performance.now()-start)/1000,fps:Math.round(1000*count/(performance.now()-t0)*10)/10,herd:r.group.length,
            triangles:Math.round(frames.reduce((a,b)=>a+b,0)/frames.length),calls:s.view.render.info.render.calls,
            antialias:s.view.render.getContext().getContextAttributes().antialias}
        }""")
        print(config,json.dumps(info),flush=True)
        pg.screenshot(path='checks/benchmark-'+config+'.jpg',quality=94)
        assert not errors,errors
        pg.close()
    b.close()
