"""Unmodified offline release, isolated Edge profiles. Both modes and touch."""
from pathlib import Path
from playwright.sync_api import sync_playwright
import json
path=Path(__file__).resolve().parents[1]/'release'/'野渡.html'
audit=path.parents[1]/'checks'/'savanna'
audit.mkdir(parents=True,exist_ok=True)
def state(p):
    return json.loads(p.evaluate("localStorage.getItem('wildbound:savanna:1')"))
def journey(p):
    return json.loads(p.evaluate("localStorage.getItem('wildbound:checkpoint:1')"))
def locate(p,cmd):
    return p.locator('[data-free="'+cmd+'"]:visible').first
def run(p):
    def tap(cmd): locate(p,cmd).click()
    def title(cmd):p.locator('[data-action="'+cmd+'"]:visible').first.click()
    def snap(n):p.screenshot(path=audit/(n+'.jpg'),quality=93)
    title('savanna')
    p.wait_for_selector('.f-game')
    p.wait_for_timeout(680)
    snap('offline')
    p.keyboard.press('r')
    p.keyboard.press('f')
    tap('map')
    snap('offline-map')
    p.locator('[data-field-map]').click(position={'x':65,'y':47})
    tap('herd')
    p.fill('[data-name]','落日')
    tap('rename')
    tap('lesson:grass')
    tap('resume')
    p.wait_for_timeout(350)
    tap('pause')
    saved=state(p)
    assert saved['lesson']=='grass' and saved['recruited']==1 and saved['animals'][1]['name']=='落日'
    assert saved['waypoint']['x']<0
    with p.expect_download() as dl:tap('export')
    f=dl.value.path()
    assert json.loads(f.read_bytes())==saved
    tap('reset')
    tap('restart')
    tap('pause')
    assert not state(p)['recruited']
    p.on('dialog',lambda e:e.accept())
    def upload(raw):
        with p.expect_file_chooser() as chooser:tap('import')
        chooser.value.set_files(dict(name='草原存档.json',mimeType='application/json',buffer=raw))
    upload(f.read_bytes())
    p.wait_for_function("document.querySelector('#live').textContent.includes('已载入')")
    assert state(p)['recruited']==1
    upload(b'{"version":4}')
    p.wait_for_function("document.querySelector('#live').textContent.includes('无法识别')")
    assert state(p)['lesson']=='grass'
    tap('resume')
    p.mouse.click(675,390)
    p.wait_for_timeout(850)
    tap('pause')
    assert state(p)['animals'][0]['z']<25
    tap('home')
    p.reload()
    title('savanna')
    tap('herd')
    assert p.locator('[data-name]').input_value()=='落日'
    tap('observe:2')
    p.wait_for_timeout(800)
    snap('offline-memoir')
    tap('hide')
    assert p.locator('#screen').evaluate("e=>e.style.opacity==='0'")
    p.mouse.click(630,330)
    with p.expect_download() as image:tap('photo')
    assert image.value.path().read_bytes()[:4]==b'\x89PNG'
    tap('camera')
    tap('pause')
    tap('home')
    grazing=state(p)
    title('lion')
    p.wait_for_selector('.f-game')
    p.keyboard.press('Space')
    p.keyboard.press('r')
    p.keyboard.down('w')
    p.wait_for_function("document.querySelector('[data-label=scout]').textContent.includes('可猛扑')")
    p.keyboard.up('w')
    snap('offline-approach')
    p.keyboard.press('j')
    p.wait_for_function("document.querySelector('.f-game').textContent.includes('到手') || document.querySelector('[data-label=hay]').textContent==='2'")
    tap('pause')
    def pride():return json.loads(p.evaluate("localStorage.getItem('wildbound:pride:1')"))
    before=pride()
    assert before['pride']['meat']==2 and before['pride']['hunts']==1 and state(p)==grazing
    upload(f.read_bytes())
    p.wait_for_function("document.querySelector('#live').textContent.includes('角马安家')")
    assert state(p)==grazing and pride()==before
    tap('home')
    p.reload()
    title('lion')
    tap('herd')
    assert p.locator('[data-name]').input_value()=='麦粒'
    tap('resume');tap('pause')
    assert pride()['pride']['meat']==2
    tap('home')
    assert state(p)==grazing
    print('Pride PASS: hunt, two separate slots, wrong species import refused, resume')
    title('setup');title('mode:quick');title('go')
    p.wait_for_selector('.hud:not(.opening)')
    p.wait_for_timeout(450)
    p.keyboard.press('Escape')
    original=journey(p)
    title('savanna')
    p.wait_for_selector('.f-game')
    tap('pause')
    assert state(p)['lesson']=='grass'
    assert journey(p)['metres']==original['metres']
    tap('home')
    p.wait_for_selector('.dialog')
    assert journey(p)['metres']==original['metres']
    title('resume')
    p.wait_for_timeout(570)
    p.keyboard.press('Escape')
    assert journey(p)['metres']>original['metres']
    title('quit');title('home')
    title('savanna')
    p.wait_for_selector('.f-game')
    p.evaluate("""()=>{let gl=document.querySelector('#world').getContext('webgl2');window.testLoss=gl.getExtension('WEBGL_lose_context');testLoss.loseContext()}""")
    p.wait_for_selector('.p-pause')
    before=state(p)['t']
    p.wait_for_timeout(450)
    p.evaluate('testLoss.restoreContext()')
    p.wait_for_function("!document.querySelector('#world').getContext('webgl2').isContextLost()")
    p.wait_for_timeout(450)
    tap('resume');p.wait_for_timeout(420);tap('pause')
    assert state(p)['t']>before
    print('Offline PASS: orders / click to move / markers / rename / save / import / resume / photo / interrupted migration / WebGL recovery')
