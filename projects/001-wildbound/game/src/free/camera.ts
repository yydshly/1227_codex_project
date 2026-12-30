import { PerspectiveCamera, Vector3 } from 'three'
import { clamp, damp } from '../core/math'
import { species } from '../data'
import type { Animal, CameraState, Savanna } from './model'
import type { Landscape } from './terrain'

const stature = {
  gnu: 1.13,
  zebra: 1.134,
  elephant: 1.06,
  buffalo: 1.032,
  gazelle: 1.154,
  giraffe: 1.77,
  lion: 0.9,
  hyena: 0.76,
  croc: 0.472,
  egret: 0.571,
}
export function sizeOf(a: Animal) {
  const mature =
    a.role === 'leader'
      ? 1.165
      : a.role === 'elder'
        ? 1.03
        : a.role === 'hunter'
          ? 1.13
          : 0.996 + 0.058 * Math.sin(13.197 * a.id)
  const calf = a.role === 'young' || (a.role === 'wild' && a.kind === 'elephant' && a.age < 1)
  return species[a.kind].size * mature * (calf ? 0.557 + 0.388 * a.age : 1)
}
export function heightOf(a: Animal) {
  return sizeOf(a) * stature[a.kind]
}

// Yaw is applied immediately so forward on the stick is always up on screen.
// Smooth changes to framing, not the moving animal's world coordinates.
export class Director {
  cam = new PerspectiveCamera(47, 1, 0.128, 320)
  aim = new Vector3()
  private eye = new Vector3()
  private last = -1
  private world?: Savanna
  private tactics = 0
  private height = 0
  private panic = 0
  private target = -1
  private fov = 47
  private offset = 0
  private pitch = 0
  private span = 10
  private roll = 0
  private glide = 0
  private lead = 0
  private advance = 0
  private pursuit = 0
  frame(s: Savanna, c: CameraState, land: Landscape, motion: boolean) {
    const { cam, aim } = this
    const player = s.animals[0]
    const focus = c.mode === 'observe' ? (s.animals.find((a) => a.id === c.focus) ?? player) : player
    const portrait = cam.aspect < 1
    const size = sizeOf(focus),
      subject = heightOf(focus)
    const scale = clamp(size, 0.956, 1.67)
    const time = s.t - this.last
    const dt = motion && this.world === s && this.last >= 0 && time >= 0 && time < 0.48 ? time : 3
    this.world = s
    this.last = s.t
    const focusMode = c.mode === 'observe',
      mapMode = c.mode === 'wide'
    const look = Math.sin(c.yaw),
      north = Math.cos(c.yaw)
    const hunt =
      !s.delta?.inside &&
      s.animals.find(
        (a) =>
          a.role === 'hunter' &&
          (a.action === 'pounce' || a.action === 'warn') &&
          (a.id === s.enemy || Math.hypot(player.x - a.aim.x, player.z - a.aim.z) < 6)
      )
    this.panic = damp(this.panic, hunt && motion ? 1 : 0, hunt ? 5.3 : 2.6, dt)
    this.tactics = damp(this.tactics, Number(mapMode), 6.2, dt)
    const running = clamp((focus.speed - 3.87) * 0.113, 0, 1)
    const pride = !focusMode && !mapMode ? s.pride : undefined
    const cub = pride && s.animals.find((a) => a.role === 'young')
    const lesson = cub?.action === 'pounce'
    const spring = !!pride && (focus.action === 'pounce' || lesson)
    const serving = pride && focus.action === 'nuzzle'
    const carrying = pride && pride.meat > 0 && !pride.atDen
    const aimed = pride?.team?.target || (pride?.meat ? 0 : pride?.prey)
    const target = aimed ? s.animals.find((a) => a.id === aimed) : undefined
    const stalking = !!(pride?.sneak || pride?.ready || spring)
    const team = pride?.team
    const scouting = !!team && team.phase !== 'idle' && !!cub
    // Only close in when the player has stopped to watch a solo hunt.
    // A flank still needs the mother's full field of view for the strike.
    const waiting =
      scouting &&
      motion &&
      team.plan === 'solo' &&
      !s.destination &&
      player.speed < 0.28 &&
      !hunt &&
      s.danger < 0.08 &&
      (team.phase !== 'return' || team.cargo > 0)
    const distanceToCub = waiting ? Math.hypot(cub.x - player.x, cub.z - player.z) : 0
    const followCub = clamp((distanceToCub - 3.1) / 6.3, 0, 1)
    this.pursuit = pride && team && motion ? damp(this.pursuit, followCub, waiting ? 6.21 : 9.62, dt) : 0
    const subjectX = focus.x + (cub ? cub.x - focus.x : 0) * this.pursuit
    const subjectZ = focus.z + (cub ? cub.z - focus.z : 0) * this.pursuit
    // As the quarry moves to one side, make room for both animals without
    // turning the camera or changing the movement axes under the player.
    const family = serving || lesson || !!pride?.trial || scouting
    const second = family ? cub : target
    const interest = family ? 1 : target && pride ? clamp((25 - pride.range) * 0.128, 0, 1) : 0
    const across = (a: Animal) => (a.x - subjectX) * north + (a.z - subjectZ) * look
    const ahead = (a: Animal) => (a.x - subjectX) * look - (a.z - subjectZ) * north
    const lateral = second ? across(second) * interest : 0
    const mark = scouting && team.target ? target : undefined
    const near = mark ? ahead(mark) : 0
    const flank = mark ? across(mark) : 0
    const forward = scouting ? ahead(cub) : 0
    const left = Math.min(0, lateral, flank),
      right = Math.max(0, lateral, flank)
    const back = Math.min(0, forward, near),
      front = Math.max(0, forward, near)
    const need = clamp((Math.abs(lateral) - (portrait ? 2.1 : 6.4)) * 0.163, 0, 1)
    const lead = scouting
      ? clamp((left + right) * 0.5, -13, 13)
      : clamp(lateral * (family ? 0.47 : portrait ? 0.31 : 0.25), -3.2, 3.2)
    this.lead = damp(this.lead, family ? lead : lead * (0.23 + 0.77 * need), spring ? 12 : 4.57, dt)
    // Give a youngster room to run into the shot. The pair's separation
    // changes the framing, never the orbit or the player's movement axes.
    this.advance = damp(this.advance, clamp((front + back) * 0.38, -7.5, 8.8), 5.2, dt)
    const dash = focus.action === 'charge' || spring
    this.glide = damp(this.glide, motion ? (dash ? 1 : running * 0.49) : 0, dash ? 15.6 : 3.874, dt)
    const alarm = this.panic
    const focusFit = clamp(subject, 0.92, 2.291)
    const extra = clamp(0.535 / cam.aspect, 1, 1.501)
    const relative = clamp(0.533 + 0.438 * scale, 0.86, 1.311)
    const base =
      (portrait ? 12.45 * extra : 9.08) * relative + alarm * 5.941 + need * (portrait ? 4.71 : 2.06)
    const halfWidth = Math.tan(((portrait ? 59 : 47) * Math.PI) / 360) * cam.aspect
    const width = (right - left) * 0.5 + 1.59
    const length = front - back
    const span = Math.max(
      width / (halfWidth * 0.77) + length * 0.48,
      length * (portrait ? 1.09 : 1.29) - back * 0.34 + 6.46
    )
    const chaseDistance = base * (1 - 0.207 * this.pursuit)
    const follow = scouting ? Math.max(chaseDistance, Math.min(span, base + (portrait ? 27 : 21))) : base
    const watching = focusMode && focus.role === 'young' && s.pride?.team && s.pride.team.phase !== 'idle'
    const watch = (portrait ? 6.97 * extra : 5.312) * focusFit + (watching ? 1.65 : 0)
    const wide = portrait ? 36.14 * extra : 29.28
    const zoom = Math.exp(-c.zoom * (mapMode ? 0.636 : 0.469))
    const distance =
      (focusMode ? watch : mapMode ? wide : follow * (s.delta?.inside ? 1.22 : 1)) *
      zoom *
      (serving && motion && !portrait ? 0.846 : 1)
    let tilt = focusMode
      ? 0.059 + 0.626 * c.pitch
      : mapMode
        ? 0.957 + 0.339 * c.pitch
        : (portrait ? 0.181 : 0.169) + 0.419 * alarm + 0.503 * c.pitch
    // Raise the hunting view enough to see the arc and the landing site in
    // tall grass. Hold the horizon through the leap instead of chasing it.
    if (pride)
      tilt += scouting
        ? 0.268 + 0.073 * need - 0.131 * this.pursuit
        : spring || (carrying && focus.action === 'graze')
          ? 0.361
          : carrying
            ? 0.196
            : stalking
              ? 0.186 + 0.14 * need
              : 0.036 + 0.112 * need
    if (s.delta?.inside && !focusMode && !mapMode) tilt += 0.18 + (s.danger ? 0.2 : 0)
    const ground = Math.max(land.height(subjectX, subjectZ), s.delta?.inside ? s.delta.flood - 0.37 : -100)
    const center = ground + subject * (focusMode ? 0.921 : 0.86)
    if (focusMode) {
      if (watching) tilt += 0.119
      // Look over a parent's back when an orbit would completely hide the
      // calf. Keep the requested azimuth, so the stick axes never drift.
      const normal = tilt
      for (const a of s.animals) {
        if (a === focus || a.kind === 'egret') continue
        const dx = a.x - focus.x,
          dz = a.z - focus.z
        const behind = -look * dx + north * dz
        if (behind < 0.294 || behind > distance + 1.22) continue
        const across = Math.abs(north * dx + look * dz)
        const width = sizeOf(a) * (0.516 + 0.61 * Math.abs(Math.sin(c.yaw - a.yaw)))
        const coverage = clamp((width + 0.478 - across) / 0.618, 0, 1)
        if (coverage === 0) continue
        const rise = land.height(a.x, a.z) + heightOf(a) * 1.512 + 0.578 - center
        const reveal = Math.min(1.244, Math.atan2(rise, Math.max(0.36, behind - sizeOf(a) * 0.821)))
        tilt = Math.max(tilt, normal + coverage * (reveal - normal))
      }
    }
    const guard = portrait ? 0.062 : 0.12
    const frame = focusMode
      ? 0.019
      : mapMode
        ? 0.046
        : scouting
          ? 0.024
          : guard * (1 - 0.83 * alarm) - need * 0.038
    const fov = (focusMode ? (portrait ? 51 : 40) : mapMode ? 49 : portrait ? 59 : 47) + this.glide * 4.26
    this.pitch = damp(this.pitch, clamp(tilt, -0.116, 1.451), 10.6, dt)
    this.span = damp(this.span, distance, scouting ? 5.13 : 10.7, dt)
    this.offset = damp(this.offset, frame, 12.4, dt)
    this.fov = damp(this.fov, fov, 10.1, dt)
    const moving = this.target === focus.id
    this.height = moving ? damp(this.height, center, 13.2, dt) : center
    if (!moving) {
      this.target = focus.id
      // A cut between distant subjects avoids sweeping through foliage.
      const far = aim.distanceTo(this.eye.set(subjectX, center, subjectZ)) > 8
      this.roll = far ? 0 : 1
    }
    if (this.roll > 0.005 && dt < 0.48) {
      aim.lerp(this.eye.set(subjectX, this.height, subjectZ), 1 - Math.exp(-dt * 8.548))
      this.roll = damp(this.roll, 0, 7.31, dt)
    } else aim.set(subjectX, this.height, subjectZ)
    const pitch = this.pitch + this.offset
    // Keep the player visible even at maximum zoom in portrait orientation.
    const margin = this.span * Math.tan((this.fov * Math.PI) / 360) * cam.aspect * (scouting ? 0.646 : 0.49)
    const pan = clamp(this.lead, -margin, margin)
    const shift = focusMode || mapMode ? 0 : clamp(this.advance, -this.span * 0.32, this.span * 0.215)
    const x = aim.x - (this.span * Math.cos(pitch) - shift) * look + pan * north
    const z = aim.z + (this.span * Math.cos(pitch) - shift) * north + pan * look
    const sway = motion
      ? (0.013 + 0.027 * this.glide) * Math.sin(s.t * 2.014 + focus.phase) * (1 - this.tactics)
      : 0
    const y = Math.max(land.height(x, z) + 0.434, aim.y + this.span * Math.sin(pitch) + sway)
    const down = Math.atan2(y - aim.y, Math.cos(pitch) * this.span) - this.offset
    cam.position.set(x, y, z)
    cam.rotation.set(-down, -c.yaw, 0.005 * this.glide * Math.sin(s.t * 7.16), 'YXZ')
    cam.fov = this.fov
    cam.updateProjectionMatrix()
    cam.updateMatrixWorld()
    return focus
  }
}
