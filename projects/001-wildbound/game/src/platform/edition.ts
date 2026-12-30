export const webPreview =
  typeof document !== 'undefined' &&
  document.querySelector('meta[name=wild-site]')?.getAttribute('content') === 'preview'