def touch(p):
    p.locator('[data-action=savanna]').tap()
    c=p.context.new_cdp_session(p)
    for w,h in [(390,844),(844,390),(320,568)]:
        p.set_viewport_size({'width':w,'height':h})
        p.wait_for_timeout(200)
        def pos(el,i):
            r=el.bounding_box()
            return {'id':i,'x':r['x']+r['width']/2,'y':r['y']+r['height']/2}
        def ev(kind,*points):c.send('Input.dispatchTouchEvent',dict(type='touch'+kind,touchPoints=list(points)))
        start=pos(p.locator('[data-stick]'),1)
        speed=pos(locate(p,'sprint'),2)
        ev('Start',start);ev('Start',start,speed);ev('Move',{**start,'y':start['y']-31},speed)
        p.wait_for_function("parseInt(document.querySelector('[data-label=stamina]').textContent)<97")
        ev('Cancel')
        locate(p,'formation').tap()
        locate(p,'map').tap()
        r=p.locator('[data-field-map]').bounding_box()
        assert abs(r['width']-r['height'])<2 and r['y']+r['height']<=h+1
        p.locator('[data-field-map]').tap(position={'x':30,'y':55})
        locate(p,'pause').tap()
        assert state(p)['waypoint']['x']<0
        assert state(p)['animals'][0]['z']<26
        locate(p,'resume').tap()
    print('Touch PASS: multi-touch, screen rotation, map, pause')
with sync_playwright() as pw:
    b=pw.chromium.launch(channel='msedge',args=['--autoplay-policy=no-user-gesture-required'])
    for fn in [run,touch]:
        errors=[]
        p=b.new_page(viewport=dict(width=1280,height=720),accept_downloads=True,offline=True,has_touch=fn==touch,is_mobile=fn==touch)
        p.set_default_timeout(14000)
        p.on('pageerror',lambda e:errors.append(str(e)[:240]))
        p.on('console',lambda e:errors.append(e.text[:180]) if e.type=='error' else None)
        p.on('request',lambda r:errors.append(r.url[:120]) if r.url.startswith('http') else None)
        p.goto(path.as_uri())
        try:
            fn(p)
            assert not errors,errors
        except Exception:
            print(errors)
            p.screenshot(path=audit/'free-error.jpg',quality=89)
            raise
        p.close()
    b.close()
