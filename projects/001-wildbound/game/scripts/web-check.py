"""Smoke-test the deployed archive on isolated loopback ports, using temporary player and letter databases."""
import os,sys,time,json,socket,subprocess,hashlib,uuid,threading
from pathlib import Path
from zipfile import ZipFile
from contextlib import contextmanager
from playwright.sync_api import sync_playwright
from urllib.request import urlopen, Request
from urllib.error import HTTPError
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
ROOT=Path(__file__).resolve().parents[1]
OUTPUT=Path(os.environ.get("WB_OUTPUT",ROOT/'publish')).resolve()
cfg=json.loads((OUTPUT/'latest.json').read_text('utf8'))
out=OUTPUT/('proof-'+uuid.uuid4().hex[:8])
out.mkdir()
print('proof',out,flush=True)
app=out/'app'
with ZipFile(OUTPUT/(cfg['label']+'.zip')) as z:z.extractall(app)
db=out/'test-data'
def available():
    with socket.socket() as s:
        s.bind(('127.0.0.1',0))
        return s.getsockname()[1]
port=available()
base='http://127.0.0.1:'+str(port)+'/'
@contextmanager
def server():
    env={**os.environ,'PORT':str(port),'HOST':'127.0.0.1','PUBLIC_ORIGIN':base[:-1],'DATA_DIR':str(db),'TRUST_PROXY':'0'}
    proc=subprocess.Popen(['node','server.mjs'],cwd=app,env=env,stderr=subprocess.STDOUT,stdout=(out/'node.log').open('a'))
    try:
        for i in range(75):
            if proc.poll() is not None:raise AssertionError((out/'node.log').read_text('utf8')[:500])
            try:
                with urlopen(base+'healthz',timeout=.5) as r:
                    assert json.load(r)['ok']
                    break
            except OSError:time.sleep(.1)
        else:raise AssertionError('startup timeout')
        yield
    finally:
        proc.terminate()
        proc.wait(timeout=10)
def shot(p,name):
    p.wait_for_timeout(380)
    p.screenshot(path=out/(name+'.jpg'),quality=90)
def open_game(b,path=''):
    c=b.new_context(viewport={'width':1440,'height':900},accept_downloads=True)
    p=c.new_page()
    p.set_default_timeout(13000)
    p.on('pageerror',lambda e:errors.append(str(e)[:300]))
    p.on('console',lambda e:errors.append(e.text[:245]) if 'Content Security Policy' in e.text else None)
    p.goto(base+path,timeout=28000)
    return p
def until(p,expr):
    for _ in range(90):
        if p.evaluate(expr):return
        p.wait_for_timeout(115)
    raise AssertionError(expr)
def homepage(b):
    p=open_game(b)
    for w,h in [(1440,900),(1024,768),(390,844),(320,568),(844,390)]:
        p.set_viewport_size(dict(width=w,height=h))
        p.evaluate('document.fonts.ready')
        shot(p,'cover'+str(w))
        assert p.evaluate('document.body.scrollWidth<=innerWidth'),w
        assert p.locator('[data-start]').first.bounding_box()['y']<h,w
    p.set_viewport_size(dict(width=1440,height=900))
    p.locator('#next').click()
    until(p,"document.getElementById('number').textContent==='02'")
    p.locator('#prev').click()
    p.locator('.film').click()
    until(p,"document.querySelector('video')?.currentTime>0.1")
    p.keyboard.press('Escape')
    p.locator('[data-shot]').first.click()
    until(p,"document.querySelector('#inside img')?.naturalWidth>0")
    p.keyboard.press('Escape')
    p.locator('[data-guide]').click()
    p.keyboard.press('Escape')
    p.locator('#check').click()
    until(p,"document.querySelector('#status').textContent.includes('最新')")
    p.locator('[name=message]').fill('幼崽在渡口等待。是这次最有意思的瞬间。')
    p.locator('[name=consent]').check()
    p.context.set_offline(True)
    p.locator('[type=submit]').click()
    until(p,"document.querySelector('#response').textContent.includes('断开')")
    p.context.set_offline(False)
    p.reload()
    assert '幼崽' in p.locator('[name=message]').input_value()
    p.locator('[name=consent]').check()
    p.locator('[type=submit]').click()
    until(p,"document.querySelector('#response').textContent.includes('回执')")
    print('PASS homepage, gallery, video, version, offline draft, receipt',p.locator('#response').inner_text(),flush=True)
    shot(p,'feedback')
    p.goto(base)
    p.locator('[data-start]').first.click()
    p.wait_for_selector('.free-door')
    shot(p,'play')
    p.locator('[data-vault]').first.click()
    shot(p,'vault')
    p.keyboard.press('Escape')
    p.locator('.free-door').click()
    p.wait_for_selector('.f-game:visible')
    p.keyboard.press('n')
    p.wait_for_selector('.at-grid')
    shot(p,'world')
    ok=p.evaluate("async()=>await Promise.race([navigator.serviceWorker.ready.then(()=>true),new Promise(r=>setTimeout(()=>r(false),8000))])")
    assert ok
    p.context.set_offline(True)
    p.reload()
    p.wait_for_selector('.free-door')
    p.locator('.free-door').click()
    p.wait_for_selector('.f-game:visible')
    shot(p,'offline')
    print('PASS browser gameplay, world map and offline reopen',flush=True)
    p.context.close()

