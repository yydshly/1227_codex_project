"""Verify the handoff page and both sets of checksums without a network connection."""
from hashlib import sha256
from pathlib import Path, PurePosixPath
from urllib.parse import unquote
from zipfile import ZipFile
import sys
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT/'release'
CHECK = ROOT/'checks'
CHECK.mkdir(exist_ok=True)
def verify(data, get, names):
    hits = set()
    for line in data.decode().splitlines():
        expected, name = line.split('  ', 1)
        assert name in names and name not in hits and '..' not in PurePosixPath(name).parts
        hits.add(name)
        assert sha256(get(name)).hexdigest() == expected, name
    assert hits == names, names ^ hits
    return len(hits)

def check_links(html, names):
    import re
    links = [unquote(s).split('#', 1)[0] for s in re.findall(r'(?:href|src)="\./([^"]+)"', html.decode())]
    assert {b'#family5', b'#family10', b'#family30', b'#family31'} <= set(re.findall(rb'#family\d+', html))
    assert len(links) >= 18 and not set(links)-names, set(links)-names

def file(name):
    return (OUT/name).read_bytes()

names = {'index.html','野渡.html','游玩指南.html',*[p.name for p in OUT.glob('Wildbound-*.zip')],
         *[p.relative_to(OUT).as_posix() for p in (OUT/'press').glob('*') if p.is_file()]}
external = verify(file('SHA256SUMS.txt'), file, names)
check_links(file('index.html'), names | {'SHA256SUMS.txt'})
with ZipFile(OUT/'Wildbound-Complete.zip') as z:
    inside = set(z.namelist())
    embedded = verify(z.read('SHA256SUMS.txt'), z.read, inside - {'SHA256SUMS.txt'})
    check_links(z.read('index.html'), inside)
    for name in (names & inside) - {'index.html'}:
        assert z.read(name) == file(name), name
