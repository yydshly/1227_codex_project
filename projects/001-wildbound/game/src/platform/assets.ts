declare global {
  interface Window {
    WILD_ASSETS?: Record<string, string>
  }
}
export function asset(path: string) {
  return window.WILD_ASSETS?.[path] ?? './' + path
}
export const art = (id: string) => asset('art/' + id + '.webp')
