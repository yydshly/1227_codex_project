import type { Profile } from '../../src/platform/save'
import { KEY, defaultProfile } from '../../src/platform/save'
import { parseProfile } from '../../src/platform/migration'

type Touch = { identifier: number; clientX: number; clientY: number }
type Change = (event: { changedTouches: Touch[] }) => void
export type Clip = {
  src: string
  loop: boolean
  volume: number
  play(): void | Promise<void>
  pause(): void
  currentTime?: number
  startTime?: number
  playbackRate?: number
  seek?(seconds: number): void
  destroy?(): void
}
type Rewarded = {
  load(): Promise<void>
  show(): Promise<void>
  onClose(cb: (result?: { isEnded: boolean }) => void): void
  onError(cb: () => void): void
}
type Device = {
  windowWidth: number
  windowHeight: number
  pixelRatio: number
  safeArea?: { top: number; bottom: number }
}
export type MiniHost = {
  createCanvas(): HTMLCanvasElement
  createImage(): HTMLImageElement
  getWindowInfo?(): Device
  getSystemInfoSync(): Device
  getMenuButtonBoundingClientRect?(): { bottom: number }
  getStorageSync(k: string): unknown
  setStorageSync(k: string, v: string): void
  onTouchStart(fn: Change): void
  onTouchMove(fn: Change): void
  onTouchEnd(fn: Change): void
  onTouchCancel(fn: Change): void
  onShow(fn: () => void): void
  onHide(fn: () => void): void
  onWindowResize?(fn: () => void): void
  createInnerAudioContext?(): Clip
  createRewardedVideoAd?(opts: { adUnitId: string }): Rewarded
  loadFont?(file: string): string
  showModal?(o: { title: string; content: string; showCancel: boolean }): void
  setKeepScreenOn?(o: { keepScreenOn: boolean }): void
}
export function profile(api: MiniHost): Profile {
  try {
    const val = api.getStorageSync(KEY)
    if (typeof val === 'string' && val.length > 0) return parseProfile(val)
  } catch {}
  return { ...defaultProfile(), mode: 'quick', quality: 'light' }
}
export function persist(api: MiniHost, p: Profile) {
  // Keep native key-value entries small. Total records and best routes survive separately.
  const snapshot = { ...p, records: p.records.slice(0, 12) }
  try {
    api.setStorageSync(KEY, JSON.stringify(snapshot))
    return true
  } catch {
    return false
  }
}
export function canvasForRenderer(api: MiniHost) {
  const canvas = api.createCanvas()
  if (!canvas.addEventListener) canvas.addEventListener = () => {}
  if (!canvas.removeEventListener) canvas.removeEventListener = () => {}
  let gl: WebGLRenderingContext | WebGL2RenderingContext | null = null
  try {
    gl = canvas.getContext('webgl2', { alpha: false, antialias: false })
  } catch {}
  if (!gl) gl = canvas.getContext('webgl', { alpha: false, antialias: false })
  if (!gl) throw Error('WebGL unavailable')
  return { canvas, context: gl, alpha: false, antialias: false }
}
export class RewardedOption {
  private ad?: Rewarded
  private claim?: () => void
  constructor(
    api: MiniHost,
    id: string,
    private fail: () => void
  ) {
    if (!id || !api.createRewardedVideoAd) return
    try {
      const ad = (this.ad = api.createRewardedVideoAd({ adUnitId: id }))
      ad.onError(() => this.failed())
      ad.onClose((result) => {
        const fn = this.claim
        this.claim = undefined
        if (result?.isEnded === true) fn?.()
      })
    } catch {
      this.ad = undefined
    }
  }
  get available() {
    return !!this.ad && !this.claim
  }
  private failed() {
    if (this.claim) {
      this.claim = undefined
      this.fail()
    }
  }
  async show(claim: () => void) {
    if (!this.available) return
    this.claim = claim
    try {
      await this.ad!.load()
      if (this.claim === claim) await this.ad!.show()
    } catch {
      this.failed()
    }
  }
}
