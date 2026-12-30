"""Verify simultaneous touches on the unmodified, offline HTML in mobile Chromium."""
import sys
from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / 'checks'
OUT.mkdir(exist_ok=True)
with sync_playwright() as pw:
    browser = pw.chromium.launch(channel='msedge' if '--edge' in sys.argv else None,
                                 args=['--enable-unsafe-swiftshader'])
    for w, h in [(390, 844), (844, 390), (320, 568)]:
        ctx = browser.new_context(viewport={'width': w, 'height': h}, is_mobile=True,
                                  device_scale_factor=1.5, has_touch=True, offline=True)
        page = ctx.new_page()
        page.set_default_timeout(12000)
        errors = []
        page.on('pageerror', lambda err: errors.append(str(err)))
        page.goto((ROOT / 'release' / '野渡.html').as_uri())
        def tap(key):
            page.locator('[data-action="' + key + '"]:visible').first.tap()
        tap('chapters')
        tap('world:ocean')
        tap('setup')
        tap('mode:quick')
        tap('go')
        page.wait_for_selector('.hud')
        page.wait_for_selector('.hud:not(.opening)')
        tap('comfort')
        page.wait_for_function("document.querySelector('#bond').textContent==='42'")
        assert page.locator('#kin').evaluate('el=>el.scrollWidth<=el.clientWidth+1')
        page.wait_for_timeout(270)
        channel = ctx.new_cdp_session(page)
        def pos(key, ident):
            node = page.locator('[data-hold="' + key + '"]')
            box = node.bounding_box()
            assert box, (key, w)
            pt = {'id': ident, 'x': box['x'] + box['width']/2, 'y': box['y'] + box['height']/2}
            assert page.evaluate("""([pt,key])=>document.elementFromPoint(pt.x,pt.y)
                  ?.closest('[data-hold]')?.dataset.hold===key""", [pt,key]), (w, key, box)
            return pt
        def send(kind, *points):
            channel.send('Input.dispatchTouchEvent', {'type':'touch'+kind, 'touchPoints':list(points)})
        up, dash = pos('up', 1), pos('sprint', 2)
        for key in ('left','right','brake','call','down','gather'):
            pos(key, 1)
        send('Start',up)
        send('Start',up,dash)
        page.wait_for_function("document.querySelectorAll('.held').length===2")
        page.wait_for_function("document.querySelector('#level').textContent==='高层'")
        page.wait_for_function("""()=>{const el=document.querySelector('[data-hold=sprint]')
          return el.classList.contains('held') && getComputedStyle(el).color==='rgb(53, 28, 7)'}""")
        page.screenshot(path=str(OUT / f'touch-{w}.jpg'), quality=90)
        # Check the worst-case number widths in one synchronous layout pass, then restore the HUD.
        stats = page.evaluate("""()=>{
          const sample = {herd:'180',guard:'3',amber:'32',metres:'3,020 / 3,020 m',weather:'暴风雪 · 编队 100%',time:'10:12'}
          const values = Object.keys(sample).map(key=>[document.getElementById(key),sample[key]])
          const old = values.map(([el])=>el.textContent)
          values.forEach(([el,content])=>el.textContent=content)
          const layout = [...document.querySelectorAll('.hud .amount,.hud .journey > div:not(.distance)')]
             .map(el=>[el.scrollWidth,el.clientWidth,el.offsetHeight])
          values.forEach(([el],i)=>el.textContent=old[i])
          return layout
        }""")
        assert all(s <= c+1 and height<=32 for s,c,height in stats), (w, stats)
        send('End')
        page.wait_for_function("!document.querySelector('.held')")
        origin = {'id': 1, 'x': w*.42, 'y': h*.58}
        dest = {**origin,'x':origin['x']+64}
        gather = pos('gather',2)
        send('Start',origin)
        send('Start',origin,gather)
        send('Move',dest,gather)
        page.wait_for_function("!!document.querySelector('[data-hold=gather].held')")
        page.wait_for_timeout(400)
        send('Cancel')
        page.wait_for_function("!document.querySelector('.held')")
        # Steer according to the mobile prompt, releasing each time we clear the danger zone.
        for _ in range(12):
            task = page.wait_for_function("""()=>{
                if(document.querySelector('.story-scene')) return 'story'
                const t=document.querySelector('#trialTask')?.textContent || ''
                return t.includes('向右')?'right':t.includes('向左')?'left':false
            }""",timeout=31000).json_value()
            if task=='story': break
            send('Start',pos(task,1))
            page.wait_for_function("!document.querySelector('.hud[data-action-mode=rush][data-tone=warning]')",timeout=4000)
            send('End')
        page.wait_for_selector('.story-scene',timeout=23000)
        page.screenshot(path=str(OUT / f'touch-story-{w}.jpg'),quality=92)
        tap('pause')
        tap('resume')
        tap('decide:0')
        page.wait_for_selector('.story-scene',state='detached')
        tap('pause')
        # The opening hunt can cost bond points. Compare the exact paused
        # state, then test the independent two-dimensional touch controls.
        bond=page.locator('#bond').inner_text()
        page.reload()
        assert page.locator('#bond').inner_text()==bond
        tap('resume')
        try:
            page.wait_for_selector('.hud[data-action-mode=gather]',timeout=35000)
        except Exception:
            print(page.locator('body').inner_text()[-360:],flush=True)
            page.screenshot(path=str(OUT / f'touch-blocked-{w}.jpg'),quality=92)
            raise
        stick=page.locator('[data-joystick]').bounding_box()
        assert stick and stick['width']>30
        start={'id':3,'x':stick['x']+stick['width']/2,'y':stick['y']+stick['height']/2}
        move={**start,'x':start['x']+24,'y':start['y']-24}
        dash=pos('jump',4)
        send('Start',start)
        send('Move',move)
        send('Start',move,dash)
        page.wait_for_function("document.querySelector('#jumpButton').classList.contains('recovering')")
        send('End')
        page.screenshot(path=str(OUT / f'touch-arena-{w}.jpg'),quality=92)
        tap('pause')
        page.reload()
        tap('resume')
        page.wait_for_selector('.hud[data-action-mode=gather]')
        tap('pause')
        tap('quit')
        tap('home')
        page.wait_for_selector('.home')
        assert not errors, errors
        print('Touch PASS', w, h, 'multi-touch, altitude, pursuit, arena dash, cancel, pause, reload, resume, quit', flush=True)
        ctx.close()
    browser.close()
