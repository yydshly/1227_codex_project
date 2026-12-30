"""Run against Vite on 127.0.0.1:5192. Nothing is saved outside the test browser.

Listen to the actual narrator gain node, including after resuming a checkpoint.
Only the development response is instrumented. Inputs and choices use the UI,
and the pilot advances the uneventful stretches through normal fixed steps.
"""
from playwright.sync_api import sync_playwright


PROBE = """
window.spoken = () => ({session, dialog, page, p, music})
window.takes = []
const nativeStart = AudioBufferSourceNode.prototype.start
AudioBufferSourceNode.prototype.start = function(...args) {
  if (music.reading?.source === this) {
    const [when, offset, duration] = args
    const rec = {key:music.line, when, offset, duration, peak:0, ended:false}
    takes.push(rec)
    const meter = this.context.createAnalyser()
    meter.fftSize = 2048
    const samples = new Float32Array(meter.fftSize)
    music.reading.level.connect(meter)
    const timer = setInterval(() => {
      meter.getFloatTimeDomainData(samples)
      for(const value of samples) rec.peak = Math.max(rec.peak, Math.abs(value))
    }, 25)
    this.addEventListener('ended', () => {
      rec.ended = true
      clearInterval(timer)
      meter.disconnect()
    }, {once:true})
  }
  return nativeStart.apply(this, args)
}
"""


def instrument(route):
    response = route.fetch()
    route.fulfill(response=response, body=response.text() + '\n' + PROBE)


with sync_playwright() as pw:
    browser = pw.chromium.launch(args=['--enable-unsafe-swiftshader'])
    pg = browser.new_page(viewport={'width': 1120, 'height': 700})
    pg.set_default_timeout(16000)
    errors = []
    pg.on('pageerror', lambda e: errors.append(str(e)[:300]))
    pg.on('console', lambda m: errors.append(m.text[:300]) if m.type == 'error' else None)
    pg.route('**/src/main.ts*', instrument)
    pg.route_web_socket('**/*', lambda ws: ws.on_message(lambda msg: None))
    pg.goto('http://127.0.0.1:5192/')
    clips = pg.evaluate("async()=>(await import('/src/data/narration.ts')).narration")
    script = pg.evaluate("async()=>(await import('/src/data/narration.ts')).script")

    def act(key):
        pg.locator('[data-action="' + key + '"]:visible').first.click()

    def wait(test, arg=None):
        pg.wait_for_function(test, arg=arg, polling=30)

    def silent():
        # Pausing can play the menu music. All previous narrator sources must
        # have actually ended, including those released during a short fade.
        wait("!spoken().music.reading && takes.every(t=>t.ended)")

    def paused():
        pg.keyboard.press('Escape')
        wait("spoken().dialog==='pause' && spoken().session.paused")
        silent()
        tick = pg.evaluate('spoken().session.journey.ticks')
        pg.wait_for_timeout(300)
        assert tick == pg.evaluate('spoken().session.journey.ticks')
        silent()
        return pg.evaluate('spoken().session.r.story.captionTime')

    def caption(line):
        # Check the text and its visibility in one frame, even on software GL.
        selector = '#welcome small' if line == 'home' else '#caption'
        wait("""([selector,text])=>{
          const e=document.querySelector(selector)
          return e?.innerText.trim()===text && e.getClientRects().length>0 &&
            getComputedStyle(e).visibility==='visible'
        }""", [selector, script[line]])

    def heard(line, skip=0):
        wait("""line => {
          const t = takes.at(-1)
          return t?.key===line && !t.ended && t.peak>0.001
        }""", line)
        caption(line)
        record = pg.evaluate('takes.at(-1)')
        start, length = clips[line]
        assert abs(record['offset'] - start - skip) < .06, (record, skip)
        assert abs(record['duration'] + record['offset'] - start - length) < .01, record
        assert pg.evaluate('takes.filter(t=>!t.ended).length') == 1
        print('AUDIBLE', line, 'offset', round(record['offset'], 3), 'duration',
              round(record['duration'], 3), 'peak', round(record['peak'], 4), flush=True)

    def narration(enabled):
        act('options')
        toggle = pg.locator('input[data-value=narration]')
        assert toggle.is_checked() != enabled
        toggle.set_checked(enabled)
        assert pg.evaluate("JSON.parse(localStorage.getItem('wildbound:fieldbook:1')).narration") == enabled
        act('dismiss')
        wait("spoken().dialog==='pause'")

    act('options')
    act('quality:light')
    act('dismiss')
    act('setup')
    act('mode:quick')
    wait("spoken().music.ctx?.state==='running'")
    pg.evaluate("window.originalRandom=Math.random; Math.random=()=>.2801223")
    act('go')
    pg.evaluate("Math.random=window.originalRandom")
    wait('spoken().session?.r.elapsed>1.5')
    assert pg.evaluate('spoken().session.r.config.seed') == 352110
    heard('savanna')
    assert pg.evaluate('spoken().music.channels.music.gain.value < spoken().p.music/200')
    left = paused()
    offset = clips['savanna'][1] + .2 - left
    act('resume')
    heard('savanna', offset)
    assert pg.evaluate('takes.length') == 2
    paused()
    narration(False)
    silent()
    assert pg.evaluate('takes.length') == 2
    # Reload the stopped checkpoint before spending the rest of the caption.
    pg.reload()
    wait("spoken().session?.paused && spoken().dialog==='pause'")
    assert pg.evaluate('!spoken().p.narration')
    act('resume')
    caption('savanna')
    pg.wait_for_timeout(300)
    silent()
    assert pg.evaluate('takes.length') == 0
    paused()
    narration(True)
    act('resume')
    print('PASS pause, resume offset, captions with voice off, reload, re-enable', flush=True)

    pg.evaluate("""async()=>{
      const {pilot} = await import('/tests/driver.ts')
      window.advance = () => {
        const {session:s}=spoken(), {journey:j,r}=s
        while(r.state==='running' && j.ticks < 24000) {
          const cmd=pilot(r,'active',()=>j.call())
          for(let i=0;i<8 && r.state==='running';i++) j.step(cmd)
        }
        s.last=performance.now()
        return r.story.pending?.kind ?? r.state
      }
    }""")

    def next_scene():
        while True:
            event = pg.evaluate('advance()')
            if event != 'choosing':
                return event
            pg.locator('.talent:visible').first.click()

    for kind, choice, line in [('share', 0, 'share'), ('learn', 1, 'guard'),
                                ('danger', 1, 'farewell'), ('home', 0, None)]:
        event = next_scene()
        assert event == kind, (event, kind, errors)
        wait("spoken().dialog==='story'")
        silent()
        ticks = pg.evaluate('spoken().session.journey.ticks')
        if kind == 'share':
            paused()
            act('resume')
            wait("spoken().dialog==='story' && spoken().session.storySeconds>.25")
            silent()
            assert ticks == pg.evaluate('spoken().session.journey.ticks')
        act('decide:' + str(choice))
        if line:
            heard(line)
    assert next_scene() == 'won', errors
    heard('home')
    pg.wait_for_selector('.report')
    silent()
    assert pg.evaluate("spoken().p.lines.gnu.generation===2")
    act('succeed')
    heard('inherit')
    paused()
    sequence = pg.evaluate('takes.map(t=>t.key)')
    assert sequence[-5:] == ['share', 'guard', 'farewell', 'home', 'inherit'], sequence
    assert not errors, errors
    print('PASS choices, danger, arrival, second generation, no leaked narrator sources', flush=True)
    browser.close()
