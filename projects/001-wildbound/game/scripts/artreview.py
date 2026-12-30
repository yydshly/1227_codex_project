"""Visual regression snapshots at real gameplay locations. Use with the local Vite server."""
from pathlib import Path
import sys, json
from playwright.sync_api import sync_playwright

folders = Path('checks')
folders.mkdir(exist_ok=True)

def compare(label, world, marks, w=1280, h=720, grade='high', lens='follow'):
    with sync_playwright() as p:
        browser = p.chromium.launch(args=['--enable-unsafe-swiftshader'])
        page=browser.new_page(viewport={'width':w,'height':h})
        page.set_default_timeout(20000)
        errors=[]
        page.on('pageerror',lambda msg:errors.append(str(msg)[:440]))
        page.on('console',lambda msg:errors.append(msg.text[:800]) if msg.type=='error' else None)
        def hook(route):
            resp = route.fetch()
            route.fulfill(response=resp,body=resp.text()+'\nwindow.inspectRun=()=>session;')
        page.route('**/src/main.ts*',hook)
        page.route_web_socket('**/*',lambda ws:ws.on_message(lambda _data:None))
        page.goto('http://127.0.0.1:5192/')
        page.evaluate("async()=>{window.driver=(await import('/tests/driver.ts')).pilot}")
        for k in ['setup','challenge']:page.locator('[data-action='+k+']').first.click()
        page.fill('#route-code','WD1-'+world+'-352110')
        page.press('#route-code','Enter')
        page.wait_for_selector('.hud')
        page.evaluate("""([grade,lens])=>{
          const s=inspectRun()
          s.pause()
          s.p.quality=grade
          s.view.framing=lens
          s.resize()
          window.observe=dest=>{
            const r=s.r,v=s.view
            while(r.s<dest&&r.state==='running'){
              const cmd=r.s<14?{axis:0,vertical:0}:driver(r)
              for(let i=0;i<5;i++)r.step(.025,cmd)
              if(r.state==='choosing')r.choose(r.choices[0])
              v.camera()
            }
            s.paint()
            return [r.world.title,Math.round(r.s),r.group.length,v.render.info.render.calls,v.render.info.render.triangles]
          }
        }""",[grade,lens])
        for dest in marks:
            print(page.evaluate('v=>observe(v)',dest),flush=True)
            page.wait_for_timeout(440)
            page.screenshot(path=str(folders/(label+'-'+str(dest)+'.jpg')),quality=95)
            assert not errors,errors
        browser.close()

if __name__=='__main__':
    args=sys.argv[1:]
    compare(args[0],args[1],[int(i) for i in args[2].split(',')],int(args[3]) if len(args)>3 else 1280,
       int(args[4]) if len(args)>4 else 720,*(args[5:]))