def fixture():
    src="""const {create}=require('./src/free/simulation.ts')
    const {inherit}=require('./src/free/life.ts')
    const {child}=require('./src/free/model.ts')
    const {familySave}=require('./src/free/save.ts')
    const {defaultProfile}=require('./src/platform/save.ts')
    const {Journey}=require('./src/core/checkpoint.ts')
    const {idle}=require('./src/core/model.ts')
    const {fields}=require('./src/platform/vault.ts')
    const j=new Journey({starter:'gnu',world:'savanna',mode:'journey',seed:12,lineage:1})
    for(let i=0;i<45;i++)j.step(idle())
    const s=create(42)
    // A clean checkout has no recorded playthrough. Advance the leader,
    // ecology and chapter together, then check the generated save itself.
    inherit(s,child(s))
    familySave(JSON.stringify(s),false)
    console.log(JSON.stringify({fields,all:{gnu:JSON.stringify(s),lion:JSON.stringify(create(88,'lion')),profile:JSON.stringify(defaultProfile()),journey:j.snapshot()},initial:JSON.stringify(create(38))}))"""
    js=json.loads(subprocess.run(['node','--require','tsx/cjs','-'],input=src.encode(),cwd=ROOT,capture_output=True,check=True).stdout)
    for field,file in [('initial','grass4/finish.state'),('gnu','wave/heir3.state')]:
        legacy=ROOT/'checks/field26'/file
        if legacy.exists():
            val=legacy.read_text('utf8')
            if field=='gnu':js['all'][field]=val
            else:js[field]=val
    return js['fields'],js['all'],js['initial']
def put(p,obj):
    p.evaluate("obj=>{for(const [k,v] of Object.entries(obj))localStorage.setItem(k,v)}",obj)
def stored(p,k):
    return p.evaluate("k=>localStorage.getItem(k)",k)
def accept_save(p):
    with p.expect_navigation(wait_until='load',timeout=17000):
        p.get_by_role('button',name='确认恢复',exact=True).click()
def damage(b):
    p=open_game(b,'play/')
    p.wait_for_selector('.free-door')
    key=fields['gnu']
    raw=initial[:-72]
    put(p,{key:raw,key+':auto':initial})
    p.reload()
    p.wait_for_selector('.wb-vault')
    shot(p,'damage')
    p.keyboard.press('Escape')
    p.locator('.free-door').click()
    p.wait_for_selector('.wb-vault')
    p.wait_for_timeout(7100)
    assert stored(p,key)==raw
    assert not p.locator('.f-game:visible').count()
    with p.expect_download() as f:p.get_by_text('下载异常原件',exact=True).click()
    assert f.value.path().read_text('utf8')==raw
    p.get_by_role('button',name='恢复',exact=True).first.click()
    accept_save(p)
    p.wait_for_selector('.free-door')
    assert stored(p,key)==initial
    assert p.evaluate('([k,r])=>Object.keys(localStorage).some(i=>i.startsWith(k+":isolated:")&&localStorage[i]===r)',[key,raw])
    p.locator('.free-door').click()
    p.wait_for_selector('.f-game:visible')
    assert not p.locator('.wb-vault').count()
    print('PASS corrupt family blocked past autosave, raw download, isolated original, restored backup and played',flush=True)
    p.context.close()
def upload(p,data):
    p.locator('.wb-vault input[type=file]').set_input_files({'name':'wildbound.json','mimeType':'application/json','buffer':data})
