"""Verify the offline project guide and its source links without starting a web server."""
from pathlib import Path
import json
import re
from urllib.parse import unquote, urlsplit

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
PAGE = ROOT / "docs" / "index.html"


def file_ref(base, href):
    url = urlsplit(href)
    assert not url.scheme and not url.netloc, href
    path = (base.parent / unquote(url.path)).resolve()
    assert path.is_relative_to(ROOT) and path.is_file(), href
    return path


def check_page(page):
    errors = []
    page.on("pageerror", lambda exc: errors.append(str(exc)))
    def failed(request):
        # Closing a playing media element cancels its remaining byte ranges.
        if request.resource_type == "media" and request.failure == "net::ERR_ABORTED":
            return
        errors.append((request.url, request.failure))

    page.on("requestfailed", failed)
    page.route("http://**/*", lambda route: route.abort())
    page.route("https://**/*", lambda route: route.abort())
    page.goto(PAGE.as_uri())
    page.evaluate("document.fonts.ready")
    assert json.loads((ROOT / "package.json").read_text("utf8"))["version"] in page.title()
    assert page.evaluate("document.fonts.check('80px Ink') && document.fonts.check('16px Wild')")
    refs = set()

    def remember():
        refs.update(page.locator("[src], a[href], link[href]").evaluate_all(
            "els => els.map(el => el.getAttribute('src') || el.getAttribute('href'))"))

    def image(selector):
        page.locator(selector).evaluate("img => img.decode()")
        remember()

    def fits():
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth"), page.viewport_size

    page.evaluate("document.querySelectorAll('img').forEach(i => i.loading='eager')")
    page.evaluate("Promise.all(Array.from(document.images, i => i.decode()))")
    pictures = set()
    for _ in range(5):
        image("#art")
        pictures.add(page.locator("#art").get_attribute("src"))
        page.locator(".next").click()
    assert len(pictures) == 5
    page.locator(".prev").click()
    assert "生命纪元" in page.locator("#art-name").inner_text()
    routes = page.locator(".routes button")
    assert routes.count() == 5
    steps = 0
    for i in range(routes.count()):
        routes.nth(i).click()
        buttons = page.locator("#steps button")
        for j in range(buttons.count()):
            buttons.nth(j).click()
            image("#still")
            assert page.locator("#change h3").inner_text() in buttons.nth(j).inner_text()
            assert page.locator("#steps [aria-pressed=true]").count() == 1
            steps += 1
        page.locator(".next-step").click()
        assert buttons.first.get_attribute("aria-pressed") == "true"
    assert steps == 21
    for i, value in [(1, "体力 −16"), (0, "饱食 −6")]:
        page.locator(".options button").nth(i).click()
        assert value in page.locator("#consequence").inner_text()
    search = page.locator("input[type=search]")
    search.fill("saga.ts")
    assert page.locator("details[open]").count() == 1
    search.fill("no-results-999")
    assert page.locator("#modules > p").is_visible()
    search.fill("")
    assert page.locator("details:visible").count() == 9
    page.locator("summary").first.click()
    for button in page.locator("#stage, [data-view]").all():
        button.click()
        image("dialog img")
        page.keyboard.press("Escape")
        page.wait_for_selector("#viewer img", state="detached")
    for button in page.locator("[data-audio]").all():
        button.click()
        page.wait_for_function("() => document.querySelector('audio').currentTime > 0")
        remember()
    page.locator("[data-film]").first.click()
    video = page.locator("video")
    remember()
    assert page.locator("audio").evaluate("a => a.paused")
    page.wait_for_function("() => document.querySelector('video').currentTime > 0")
    assert video.evaluate("v => v.videoWidth > 0")
    page.locator(".close").click()
    page.wait_for_selector("video", state="detached")
    for href in refs:
        if href.startswith("#"):
            assert page.locator(href).count() == 1, href
        else:
            file_ref(PAGE, href)
    for md in [ROOT / "README.md", PAGE.parent / "版本回顾.md"]:
        for ref in re.findall(r"\]\(([^)]+)\)", md.read_text("utf8")):
            if not ref.startswith("http://127.0.0.1:"):
                target = file_ref(md, ref)
                anchor = urlsplit(ref).fragment
                if anchor and target == PAGE:
                    assert page.locator("#" + anchor).count() == 1, ref
    for width in [1440, 1024, 768, 390, 320]:
        page.set_viewport_size({"width": width, "height": 850})
        fits()
        for i in range(routes.count()):
            routes.nth(i).click()
            fits()
        search.fill("ts")
        fits()
        search.fill("")
    assert not errors, errors
    print(f"PASS offline handbook: {steps} stops, {len(refs)} references, 5 widths, audio and video")


if __name__ == "__main__":
    with sync_playwright() as pw:
        browser = pw.chromium.launch()
        try:
            check_page(browser.new_page(reduced_motion="reduce"))
        finally:
            browser.close()
