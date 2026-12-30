"""Offline two-region navigation and combat. Isolated browser, only ordinary player controls."""
import json
import time
from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "checks" / "atlas"
OUT.mkdir(exist_ok=True, parents=True)
errors = []


def launch(browser):
    ctx = browser.new_context(offline=True, viewport=dict(width=1200, height=720), accept_downloads=True)
    page = ctx.new_page()
    page.set_default_timeout(20000)
    page.on("pageerror", lambda err: errors.append(str(err)[:240]))
    page.goto((ROOT / "release" / "野渡.html").as_uri(), timeout=45000)
    page.locator(".free-door").click()
    page.wait_for_selector(".f-game:visible")
    page.wait_for_timeout(500)
    return page


def tap(key):
    page.locator(f'[data-free="{key}"]:visible').first.click()


def photo(name):
    page.wait_for_timeout(400)
    page.screenshot(path=OUT / (name + ".jpg"), quality=92)


def check_bounds(selector):
    assert page.locator(selector).first.evaluate("""el=>{
        const {x,y,width,height,right,bottom}=el.getBoundingClientRect()
        return width>0 && height>0 && x>=0 && y>=0 && right<=innerWidth && bottom<=innerHeight &&
          el.contains(document.elementFromPoint(x+width/2,y+height/2))
    }"""), selector


with sync_playwright() as pw:
    browser = pw.chromium.launch(args=["--enable-unsafe-swiftshader"])
    page = launch(browser)
    page.keyboard.press("m")
    page.wait_for_selector(".f-atlas")
    tap("world")
    photo("world")
    assert "渡河 0 次" in page.locator(".at-grid").inner_text()
    for w, h in [(320, 568), (568, 320), (390, 844)]:
        page.set_viewport_size(dict(width=w, height=h))
        page.wait_for_timeout(290)
        check_bounds(".at-layers [data-free=map]")
        check_bounds(".at-layers [data-free=world]")
    photo("portrait")
    page.locator(".at-layers [data-free=map]").click()
    page.locator("canvas[data-field-map]").click(position={"x": 35, "y": 44})
    photo("pin")
    page.keyboard.press("m")
    page.wait_for_selector(".f-pin-summary [data-free=clear]")
    tap("clear")
    tap("river")
    tap("ford")
    page.wait_for_selector("[data-free=cross]", timeout=38000)
    tap("cross")
    page.wait_for_selector(".x-choice:visible")
    tap("x-0")
    page.wait_for_selector(".f-game.f-delta:visible")
    page.keyboard.press("m")
    photo("wetland")
    page.set_viewport_size(dict(width=1280, height=768))
    tap("world")
    photo("shore")
    assert "渡河 1 次" in page.locator(".at-grid").inner_text()
    page.locator(".at-layers [data-free=map]").click()
    tap("bankpin:1")
    photo("wetpin")
    check_bounds("[data-free=followpin]")
    tap("followpin")
    page.wait_for_selector("[data-free=followpin]:visible", state="hidden")
    assert not errors, errors
    page.context.close()
    print("PASS area, world, two shores and marker controls", flush=True)

    page = launch(browser)
    page.keyboard.press("r")
    page.keyboard.press("z")
    page.keyboard.press("m")
    page.locator('[aria-label="前往琥珀潭"]').click()
    page.wait_for_timeout(3800)
    page.keyboard.press("e")
    page.wait_for_timeout(500)
    page.keyboard.press("m")
    page.locator('[aria-label="前往狮望台"]').click()
    limit = time.monotonic()+27
    strikes = 0
    while time.monotonic() < limit:
        page.wait_for_timeout(120)
        if page.locator("[data-free=fight]:enabled:visible").count():
            strikes += 1
            page.screenshot(path=OUT / f"hit{strikes}.jpg", quality=92)
            page.keyboard.press("k")
        elif strikes and page.locator("[data-free=tend]:visible").count():
            photo("fallen")
            tap("tend")
            photo("care")
            break
    assert strikes >= 2
    page.keyboard.press("n")
    photo("history")
    assert "击杀 1" in page.locator(".duel-report").first.inner_text()
    page.keyboard.press("Escape")
    page.keyboard.press("Escape")
    with page.expect_download() as dl:
        tap("export")
    state = json.loads(dl.value.path().read_text(encoding="utf8"))
    assert state["battle"]["wins"] == 1 and state["battle"]["mode"] == "flank"
    assert state["battle"]["tracks"][0]["kind"] == "lion"
    assert state["animals"][0]["scar"] and not state["animals"][0]["wound"]
    assert not errors, errors
    print("PASS flanking, wound care, territorial change and export", flush=True)
    browser.close()
