"""Capture the game's title composition and five in-engine gameplay screens with Playwright."""
from pathlib import Path
from playwright.sync_api import sync_playwright
import sys
BASE='http://127.0.0.1:5192/'
OUT=Path('release/press')
OUT.mkdir(exist_ok=True,parents=True)
targets={'savanna':('AQ1',24),'tundra':('IQ1',241),'ocean':('OQ3',32),'sky':('SQ1',188),'ancient':('PQ1',228)}
def covers(browser):
    page=browser.new_page()
    page.goto(BASE)
    page.wait_for_selector('.brand')
    page.add_style_tag(content="""
    .embark,.library,.chapter,.tools{display:none!important}
    .brand{inset:0!important;width:auto!important;transform:none!important;position:absolute}
    .brand h1{position:absolute;left:6.5%;top:47%;transform:translateY(-50%);width:33vw}
    .brand .han{font-size:16.5vw}
    .brand .latin{font-size:2.28vw}
    .brand .wings{right:-2%;top:-6%}
    #backdrop:after{background:linear-gradient(90deg,#210d13cb,transparent 54%)}
    @media (min-aspect-ratio: 23/10){
      .brand h1{width:37vw;left:4%;top:50%}
      .brand .han{font-size:20vw}
      .brand .latin{font-size:2.6vw;margin-top:.22em}
      #backdrop{background-position:50% 49%}
    }
    @media(max-aspect-ratio:1/1){
      #backdrop{background-position:54% 50%}
      #backdrop:after{background:linear-gradient(180deg,#210d1399,transparent 45%)}
      .brand h1{width:48vw;left:5vw;top:14.6%}
      .brand .han{font-size:21.5vw}
      .brand .latin{font-size:3vw}
    }
    """)
    for name,w,h in [('small',462,174),('header',920,430),('main',1232,706),('vertical',748,896)]:
        page.set_viewport_size({'width':w,'height':h})
        page.evaluate('document.fonts.ready')
        page.wait_for_timeout(330)
        page.screenshot(path=str(OUT/(name+'.png')))
    page.close()
def shot(browser,name,letter,metres):
    page=browser.new_page(viewport={'width':1920,'height':1080})
    errors=[]
    page.on('pageerror',lambda e:errors.append(str(e)[:250]))
    def hook(route):
        res=route.fetch()
        route.fulfill(response=res,body=res.text()+'\nwindow.sessionForShot=()=>session;')
    page.route('**/src/main.ts*',hook)
    page.goto(BASE)
    page.evaluate("async()=>{window.driver=(await import('/tests/driver.ts')).pilot}")
    for cmd in ['setup','challenge']:page.locator('[data-action='+cmd+']').first.click()
    page.fill('#route-code','WD1-'+letter+'-352110')
    page.press('#route-code','Enter')
    page.wait_for_selector('.hud')
    info=page.evaluate("""dest=>{
        const s=sessionForShot(),r=s.r
        s.pause()
        while(r.s<dest&&r.state==='running'){
          const cmd=r.s<14?{axis:0,vertical:0}:driver(r)
          for(let j=0;j<5;j++)r.step(.025,cmd)
          if(r.state==='choosing')r.choose(r.choices[0])
          s.view.camera()
        }
        s.p.quality='high';s.resize()
        return [r.world.title,Math.round(r.s),r.group.length,r.weather]
    }""",metres)
    page.wait_for_timeout(640)
    page.screenshot(path=str(OUT/('game-'+name+'.jpg')),quality=95)
    print('Gameplay capture',info,flush=True)
    assert not errors,errors
    page.close()
with sync_playwright() as pw:
    b=pw.chromium.launch(args=['--enable-unsafe-swiftshader'])
    if len(sys.argv)==1 or 'covers' in sys.argv:covers(b)
    for name,(letter,metres) in targets.items():
        if len(sys.argv)==1 or name in sys.argv:shot(b,name,letter,metres)
    b.close()