@contextmanager
def desktop():
    from functools import partial
    class Handler(SimpleHTTPRequestHandler):
        def log_message(self,*args):pass
    path=Path(cfg['desktop'])/'content'
    if not path.exists():
        path=out/'desktop-standin'
        import shutil
        shutil.copytree(app/'public/play',path)
        h=path/'index.html'
        h.write_text(h.read_text('utf8').replace('<meta name="wild-site" content="preview">',''),'utf8')
    srv=ThreadingHTTPServer(('127.0.0.1',0),partial(Handler,directory=str(path)))
    threading.Thread(target=srv.serve_forever,daemon=True).start()
    try:yield 'http://127.0.0.1:'+str(srv.server_port)+'/'
    finally:srv.shutdown();srv.server_close()
def transfer(b):
    p=open_game(b,'play/')
    p.wait_for_selector('.free-door')
    put(p,{fields[k]:v for k,v in saves.items()})
    p.goto(base+'play/#saves')
    p.reload()
    p.wait_for_selector('.wb-vault')
    shot(p,'legacy')
    with p.expect_download() as f:p.get_by_text('导出全部进度',exact=True).click()
    data=f.value.path().read_bytes()
    (out/'portable.json').write_bytes(data)
    decoded=json.loads(data)
    assert hashlib.sha256(decoded['payload'].encode()).hexdigest()==decoded['sha256']
    assert json.loads(decoded['payload'])['entries']==saves
    p.keyboard.press('Escape')
    if cfg['edition']=='preview':
        p.locator('.free-door').click()
        p.wait_for_selector('.p-victory')
        assert '导出家族存档' in p.locator('.p-victory').inner_text()
        shot(p,'preview-end')
        p.locator('.p-victory [data-free=home]').click()
        assert stored(p,fields['gnu'])==saves['gnu']
    p.context.close()
    with desktop() as url:
        p=open_game(b)
        p.goto(url+'#saves')
        p.wait_for_selector('.wb-vault')
        for patch in [{'payload':decoded['payload']+' '},{'schema':88}]:
            p.evaluate("document.querySelector('.wb-vault aside').textContent=''")
            upload(p,json.dumps({**decoded,**patch}).encode())
            until(p,"document.querySelector('.wb-vault aside').textContent.includes('校验失败')")
            assert stored(p,fields['gnu']) is None
        upload(p,data)
        p.wait_for_selector('.wb-vault h3')
        shot(p,'confirm')
        accept_save(p)
        for k,v in saves.items():
            assert stored(p,fields[k])==v, k
        p.goto(url+'#saves')
        p.reload()
        p.wait_for_selector('.wb-vault')
        p.keyboard.press('Escape')
        p.locator('.free-door').click()
        p.wait_for_selector('.f-game:visible')
        if p.locator('.p-victory').count():p.locator('.p-victory [data-free=resume]').first.click()
        shot(p,'desktop')
        assert not p.locator('.p-victory').count()
        assert str(json.loads(saves['gnu'])['generation']) in p.locator('[data-label=generation]').first.inner_text()
        p.context.close()
    print('PASS web to desktop, four save records, invalid checksum and schema rejected, playable generation',json.loads(saves['gnu'])['generation'],flush=True)


def feedback(*args):
    env={**os.environ,'DATA_DIR':str(db)}
    return subprocess.check_output(['node','feedback.mjs',*args],cwd=app,env=env,stderr=subprocess.PIPE).decode('utf8')
