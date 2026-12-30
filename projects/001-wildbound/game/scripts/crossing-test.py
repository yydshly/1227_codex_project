"""Exercise the offline crossing exclusively through visible controls, with an isolated profile."""
from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
sizes = [(320, 568), (390, 844), (568, 320), (667, 375), (844, 390), (1024, 768), (1280, 720)]


def visible_area(page, selector):
    for width, height in sizes:
        page.set_viewport_size(dict(width=width, height=height))
        page.wait_for_timeout(240)
        ok = page.locator(selector).first.evaluate("""el=>{
          const {left,top,width,height,right,bottom}=el.getBoundingClientRect()
          return left>=0 && top>=0 && right<=innerWidth && bottom<=innerHeight &&
            [.15,.5,.85].every(y=>el.contains(document.elementFromPoint(left+width/2,top+y*height)))
        }""")
        assert ok, (selector, width, height)


with sync_playwright() as pw:
    browser = pw.chromium.launch(args=['--enable-unsafe-swiftshader'])
    ctx = browser.new_context(offline=True)
    page = ctx.new_page()
    page.set_default_timeout(22000)
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)[:160]))
    page.goto((ROOT / 'release' / '野渡.html').as_uri())

    def press(key):
        page.locator('[data-free="'+key+'"]:visible').first.click()

    def route():
        page.locator('.river-launch').click()
        page.locator('.free-door').click()
        page.wait_for_selector('.p-river')

    visible_area(page, '.river-launch')
    visible_area(page, '.free-door')
    visible_area(page, '.lion-door')
    visible_area(page, '.embark')
    route()
    visible_area(page, '[data-free=ford]')
    press('ford')
    page.wait_for_selector('[data-free=cross]', timeout=36000)
    visible_area(page, '[data-free=cross]')
    print('PASS doorway and both steps on', len(sizes), 'viewports', flush=True)
    press('cross')
    page.wait_for_selector('.x-cross')
    assert not page.locator('[data-free=x-skip]').is_visible()
    page.keyboard.press('Escape')
    page.wait_for_selector('.x-resume:visible')
    press('x-resume')
    page.wait_for_selector('.x-choice:visible')
    title = page.locator('.x-story h2').inner_text()
    # Interrupted on the first bank, then again immediately after committing.
    page.reload()
    route()
    press('cross')
    page.wait_for_selector('.x-choice:visible')
    assert title == page.locator('.x-story h2').inner_text()
    press('x-0')
    page.wait_for_selector('.x-after:visible')
    page.reload()
    route()
    assert '举家返回草原' in page.locator('[data-free=cross]').inner_text()
    print('PASS paused, restored first bank, restored destination after choice', flush=True)
    press('cross')
    press('x-skip')
    page.wait_for_selector('.x-choice:visible')
    assert page.locator('.x-story h2').inner_text() != title
    page.keyboard.press('2')
    page.wait_for_selector('.f-game:visible')
    assert not page.locator('.f-delta').count()
    assert not errors, errors
    print('PASS accelerated trip waited for decision and returned to grassland', flush=True)
    browser.close()
