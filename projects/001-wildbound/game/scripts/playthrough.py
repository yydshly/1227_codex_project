"""Playwright smoke tests. Only the test response gets a reference to the session.
The regular DOM, rendering, controls and fixed-tick simulation remain in use."""
from pathlib import Path
from playwright.sync_api import sync_playwright
import sys,json
BASE='http://127.0.0.1:5192/'
def test(world='savanna',width=1280,height=800,mode='quick',full=True):
    with sync_playwright() as browser:
        b=browser.chromium.launch(args=['--enable-unsafe-swiftshader'])
        page=b.new_page(viewport={'width':width,'height':height},accept_downloads=True)
        page.set_default_timeout(12000)
        errors=[]
        page.on('pageerror',lambda e:errors.append(str(e)))
        page.on('console',lambda msg:errors.append(msg.text[:550]) if msg.type=='error' else None)
        def hook(route):
            resp=route.fetch()
            route.fulfill(response=resp,body=resp.text()+'\nwindow.gameTest=()=>({session,dialog,p,page});')
        page.route('**/src/main.ts*',hook)
        page.route_web_socket('**/*',lambda ws:ws.on_message(lambda _data:None))
        page.goto(BASE)
        page.evaluate("async ()=>{window.driver=(await import('/tests/driver.ts')).pilot; Math.random = ()=>0.2801223}")
        def click(cmd):
            page.locator('[data-action="'+cmd+'"]').first.click()
        def snap(s):
            page.wait_for_timeout(330)
            page.screenshot(path='checks/'+world+'-'+str(width)+'-'+s+'.jpg',quality=91)
        if world!='savanna':
            click('chapters');click('world:'+world)
        click('setup')
        click('mode:'+mode)
        click('go')
        page.wait_for_selector('#herd')
        if full:
            page.keyboard.down('d')
            page.wait_for_function('gameTest().session.r.x>1')
            page.keyboard.up('d')
            click('pause')
            t=page.evaluate('gameTest().session.r.elapsed')
            page.wait_for_timeout(250)
            assert page.evaluate('gameTest().session.r.elapsed')==t
            click('options');click('quality:light');click('dismiss')
            click('resume')
            click('photo')
            with page.expect_download() as img:
                click('capture')
            img.value.save_as('checks/'+world+'-photo.png')
            click('resume')
            page.evaluate('window.dispatchEvent(new Event("blur"))')
            page.wait_for_selector('[data-action=resume]')
            click('resume')
        # Increase throughput by evaluating many fixed ticks per screen paint.
        page.evaluate("""()=>{window.walk=(dest,stop=true)=>{
          const {session:s}=gameTest(),r=s.r
          while(r.state==='running'&&r.s<dest&&r.elapsed<990){
            const cmd=driver(r,'active',()=>s.journey.call())
            for(let j=0;j<8&&r.state==='running';j++)s.journey.step(cmd)
          }
          if(stop&&r.state==='running'){s.pause();s.view.span=Math.sqrt(Math.max(0,r.group.length-4));s.view.camX=r.x*.57;s.paint()}
          return {state:r.state,s:r.s,size:r.group.length,elapsed:r.elapsed}
        }}""")
        for loc in [.065,.235,.51,.85,1]:
            while True:
                info=page.evaluate("loc=>walk(gameTest().session.r.path.length*loc)",loc)
                print(world,loc,info,flush=True)
                if info['state']=='choosing':
                    kind=page.evaluate("gameTest().session.r.story?.pending?.kind")
                    if kind:
                        page.wait_for_selector('.story-scene')
                        if full:snap(kind)
                        click('decide:1' if kind=='danger' else 'decide:0')
                        continue
                    page.wait_for_selector('.talent')
                    if full:snap('choices')
                    page.locator('.talent').first.click()
                elif info['state']=='running':
                    snap(str(loc))
                    page.evaluate("gameTest().session.resume()");break
                else:break
            if info['state'] in ['won','lost']:break
        page.wait_for_selector('.report')
        snap('report')
        assert info['state']=='won',info
        if full:
            with page.expect_download() as card:
                click('postcard')
            card.value.save_as('checks/'+world+'-postcard.png')
            click('replay');page.wait_for_selector('#herd')
            click('pause');click('quit');click('home');click('journal')
            assert page.locator('.log-item').count()==1
            click('record:0');page.reload();click('journal')
            assert page.locator('.log-item').count()==1
        assert not errors,errors
        b.close()
if __name__=='__main__':test(*[int(s) if s.isdigit() else s for s in sys.argv[1:]])
