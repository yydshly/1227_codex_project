// Single-file export, including the same audio, fonts and art as the web build.
import { readFileSync, readdirSync, writeFileSync, mkdirSync } from 'node:fs'
const read = (p) => readFileSync('dist/' + p, 'utf8')
const type = { mp3: 'audio/mpeg', woff2: 'font/woff2', webp: 'image/webp', svg: 'image/svg+xml' }
const entries = ['fonts', 'art', 'audio'].flatMap((dir) =>
  readdirSync('dist/' + dir).map((n) => dir + '/' + n)
)
const data = Object.fromEntries(
  entries
    .filter((p) => type[p.split('.').pop()])
    .map((p) => [
      p,
      'data:' + type[p.split('.').pop()] + ';base64,' + readFileSync('dist/' + p).toString('base64'),
    ])
)
let html = read('index.html').replace(
  /<link [^>]*href="\.\/(assets\/[^"]+css)"[^>]*>/g,
  (_, p) => '<style>' + read(p) + '</style>'
)
html = html.replaceAll('url(../fonts/', 'url(./fonts/').replace(/<link rel="manifest"[^>]*>/g, '')
html = html.replace(
  /<script [^>]*src="\.\/(assets\/[^"]+js)"[^>]*><\/script>/g,
  (_, p) =>
    '<script>window.WILD_ASSETS=' +
    JSON.stringify(data) +
    '</script><script type="module">' +
    read(p).replaceAll('</script>', '<\\/script>') +
    '</script>'
)
for (const [path, url] of Object.entries(data))
  if (path.startsWith('fonts/') || path.endsWith('svg')) html = html.replaceAll('./' + path, url)
const notices = ['fonts/cinzel.txt', 'fonts/ma-shan-zheng.txt', 'fonts/noto-serif-sc.txt', 'third-party.txt']
  .map((p) => read(p))
  .join('\n')
html = html.replace(
  '</body>',
  () =>
    '<template id="licenses">' +
    notices.replaceAll('&', '&amp;').replaceAll('<', '&lt;') +
    '</template></body>'
)
mkdirSync('release', { recursive: true })
writeFileSync('release/野渡.html', html)
console.log('Offline edition', Math.round(Buffer.byteLength(html) / 1024), 'KiB')
