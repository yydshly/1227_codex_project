"""End-to-end checks against final artifacts. Uses isolated browser storage and no app hooks."""
from pathlib import Path
from playwright.sync_api import sync_playwright
import sys,json
ROOT=Path(__file__).resolve().parents[1]
OUT=ROOT/'checks'
OUT.mkdir(exist_ok=True)
WEB='http://127.0.0.1:5193/'
PORTABLE=(ROOT/'release'/'野渡.html').as_uri()
def check(kind):
    with sync_playwright() as pw:
        b=pw.chromium.launch(args=['--enable-unsafe-swiftshader'])
        context=b.new_context(viewport={'width':1366,'height':820},accept_downloads=True)
        pg=context.new_page()
        pg.set_default_timeout(14000)
        issues=[]
        pg.on('pageerror',lambda e:issues.append(str(e)[:350]))
        pg.on('console',lambda m:issues.append(m.text[:350]) if m.type=='error' else None)
        pg.on('response',lambda r:issues.append(r.url[:100]) if r.status>=400 else None)
        pg.on('request',lambda r:issues.append(r.url[:100]) if not r.url.startswith(('file:','data:','blob:',WEB)) else None)
        def snap(name):
            pg.evaluate('document.fonts.ready')
            pg.wait_for_timeout(360)
            pg.screenshot(path=str(OUT/(kind+'-'+name+'.jpg')),quality=93)
        def btn(key):return pg.locator('[data-action="'+key+'"]').first
        def click(key):btn(key).click()
        def upload(data):
            with pg.expect_file_chooser() as picker:click('import')
            picker.value.set_files(dict(name='profile.json',mimeType='application/json',buffer=json.dumps(data).encode()))
        if kind=='portable':context.set_offline(True)
        pg.goto(WEB if kind=='web' else PORTABLE)
        pg.wait_for_selector('.embark')
        cache=0
        if kind=='web':
            pg.evaluate('navigator.serviceWorker.ready.then(()=>true)')
            pg.wait_for_function('navigator.serviceWorker.controller!==null')
            cache=pg.evaluate('async()=>{const k=(await caches.keys()).find(k=>k.startsWith("wildbound-resources-"));return (await (await caches.open(k)).keys()).length}')
            assert cache==len([p for p in (ROOT/'dist').rglob('*') if p.is_file() and p.name!='sw.js']),cache
            context.set_offline(True)
            pg.reload(wait_until='load')
        pg.wait_for_selector('.home')
        snap('start')
        assert pg.evaluate('document.fonts.check("90px Brush","野渡")')
        for w in [390,360,320,600,844,1024]:
            h={390:844,360:740,320:568,600:380,844:390,1024:768}[w]
            pg.set_viewport_size({'width':w,'height':h})
            pg.wait_for_timeout(80)
            parts=pg.evaluate("""()=>['.embark','.library','.chapter','.tools','h1'].map(i=>{
              const {x,y,width,height}=document.querySelector(i).getBoundingClientRect()
              return [x,y,x+width,y+height]
            })""")
            for x,y,r,d in parts:
                assert x>=-1 and y>=-1 and r<=w+1 and d<=h+1,(w,h,parts)
            for i,a in enumerate(parts):
                for j,z in enumerate(parts[:i]):
                    overlap=min(a[2],z[2])-max(a[0],z[0])>3 and min(a[3],z[3])-max(a[1],z[1])>3
                    assert not overlap,(w,h,i,j,parts)
            if w in (390,600):snap(str(w))
        pg.set_viewport_size({'width':1366,'height':820})
        click('options')
        with pg.expect_download() as ds:click('export')
        raw=json.loads(ds.value.path().read_text('utf-8'))
        assert raw['amber']==0
        upload({**raw,'world':'bad'})
        pg.wait_for_function("()=>document.querySelector('#live').innerText.includes('失败')")
        assert btn('accept').count()==0
        data={**raw,'amber':55,'world':'tundra','muted':True}
        upload(data)
        click('accept')
        pg.wait_for_selector('.home')
        assert '冰雪远征' in pg.inner_text('.chaptext')
        click('camp');click('inspect:aqua');click('buy:aqua')
        click('inspect:flowers');click('buy:flowers')
        assert '27' in pg.inner_text('.store .token')
        click('home');pg.reload()
        click('camp')
        assert '已用' in btn('inspect:aqua').inner_text() and '已用' in btn('inspect:flowers').inner_text()
        click('home');click('options');click('undo-import')
        assert '非洲大迁徙' in pg.inner_text('.chaptext')
        click('chapters')
        assert pg.locator('.world-card').count()==5
        snap('chapter-list')
        click('world:savanna');click('atlas')
        total=0
        for i in range(5):
            total+=pg.locator('.spec').count()
            pg.locator('.spec').last.click()
            pg.wait_for_selector('#turn canvas')
            assert pg.evaluate('[...document.querySelectorAll(".spec img")].every(c=>c.complete&&c.naturalWidth>10)')
            click('arch-next')
        assert total==46,total
        click('home');click('setup')
        assert pg.locator('.lead').count()==4
        click('family:gnu')
        assert '栗子' in pg.locator('.kin-book').inner_text()
        click('dismiss')
        audio = sorted('audio/'+p.name for p in (ROOT/'public/audio').glob('*.mp3'))
        lengths=pg.evaluate("""async paths=>{
          const context=new OfflineAudioContext(1,1024,22050), durations=[]
          for(const path of paths){
            const res=await fetch(window.WILD_ASSETS?.[path]??'./'+path)
            durations.push((await context.decodeAudioData(await res.arrayBuffer())).duration)
          }
          return durations
        }""",audio)
        assert len(lengths)==19 and min(lengths)>5 and lengths[audio.index("audio/fieldcalls.mp3")]>62
        print(kind,'offline audio',len(lengths),round(sum(lengths),2),'seconds',flush=True)
        snap('setup')
        click('challenge')
        snap('daily')
        pg.fill('#route-code','not-a-code')
        click('join-route')
        assert 'WD1' in pg.inner_text('#route-status')
        pg.fill('#route-code','wd1-oq1-352110')
        assert '深蓝洄游' in pg.inner_text('#route-status')
        pg.press('#route-code','Enter')
        pg.wait_for_selector('.hud')
        assert pg.locator('.climb').count()==1
        for k,expected in [('v','全景视角'),('button','近景视角'),('v','跟随视角')]:
            if k=='button': click('framing')
            else: pg.keyboard.press(k)
            pg.wait_for_function("label=>document.querySelector('#live').innerText.includes(label)",arg=expected)
        pg.keyboard.down('w')
        pg.wait_for_function("document.querySelector('#level').textContent==='高层'")
        pg.keyboard.up('w')
        pg.keyboard.press('f')
        pg.wait_for_function("document.querySelector('#bond').textContent==='42'")
        pg.keyboard.press('e')
        pg.keyboard.press('p')
        distance=pg.locator('#metres').inner_text()
        group=pg.locator('#herd').inner_text()
        pg.reload()
        btn('resume').wait_for()
        assert pg.locator('#metres').inner_text()==distance
        assert pg.locator('#herd').inner_text()==group
        assert '高层' in pg.locator('#level').inner_text()
        assert pg.locator('#bond').inner_text()=='42'
        click('resume')
        pg.wait_for_function("!document.querySelector('.dialog')")
        pg.evaluate("""()=>{
          const gl=document.getElementById('world').getContext('webgl2')
          window.graphicsTest=gl.getExtension('WEBGL_lose_context')
          graphicsTest.loseContext()
        }""")
        btn('resume').wait_for()
        frozen=pg.locator('#metres').inner_text()
        click('resume')
        assert btn('resume').is_visible()
        pg.evaluate("graphicsTest.restoreContext()")
        pg.wait_for_function("document.querySelector('#live').innerText.includes('画面已恢复')")
        assert pg.locator('#metres').inner_text()==frozen
        snap('gpu-restored')
        click('resume')
        pg.wait_for_function("s=>document.querySelector('#metres').innerText!==s",arg=frozen)
        pg.keyboard.press('p');click('quit');click('home')
        pg.reload();pg.wait_for_selector('.home')
        assert not pg.locator('.hud').count()
        pg.set_viewport_size({'width':390,'height':844})
        click('journal');click('challenge');snap('phone-daily')
        click('daily')
        pg.wait_for_selector('.hud')
        pg.keyboard.press('Escape')
        assert '每日同行' in pg.inner_text('.dialog')
        click('quit');click('home')
        assert not issues,issues
        print(kind,'PASS','offline cache',cache,'species',total,'layout x6, daily, import + rollback, interrupted run recovery, graphics recovery, cosmetics, controls, no external requests',flush=True)
        b.close()
if __name__=='__main__':
    for name in sys.argv[1:] or ['web','portable']:check(name)