def api():
    def check(path,status,headers={},obj=None):
        try:
            r=urlopen(Request(base+path,data=None if obj is None else json.dumps(obj).encode(),headers=headers),timeout=4)
        except HTTPError as e:r=e
        with r:
            assert r.code==status,(path,status,r.code)
            return r.read()
    check('api/feedback',405)
    check('data/letters.sqlite',404)
    check('server.mjs',404)
    check('play/../.env',404)
    check('frames/Crossing.mp4',416,{'Range':'bytes=8000000000-'})
    assert len(check('frames/Crossing.mp4',206,{'Range':'bytes=4-67'}))==64
    assert json.loads(check('version.json',200))['build']==cfg['id']
    h={'Origin':base[:-1],'Content-Type':'application/json','X-Wildbound':'feedback'}
    v=dict(key=uuid.uuid4().hex,category='bug',scene='save',message='测试反馈 - 重试同一个回执',consent=True,version=cfg['version'])
    check('api/feedback',403,{**h,'Origin':'https://other.invalid'},v)
    check('api/feedback',422,h,{**v,'consent':False})
    check('api/feedback',413,h,{**v,'message':'x'*8600})
    code=json.loads(check('api/feedback',201,h,v))['reference']
    assert json.loads(check('api/feedback',200,h,v))['reference']==code
    check('api/feedback',409,h,{**v,'message':'正文有变动必须拒绝'})
    old=json.loads(feedback('list','all'))
    assert len([r for r in old if r['reference']==code])==1
    feedback('set',code,'done')
    assert json.loads(feedback('list','done'))[0]['reference']==code
    for _ in range(6-len(old)):check('api/feedback',201,h,{**v,'key':uuid.uuid4().hex})
    check('api/feedback',429,h,{**v,'key':uuid.uuid4().hex})
    feedback('backup',str(out/'copy.sqlite'))
    import sqlite3
    with sqlite3.connect(out/'copy.sqlite') as conn:
        assert conn.execute('PRAGMA integrity_check').fetchone()==('ok',)
        assert conn.execute('SELECT count(*) FROM letters').fetchone()==(6,)
    print('PASS idempotency, origin, rate limits, console, backup integrity, media ranges, no exposed database',flush=True)
def updates(b):
    with server():
        p=open_game(b,'play/')
        until(p,'!!navigator.serviceWorker.controller')
        p.locator('.free-door').click()
        p.wait_for_selector('.f-game:visible')
        p.keyboard.press('Escape')
        p.wait_for_selector('#modal [data-free=home]')
    script=app/'public/play/sw.js'
    src=script.read_text('utf8')
    version='9.9.7'
    new=src.replace('VERSION="'+cfg['version']+'"','VERSION="'+version+'"').replace('const BUILD="','const BUILD="next-')
    assert new!=src
    html=app/'public/play/index.html'
    correct=html.read_bytes()
    html.write_bytes(correct+b'<!-- incomplete deployment -->')
    script.write_text(new.replace('next-','incomplete-'),'utf8',newline='\n')
    update="""async()=>{const reg=await navigator.serviceWorker.ready;await reg.update();return true}"""
    p.evaluate('window.unchanged=1')
    with server():
        p.evaluate(update)
        until(p,"async()=>!(await navigator.serviceWorker.ready).installing")
        assert p.evaluate('async()=>!(await navigator.serviceWorker.ready).waiting')
        assert p.evaluate('window.unchanged===1')
    html.write_bytes(correct)
    script.write_text(new,'utf8',newline='\n')
    with server():
        p.evaluate(update)
        until(p,"document.querySelector('.wb-update')?.textContent.includes('9.9.7')")
        assert p.evaluate('window.unchanged===1')
        assert not p.locator('.wb-update').is_visible()
        p.locator('#modal [data-free=home]').first.click()
        p.wait_for_selector('.wb-update:visible')
        current=stored(p,fields['gnu'])
        assert current
        shot(p,'upgrade')
        p.on('dialog',lambda d:d.accept())
        other=p.context.new_page()
        other.goto(base+'play/')
        other.wait_for_selector('.free-door')
        p.locator('.wb-update').click()
        until(p,"document.querySelector('.wb-update')?.textContent.includes('关闭其他')")
        other.close()
        with p.expect_navigation(wait_until='load',timeout=19000):
            p.locator('.wb-update').click()
        p.wait_for_selector('.free-door')
        assert current==stored(p,fields['gnu'])
        assert p.evaluate("async()=>[...(await caches.keys())].some(s=>s.includes(':next-'))")
        assert p.evaluate('typeof window.unchanged==="undefined"')
        p.context.close()
        if not sys.argv[1:] or 'api' in sys.argv:assert len(json.loads(feedback('list','all')))==6
    print('PASS rejected incomplete release, live game spared, multi-tab guard, approved update, preserved saves and database across restarts',flush=True)


