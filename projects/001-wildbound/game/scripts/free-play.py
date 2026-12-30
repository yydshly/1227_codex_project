"""Run a normal speed first generation using keyboard and mouse, with an optional movie.
Start Vite on port 5194 or specify --port PORT. The observer only reads state for aiming and assertions.
"""

from pathlib import Path
from datetime import datetime
from playwright.sync_api import sync_playwright
from base64 import b64decode
import argparse
import json
import time

out = Path("checks") / ("savanna-" + datetime.now().strftime("%Y%m%d-%H%M%S"))
out.mkdir(parents=True)
print(out, flush=True)
parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument("--port", type=int, default=5194)
parser.add_argument("--film", action="store_true")
args = parser.parse_args()
capture = args.film
size = {"width": 1280, "height": 720}
with sync_playwright() as pw:
    browser = pw.chromium.launch(channel="msedge", args=["--autoplay-policy=no-user-gesture-required"])
    page = browser.new_page(
        viewport=size, **({"record_video_dir": out, "record_video_size": size} if capture else {})
    )
    page.set_default_timeout(18000)
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.on("console", lambda e: errors.append(e.text[:180]) if e.type == "error" else None)

    def observe(route):
        response = route.fetch()
        route.fulfill(
            response=response, body=response.text() + "\nwindow.field=()=>range;window.sound=music;"
        )

    page.route("**/src/main.ts*", observe)
    page.route_web_socket("**/*", lambda s: s.on_message(lambda d: None))
    page.goto(f"http://127.0.0.1:{args.port}/")
    page.wait_for_selector(".free-door")
    page.wait_for_timeout(600)
    page.evaluate("""()=>{
    const save=Math.random
    window.restore=()=>Math.random=save
    Math.random=()=>42/4294967295
    window.kid=()=>field().s.animals.find(a=>a.role==='young')
    window.where=()=>{let p=field().s.animals[0];return [p.x,p.z]}
    window.statusNow=()=>{const s=field().s;return [s.t,...where(),s.animals.filter(a=>a.role==='herd').length,s.hay,s.food,s.water,s.home,s.generation,s.status,s.prompt,s.alert,s.feed,s.eco.story,s.eco.step,s.eco.trips,Math.floor(100*kid()?.age),kid()?.bond,s.weather].map(x=>typeof x==='number'?+x.toFixed(1):x)}
 }""")
    page.locator(".free-door").click()
    page.wait_for_selector(".f-game")
    page.evaluate("restore()")
    if capture:
        page.evaluate("""()=>{
   const bus=sound.ctx.createMediaStreamDestination()
   sound.output.connect(bus)
   window.chunks=[];window.rec=new MediaRecorder(bus.stream,{mimeType:'audio/webm;codecs=opus',audioBitsPerSecond:128000})
   rec.ondataavailable=e=>chunks.push(e.data)
   rec.start()
  }""")
    start = time.monotonic()
    marks = {}

    def snap(n):
        ts = round(time.monotonic() - start, 2)
        marks[n] = ts
        print(n, ts, page.evaluate("statusNow()"), flush=True)
        page.screenshot(path=out / (n + ".jpg"), quality=95)

    def pause(ms):
        page.wait_for_timeout(ms)

    def tap(key, hold=220):
        page.keyboard.press(key)
        pause(hold)

    def go(x, z, margin=2.3):
        # Cardinal and diagonal key presses. No changes to coordinates or game time.
        mode = page.evaluate("field().c.mode")
        assert mode != "observe"
        on = set()
        for i in range(260):
            px, pz = page.evaluate("where()")
            dx, dz = x - px, z - pz
            if dx * dx + dz * dz < margin * margin:
                break
            keys = set()
            if abs(dx) > max(0.63, 0.44 * abs(dz)):
                keys.add("d" if dx > 0 else "a")
            if abs(dz) > max(0.63, 0.44 * abs(dx)):
                keys.add("s" if dz > 0 else "w")
            for k in on - keys:
                page.keyboard.up(k)
            for k in keys - on:
                page.keyboard.down(k)
            on = keys
            if page.evaluate("field().s.alert.includes('扑击')"):
                tap("j", 10)
            pause(77)
        for k in on:
            page.keyboard.up(k)
        if i >= 259:
            snap("stuck")
            raise AssertionError((x, z, px, pz))

    def click(cmd):
        page.locator('[data-free="' + cmd + '"]:visible').first.click()

    # Use normal game time. Wait for observable conditions instead of relying on
    # the speed of rendering for cooldowns or the start and end of a fire.
    def until(js, timeout=30000):
        page.wait_for_function("()=>{const s=field().s,e=s.eco;return " + js + "}", timeout=timeout)

    def move_to(n):
        x, z = page.evaluate("n=>{const d=field().s.sites[n];return [d.x,d.z]}", n)
        go(x, z, 1.7)
        until(f"Math.hypot(kid().x - ({x}), kid().z - ({z})) < 8")

    def use(n, total=1):
        move_to(n)
        for _ in range(total):
            until("s.animals[0].cd<=0")
            tap("e")

    def task(n):
        until(f"e.target==={n}")
        use(n)

    def trip(i):
        until("e.outing>=0", 70000)
        site = page.evaluate("field().s.eco.outing")
        use(site)
        if i == 2:
            until(
                "e.enemy && Math.hypot(s.animals[0].x-s.animals.find(a=>a.id===e.enemy).x,s.animals[0].z-s.animals.find(a=>a.id===e.enemy).z)<12"
            )
            snap("hyena")
            tap("r")
        until(f"e.trips.length==={i}")
        assert page.evaluate("field().s.eco.trips.at(-1)") == site
        snap("drinking" if i == 1 else "defence")
        move_to(33)

    def camp(cond):
        end = time.monotonic() + 150
        while not page.evaluate(cond):
            assert time.monotonic() < end and page.evaluate("field().s.status==='playing' && !!kid()"), (
                page.evaluate("statusNow()")
            )
            if page.evaluate("field().s.food<60 && field().s.hay && !field().s.animals[0].cd"):
                tap("b")
            if page.evaluate("!field().s.care && kid().bond<72"):
                tap("f")
            pause(400)

    # Home and dry-season school: rock, spring, firebreak.
    pause(550)
    snap("opening")
    tap("r")
    tap("f")
    snap("friends")
    use(1, 4)
    snap("grass")
    use(0)
    snap("water")
    go(-17, 10)
    use(3)
    snap("den")
    assert page.evaluate("field().s.home===3")
    tap("m")
    snap("map")
    tap("g")
    snap("herd")
    click("lesson:water")
    click("resume")
    task(5)
    tap("f")
    snap("lookout")
    use(32, 3)
    snap("pasture")
    task(6)
    snap("well")
    task(33)
    snap("refuge")
    assert page.evaluate("field().s.eco.step===3")

    # Follow the calf, then drive away the hyena during its warning window.
    trip(1)
    camp("field().s.eco.outing>=0")
    trip(2)
    camp("field().s.weather==='fire'")
    until("e.sheltered")
    snap("sheltered")
    camp("field().s.weather==='rain' && kid().age===1")
    snap("grown")
    assert page.evaluate(
        "field().s.eco.step===4 && field().s.eco.firePassed && field().s.eco.sheltered && field().s.eco.trips.length===2"
    )

    # Refill water and food, then verify the calf takes over the same landscape.
    use(6)
    use(7)
    snap("renewal")
    move_to(3)
    until("s.prompt.includes('接班')")
    snap("home")
    tap("e")
    snap("legacy")
    assert page.evaluate(
        "field().s.generation===2 && field().s.status==='victory' && field().s.animals[0].name==='栗子' && field().s.legacy.includes('water')"
    )
    click("resume")
    pause(900)
    snap("second")
    assert page.evaluate(
        "field().s.eco.story==='elephant' && field().s.eco.trips.length===0 && field().s.eco.springs.includes(6) && field().s.eco.refuge.includes(33)"
    )
    tap("g")
    snap("roots")
    if capture:
        end = time.monotonic()
        raw = page.evaluate("""async()=>{
   await new Promise(res=>{rec.onstop=res;rec.stop()})
   return await new Promise(ok=>{const f=new FileReader();f.onload=()=>ok(f.result.split(',')[1]);f.readAsDataURL(new Blob(chunks))})
  }""")
        (out / "bus.webm").write_bytes(b64decode(raw))
        video = page.video
        tail = time.monotonic() - end
        marks.update(duration=end - start, tail=tail)
        (out / "timing.json").write_text(json.dumps(marks))
    page.close()
    if capture:
        print(video.path(), flush=True)
    browser.close()
    assert not errors, errors
    print("PASS", flush=True)
