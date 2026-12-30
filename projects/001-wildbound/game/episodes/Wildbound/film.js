// Deterministic gameplay capture. The production scene, HUD, camera, and sim
// tick here just as in a session. Only player inputs and wall time are supplied.
import { WebGLRenderer } from 'three'
import { Run, STEP } from '../../src/core/run'
import { idle } from '../../src/core/model'
import { Panorama } from '../../src/view/panorama'
import { HUD } from '../../src/ui/hud'
import { defaultProfile } from '../../src/platform/save'
import { pilot } from '../../tests/driver'

const canvas = document.getElementById('world')
const screen = document.getElementById('screen')
const renderer = new WebGLRenderer({
  canvas,
  antialias: false,
  alpha: false,
  powerPreference: 'high-performance',
})
const profile = defaultProfile()
profile.quality = 'high'
document.body.classList.add('playing')
const W = innerWidth,
  H = innerHeight
const shots = [
  { world: 'savanna', starter: 'gnu', at: 0, duration: 5 },
  { world: 'savanna', starter: 'gnu', at: 224, duration: 5 },
  { world: 'tundra', starter: 'deer', at: 225, duration: 4.5 },
  { world: 'ocean', starter: 'whale', at: 0, duration: 5.5 },
  { world: 'sky', starter: 'crane', at: 172, duration: 5 },
  { world: 'ancient', starter: 'trike', at: 223, duration: 5 },
]
let run, view, hud, tick
window.cuts = shots.map((s) => s.duration)
window.openShot = (index) => {
  view?.dispose()
  const { world, starter, at } = shots[index]
  run = new Run({ world, mode: 'quick', lineage: 1, starter, seed: 352110 })
  view = new Panorama(renderer, run, profile)
  view.resize(W, H, 1.58)
  while (run.s < at && run.state === 'running') {
    const cmd = pilot(run)
    for (let i = 0; i < 5; i++) run.step(STEP, cmd)
    if (run.state === 'choosing') run.choose(run.choices[0])
    view.camera()
  }
  if (run.state !== 'running') throw Error('Could not reach shot')
  hud = new HUD(run, view, profile, screen)
  hud.resize(W, H)
  tick = 0
  return { size: run.group.length, s: run.s }
}
window.renderFrame = (frame) => {
  const next = Math.round(frame / (24 * STEP))
  while (tick < next) {
    const cmd = run.s < 14 ? idle() : pilot(run)
    run.step(STEP, cmd)
    tick++
  }
  view.frame(false)
  hud.frame()
  for (const fx of screen.getAnimations({ subtree: true })) if (fx instanceof CSSTransition) fx.finish()
  return [run.state, run.group.length]
}