def devices(b):
    ctx=b.new_context(viewport={'width':390,'height':844},has_touch=True,is_mobile=True)
    p=ctx.new_page()
    p.on('pageerror',lambda e:errors.append(str(e)[:300]))
    p.set_default_timeout(11500)
    p.goto(base)
    p.locator('#menu').tap()
    p.locator('#nav a[href="#feedback"]').tap()
    p.locator('[name=message]').wait_for()
    p.goto(base+'play/')
    for w,h in [(390,844),(320,568),(844,390),(600,800)]:
        p.set_viewport_size({'width':w,'height':h})
        p.wait_for_selector('.free-door')
        shot(p,'game'+str(w))
        p.locator('[data-vault]').first.tap()
        p.wait_for_selector('.wb-vault')
        assert p.evaluate("document.querySelector('.wb-vault').getBoundingClientRect().bottom<=innerHeight+1")
        p.locator('[data-close]').tap()
    p.set_viewport_size({'width':844,'height':390})
    p.locator('.lion-door').tap()
    p.wait_for_selector('.f-game:visible')
    p.locator('[data-free=pause]').first.tap()
    p.wait_for_selector('.p-pause')
    assert stored(p,fields['lion'])
    ctx.close()
    print('PASS touch menu and save dialog in 4 viewports, landscape lion gameplay',flush=True)
def concurrent(b):
    p=open_game(b,'play/')
    p.wait_for_selector('.free-door')
    second=p.context.new_page()
    second.goto(base+'play/')
    second.wait_for_selector('.free-door')
    p.locator('.free-door').click()
    p.wait_for_selector('.f-game:visible')
    put(second,{fields['gnu']:initial})
    p.wait_for_selector('.wb-danger:visible')
    p.keyboard.press('Escape')
    p.wait_for_selector('.p-pause')
    assert stored(p,fields['gnu'])==initial
    with p.expect_download() as f:p.locator('.p-pause [data-free=export]').click()
    assert json.loads(f.value.path().read_bytes())['animals']
    assert stored(p,fields['gnu'])==initial
    p.context.close()
    print('PASS conflicting tab cannot overwrite primary, unsaved family still downloadable',flush=True)


def native(b):
    archive=OUTPUT/('Wildbound-Windows-Transfer-'+cfg['version']+'.zip')
    if sys.platform!='win32' or not Path(cfg['desktop'],'Wildbound.exe').is_file():
        print('SKIP WebView2, requires Windows x64 with matching desktop build')
        return
    client=out/'windows'
    with ZipFile(archive) as z:z.extractall(client)
    report=out/'webview.txt'
    start=subprocess.STARTUPINFO()
    start.dwFlags |= subprocess.STARTF_USESHOWWINDOW
    proc=subprocess.Popen([str(client/'Wildbound.exe'),'--test-transfer',str(report),str(out/'portable.json')],cwd=client,startupinfo=start)
    assert proc.wait(timeout=70)==0, report.read_text('utf8')[:240]
    data=(out/'webview.txt.export.json').read_bytes()
    root=json.loads(data)
    assert hashlib.sha256(root['payload'].encode()).hexdigest()==root['sha256']
    records=json.loads(root['payload'])['entries']
    active=json.loads(records['gnu'])
    original=json.loads(saves['gnu'])
    assert active['status']=='playing' and active['generation']==original['generation'] and active['t']>original['t']
    assert records['lion']==saves['lion']
    p=open_game(b,'play/#saves')
    p.wait_for_selector('.wb-vault')
    upload(p,data)
    p.wait_for_selector('.wb-vault h3')
    accept_save(p)
    for k,v in records.items():assert stored(p,fields[k])==v,k
    p.context.close()
    print('PASS verified releases web -> native WebView2 -> web',report.read_text('utf8')[:155],flush=True)

errors=[]
if __name__=='__main__':
    try:
        with sync_playwright() as pw:
            b=pw.chromium.launch(args=['--enable-unsafe-swiftshader','--autoplay-policy=no-user-gesture-required'])
            fields,saves,initial=fixture()
            with server():
                if not sys.argv[1:] or 'home' in sys.argv:homepage(b)
                if not sys.argv[1:] or 'damage' in sys.argv:damage(b)
                if not sys.argv[1:] or 'transfer' in sys.argv:
                    transfer(b)
                    native(b)
                if not sys.argv[1:] or 'devices' in sys.argv:devices(b)
                if not sys.argv[1:] or 'conflict' in sys.argv:concurrent(b)
                if not sys.argv[1:] or 'api' in sys.argv:api()
            if not sys.argv[1:] or 'update' in sys.argv:updates(b)
            b.close()
        assert not errors,errors
    finally:
        print('browser errors',errors[:4],flush=True)
