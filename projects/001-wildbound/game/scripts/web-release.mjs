import {
  readFileSync,
  writeFileSync,
  mkdirSync,
  copyFileSync,
  cpSync,
  existsSync,
  mkdtempSync,
} from 'node:fs'
import { resolve, join } from 'node:path'
import { spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { worker } from './service.mjs'
import { build } from 'vite'
const full = process.argv.includes('--full'),
  base = resolve(process.env.WB_OUTPUT || 'publish')
mkdirSync(base, { recursive: true })
const notes = JSON.parse(readFileSync('site/notes.json', 'utf8'))
const version = JSON.parse(readFileSync('package.json', 'utf8')).version
if (notes[0].version !== version) throw Error('Update the release notes before publishing')
const label = 'Wildbound-Web-' + version + (full ? '-Full' : '')
const temp = mkdtempSync(join(base, 'candidate-'))
const root = join(temp, 'app'),
  site = join(root, 'public'),
  game = join(site, 'play')
const desktop = join(temp, 'desktop')
mkdirSync(join(site, 'frames'), { recursive: true })
const run = (cmd, args) => {
  const r = spawnSync(cmd, args, { stdio: 'inherit' })
  if (r.error || r.status) throw Error('Build failed: ' + cmd)
}
run('python', ['scripts/fonts.py'])
await build({ build: { outDir: game, emptyOutDir: false } })
const win = 'release/windows/'
if (process.platform === 'win32' && existsSync(win + 'WebView2Loader.dll')) {
  mkdirSync(desktop, { recursive: true })
  for (const file of [
    'Microsoft.Web.WebView2.Core.dll',
    'Microsoft.Web.WebView2.WinForms.dll',
    'WebView2-LICENSE.txt',
    'WebView2Loader.dll',
  ])
    copyFileSync(win + file, join(desktop, file))
  const sdk = resolve('platforms/windows')
  const dlls = ['Microsoft.Web.WebView2.Core.dll', 'Microsoft.Web.WebView2.WinForms.dll'].map((f) =>
    join(desktop, f)
  )
  run(join(process.env.WINDIR, 'Microsoft.NET/Framework64/v4.0.30319/csc.exe'), [
    '/nologo',
    '/target:winexe',
    '/platform:x64',
    '/optimize+',
    '/codepage:65001',
    '/out:' + join(desktop, 'Wildbound.exe'),
    '/win32manifest:' + join(sdk, 'app.manifest'),
    '/win32icon:' + join(sdk, 'wildbound.ico'),
    '/reference:System.dll,System.Drawing.dll,System.Windows.Forms.dll,' + dlls.join(','),
    join(sdk, 'App.cs'),
  ])

  cpSync(game, join(desktop, 'content'), { recursive: true })
  worker(join(desktop, 'content'), version)
}
const index = join(game, 'index.html')
const edition = full ? 'full' : 'preview'
writeFileSync(
  index,
  readFileSync(index, 'utf8').replace('<head>', '<head><meta name="wild-site" content="' + edition + '">')
)
const gameBuild = worker(game, version)
for (const name of [
  'server.mjs',
  'db.mjs',
  'feedback.mjs',
  'README.md',
  'Dockerfile',
  'compose.yaml',
  '.env.example',
  '.dockerignore',
  'Caddyfile',
  'start.cmd',
])
  copyFileSync('site/' + name, join(root, name))
for (const file of ['opening.jpg', 'lion.jpg', 'cross-croc.jpg', 'Crossing.mp4'])
  copyFileSync('release/press/' + file, join(site, 'frames', file))
for (const file of ['field.js', 'field.css']) copyFileSync('site/client/' + file, join(site, file))
copyFileSync('site/legacy-sw.js', join(site, 'sw.js'))
const signature = createHash('sha256').update(gameBuild).update(JSON.stringify(notes))
for (const file of ['field.js', 'field.css', 'index.html'])
  signature.update(readFileSync('site/client/' + file))
const id = signature.digest('hex').slice(0, 16)
const log = notes
  .map(
    (n, i) =>
      '<details' +
      (i === 0 ? ' open' : '') +
      '><summary><span>v' +
      n.version +
      '</span>' +
      n.title +
      '</summary><ul>' +
      n.items.map((v) => '<li>' + v + '</li>').join('') +
      '</ul></details>'
  )
  .join('')
const html = readFileSync('site/client/index.html', 'utf8')
  .replaceAll('@@BUILD@@', id)
  .replaceAll('@@VERSION@@', version)
  .replaceAll(
    '@@NOTE@@',
    full ? '免费游玩 · 无需下载 · 本机存档' : '免费试玩 · 自由生存至首次交班 · 五章迁徙'
  )
  .replace('@@LOG@@', log)
  .replace('@@NEWS@@', notes[0].title)
if (html.includes('@@')) throw Error('Missing page variable')
writeFileSync(join(site, 'index.html'), html)
writeFileSync(join(site, 'version.json'), JSON.stringify({ version, edition, build: id, gameBuild }))
run('python', ['scripts/web-zip.py', temp, base, label, version])
writeFileSync(join(base, 'latest.json'), JSON.stringify({ temp, root, edition, version, id, label, desktop }))
console.log('Release candidate', root)