print('SHA-256 and all local links PASS', external, embedded, flush=True)
with sync_playwright() as pw:
    kwargs = {'args':['--enable-unsafe-swiftshader']}
    if len(sys.argv) > 1:
        kwargs['channel'] = sys.argv[1]
    browser = pw.chromium.launch(**kwargs)
    ctx = browser.new_context(offline=True, accept_downloads=True)
    page = ctx.new_page()
    page.set_default_timeout(10000)
    errors = []
    page.on('pageerror', lambda err: errors.append(str(err)[:200]))
    page.on('request', lambda req: errors.append(req.url[:120])
            if not req.url.startswith(('file:','blob:','data:')) else None)
    page.goto((OUT/'index.html').as_uri())
    for width,height in [(1440,940),(1024,768),(796,624),(390,844),(320,568)]:
        page.set_viewport_size({'width':width,'height':height})
        page.wait_for_function("Array.from(document.images).filter(i=>i.hasAttribute('src')).every(i=>i.complete && i.naturalWidth>0)")
        assert page.evaluate('document.documentElement.scrollWidth <= innerWidth'), width
        assert page.locator('.primary').bounding_box()['y'] < height, width
        if width in (1440,390,320):
            page.screenshot(path=str(CHECK/f'delivery-{width}.jpg'), full_page=True, quality=91)
    page.set_viewport_size({'width':1280,'height':810})
    page.locator('summary').click()
    assert page.locator('details p').first.is_visible()
    page.locator('details a').click()
    assert page.locator('article section').count()==5
    assert page.locator('article code').last.inner_text()=='WD1-AW4-000008'
    for w,h in [(1280,820),(390,844),(320,568)]:
        page.set_viewport_size({'width':w,'height':h})
        assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
        assert page.evaluate('Array.from(document.images).every(i=>i.naturalWidth>0)')
        page.screenshot(path=str(CHECK/f'fieldguide-{w}.jpg'), quality=91)
    page.locator('header a').first.click()
    page.set_viewport_size({'width':1280,'height':810})
    page.locator('#copy').click()
    page.wait_for_function("document.querySelector('#state').textContent.includes('已')")
    page.locator('#territories .strip.story button').first.click()
    page.wait_for_function('document.querySelector("#large").naturalWidth>=1200')
    assert '世界地图' in page.locator('#caption').inner_text()
    page.keyboard.press('Escape')
    page.locator('#herd .strip.story button').first.click()
    page.wait_for_function("document.querySelector('#large').naturalWidth===1280")
    page.keyboard.press('ArrowLeft')
    assert '认出了旧迹' in page.locator('#caption').inner_text()
    page.keyboard.press('Escape')
    page.locator('.strip button').last.click()
    page.wait_for_function("document.querySelector('#large').naturalWidth===1920")
    assert page.locator('#large').evaluate('v=>v.naturalHeight') == 1080
    page.keyboard.press('ArrowRight')
    assert '非洲大迁徙' in page.locator('#caption').inner_text()
    page.keyboard.press('Escape')
    page.locator('#trailer').click()
    page.wait_for_function('document.querySelector("video").currentTime > .3')
    assert page.evaluate('Math.abs(document.querySelector("video").duration-30)<.2')
    page.locator('#close').click()
    page.wait_for_function('document.querySelector("video").paused')
    page.locator('#family').click()
    page.wait_for_function('document.querySelector("video").currentTime > .3')
    assert page.evaluate('document.querySelector("video").duration>100')
    page.locator('#close').click()
    page.locator('#actionMovie').click()
    page.wait_for_function('document.querySelector("video").currentTime > .3')
    assert page.evaluate('document.querySelector("video").duration>35')
    page.locator('#close').click()
    page.locator('#plainsMovie').click()
    page.wait_for_function('document.querySelector("video").currentTime > .3')
    assert page.evaluate('document.querySelector("video").duration>35')
    page.locator('#close').click()
    page.locator('.cover').click()
    page.wait_for_function('document.querySelector("video").currentSrc.includes("Crossing.mp4")')
    page.wait_for_function('document.querySelector("video").currentTime > .3')
    assert page.evaluate('32 < document.querySelector("video").duration && document.querySelector("video").duration < 34')
    page.locator('#close').click()
    page.locator('#prideMovie').click()
    page.wait_for_function('document.querySelector("video").currentSrc.includes("Pride.mp4")')
    page.wait_for_function('document.querySelector("video").currentTime > .3')
    assert page.evaluate('document.querySelector("video").duration>35')
    page.locator('#close').click()
    with page.expect_download() as data:
        page.locator('a[download][href$="Source.zip"]').click()
    assert data.value.path().read_bytes()==file('Wildbound-Source.zip')
    page.locator('.actions a[href$="#hunt"]').click()
    page.wait_for_selector('.f-hunt-intro')
    original=page.evaluate('JSON.stringify(localStorage)')
    page.locator('[data-free$=":drive"]').click()
    page.locator('.f-hunt-intro [data-free="team"]').click()
    page.keyboard.press('r')
    page.wait_for_function("() => /回巢交班|试猎成功|让琥珀接班|已独自猎到/.test(document.querySelector('#screen').innerText)",timeout=40000)
    page.keyboard.press('Escape')
    with page.expect_download() as out:
        page.locator('#modal [data-free="export"]').click()
    import json
    hunt=json.loads(out.value.path().read_text(encoding='utf8'))
    team=hunt['pride']['team']
    assert hunt['generation']==10 and team['role']=='drive' and team['catches']==1 and team['combined']
    assert hunt['pride']['shared']==3 and hunt['pride']['trial']=='zebra'
    page.locator('#modal [data-free="home"]').click()
    page.wait_for_selector('.lion-door')
    assert page.evaluate('JSON.stringify(localStorage)')==original
    print('Offline hunt PASS, cooperation, independent kill, shared meal, trial, export and original saves preserved',flush=True)
    page.goto((OUT/'index.html').as_uri())
    for gen in (5,10):
        page.locator(f'.legacy-play [href$="#family{gen}"]').click()
        page.wait_for_selector('.f-story')
        assert f'第 {gen} 代' in page.locator('.f-story').inner_text()
        assert page.locator('.f-path').count()==2
        original=page.evaluate('JSON.stringify(localStorage)')
        page.locator('.f-path').first.click()
        page.keyboard.press('e')
        page.wait_for_function("document.querySelector('#screen').innerText.includes('按 R 回应')",timeout=20000)
        page.keyboard.press('Escape')
        page.wait_for_selector('#modal [data-free="export"]')
        with page.expect_download() as out:
            page.locator('#modal [data-free="export"]').click()
        game=json.loads(out.value.path().read_text(encoding='utf8'))
        assert game['generation']==gen and game['eco']['saga']['phase']=='echo'
        page.locator('#modal [data-free="home"]').click()
        page.wait_for_selector('.lion-door')
        assert page.evaluate('JSON.stringify(localStorage)')==original
        page.goto((OUT/'index.html').as_uri())
    print('Offline samples PASS, generation 5 + 10, first action, export and isolated progress',flush=True)
    page.locator('#echoes a[href$="#family30"]').click()
    page.wait_for_selector('.f-story')
    assert '三十代的回声' in page.locator('.f-story').inner_text()
    assert page.locator('.f-path').count()==2
    original=page.evaluate('JSON.stringify(localStorage)')
    page.locator('.f-witness').click()
    page.wait_for_selector('.f-kin-page')
    page.keyboard.press('l')
    page.wait_for_selector('.f-story')
    page.locator('.f-path').last.click()
    page.keyboard.press('Escape')
    with page.expect_download() as out:
        page.locator('#modal [data-free="export"]').click()
    game=json.loads(out.value.path().read_text(encoding='utf8'))
    assert game['generation']==30 and game['eco']['saga']['choice']==1
    assert len(game['lineage']['members'])>=30
    page.locator('#modal [data-free="home"]').click()
    page.wait_for_selector('.lion-door')
    assert page.evaluate('JSON.stringify(localStorage)')==original
    page.goto((OUT/'index.html').as_uri())
    print('Third decade PASS, family history, branch, export and progress isolation',flush=True)
    page.locator('.actions a[href$="#family31"]').click()
    page.wait_for_selector('.f-story')
    assert '象道上的伏兵' in page.locator('.f-story').inner_text()
    routes=page.locator('.f-path')
    assert routes.count()==2
    assert '留下断后' in routes.first.inner_text() and '白鹭·旧辙' in routes.first.inner_text()
    assert '荆棘·象道' in routes.last.inner_text()
    original=page.evaluate('JSON.stringify(localStorage)')
    routes.first.click()
    page.locator('.f-itinerary [data-free="guide"]:visible').click()
    page.wait_for_selector('.f-incident .f-road-options')
    assert '小象' in page.locator('.f-incident').inner_text()
    page.keyboard.press('1')
    page.wait_for_selector('.f-incident.won')
    page.keyboard.press('Escape')
    with page.expect_download() as out:
        page.locator('#modal [data-free="export"]').click()
    game=json.loads(out.value.path().read_text(encoding='utf8'))
    saga=game['eco']['saga']
    assert game['generation']==31 and saga['choice']==0
    assert saga['arc']['terrain'][0][0]['cover']=='trail'
    assert game['road']['history'][0]['result']=='win' and game['road']['history'][0]['kind']=='calf'
    assert game['eco']['shield']
    page.locator('#modal [data-free="home"]').click()
    page.wait_for_selector('.lion-door')
    assert page.evaluate('JSON.stringify(localStorage)')==original
    page.goto((OUT/'index.html').as_uri())
    print('Generation 31 PASS, terrain, route selection, export and progress isolation',flush=True)
    page.locator('.primary').click()
    page.wait_for_selector('.embark')
    assert page.locator('.free-door').is_visible()
    assert page.locator('.lion-door').is_visible()
    page.locator('.embark').click()
    page.wait_for_selector('.lead')
    assert page.locator('.lead').count()==4
    assert not errors, errors
    print('Offline delivery page PASS, 5 viewports, gallery, preview, copy, source download and playable game')
    browser.close()
