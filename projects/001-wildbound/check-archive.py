"""Check the offline project index, archival evidence and links. Uses game/requirements.txt."""
from pathlib import Path
from urllib.parse import unquote, urlsplit
from playwright.sync_api import sync_playwright

BASE = Path(__file__).resolve().parent
CATALOG = BASE.parents[1] / "index.html"


def check(browser):
    errors = []
    page = browser.new_page(reduced_motion="reduce", offline=True)
    page.on("pageerror", lambda err: errors.append(str(err)))
    page.set_default_timeout(6500)
    page.goto(CATALOG.as_uri())
    assert page.locator(".card").count() >= 12
    page.locator(".card[href='#001']").click()
    page.locator("dialog .archive").click()
    page.wait_for_url((BASE / "index.html").as_uri())
    page.evaluate("document.fonts.ready")
    stages = page.locator(".periods button")
    assert stages.count() == 6
    for i in range(stages.count()):
        stages.nth(i).click()
        page.locator("#frame").evaluate("image => image.decode()")
        assert stages.nth(i).get_attribute("aria-pressed") == "true"
        anchor = page.locator("#detail").get_attribute("href").split("#")[1]
        assert 'id="' + anchor + '"' in (BASE / "game/docs/index.html").read_text("utf8")
    for href in page.locator("a").evaluate_all("list => list.map(a => a.getAttribute('href'))"):
        url = urlsplit(href)
        if url.path:
            target = (BASE / unquote(url.path)).resolve()
            assert target.is_relative_to(CATALOG.parent) and target.is_file(), href
        else:
            assert page.locator(href).count() == 1, href
    slider = page.locator("#generation")
    for name, totals in [("solo", ["11", "50", "15", "0"]), ("team", ["8", "54", "16", "0"])]:
        page.locator(f"[data-team={name}]").click()
        assert page.locator(".bars b").all_text_contents() == totals
        seen = [0, 0]
        for generation in range(11, 31):
            slider.fill(str(generation))
            assert page.locator("#num").inner_text() == str(generation)
            assert page.locator("#pair li").count() == 6
            for version in (0, 1):
                body = page.locator("#pair article").nth(version)
                seen[version] += int(body.locator(".repeat").count() > 0)
        assert seen == [int(totals[2]), int(totals[3])]
        assert page.locator(".move button").last.is_disabled()
        page.locator(".move button").first.click()
        assert slider.input_value() == "29"
    for width in (1440, 1024, 768, 390, 320):
        page.set_viewport_size({"width": width, "height": 870})
        for stage in stages.all():
            stage.click()
            assert page.evaluate("document.documentElement.scrollWidth <= innerWidth"), width
    page.locator(".book").click()
    page.wait_for_url((BASE / "game/docs/index.html").as_uri())
    assert page.locator(".routes button").count() == 5
    page.goto(CATALOG.as_uri() + "#001")
    page.locator("#related").click()
    page.wait_for_url(CATALOG.as_uri() + "#007")
    page.wait_for_function("document.querySelector('#title').textContent === '借我八十年'")
    assert page.locator("dialog .archive").count() == 0
    assert not errors, errors
    print("PASS catalog, 6 milestones, 80 generation records, 5 widths, handbook, related project")


if __name__ == "__main__":
    with sync_playwright() as pw:
        session = pw.chromium.launch()
        try:
            check(session)
        finally:
            session.close()
