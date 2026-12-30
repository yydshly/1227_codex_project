export const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x))
export const mix = (a: number, b: number, t: number) => a + (b - a) * t
export const ease = (x: number) => x * x * (3 - 2 * x)
export const damp = (x: number, target: number, rate: number, dt: number) =>
  mix(x, target, 1 - Math.exp(-dt * rate))
export function random(seed: number) {
  return () => {
    let t = (seed = (seed + 0x6d2b79f5) | 0)
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
export function shuffle<T>(rand: () => number, source: T[]) {
  const a = source.slice()
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1))
    ;[a[i], a[j]] = [a[j], a[i]]
  }
  return a
}
export function clock(n: number) {
  return Math.floor(n / 60) + ':' + String(Math.floor(n % 60)).padStart(2, '0')
}
export const fmt = (n: number) => Math.round(n).toLocaleString('zh-CN')
