import { build } from 'esbuild'
import { mkdirSync, writeFileSync, copyFileSync, statSync, readdirSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
const encode = (src, dest, options) =>
  execFileSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', '-i', src, ...options, dest])
const beds = ['savanna', 'tundra', 'ocean', 'sky', 'ancient']
const soundtrack = readdirSync('public/audio').filter(
  (name) => name.endsWith('.mp3') && !['crossing.mp3', 'shallows.mp3'].includes(name)
)
const bytes = (dir) =>
  readdirSync(dir, { withFileTypes: true }).reduce((sum, entry) => {
    const name = dir + '/' + entry.name
    return sum + (entry.isDirectory() ? bytes(name) : entry.isFile() ? statSync(name).size : 0)
  }, 0)
for (const target of ['tt', 'wx']) {
  const tt = target === 'tt'
  const dir = 'release/' + (tt ? 'douyin' : 'wechat')
  mkdirSync(dir + '/art', { recursive: true })
  mkdirSync(dir + '/audio', { recursive: true })
  const key = target.toUpperCase()
  await build({
    entryPoints: ['platforms/mini/main.ts'],
    bundle: true,
    alias: { three: 'three-mini' },
    format: 'iife',
    charset: 'utf8',
    minify: true,
    platform: 'browser',
    target: 'es2019',
    legalComments: 'inline',
    outfile: dir + '/game.js',
    define: {
      __TARGET__: JSON.stringify(target),
      __UNIT__: JSON.stringify(process.env[key + '_AD_UNIT'] || ''),
    },
  })
  const id = process.env[key + '_APP_ID']
  const settings = tt
    ? {
        compileType: 'game',
        projectname: 'Wildbound',
        setting: { es6: true, minified: true },
        ...(id ? { appid: id } : {}),
      }
    : {
        description: '野渡',
        projectname: 'Wildbound',
        compileType: 'game',
        appid: id || 'touristappid',
        setting: { es6: true, minified: true, urlCheck: true },
      }
  writeFileSync(dir + '/project.config.json', JSON.stringify(settings, null, 2))
  writeFileSync(
    dir + '/game.json',
    JSON.stringify({ deviceOrientation: 'portrait', showStatusBar: false }, null, 2)
  )
  // The cover is viewed through a portrait window anchored at 56% of the
  // spare width. Preserve the entire visible area even on square screens.
  // Spend the saved bytes on more vertical detail, up from 756 pixels.
  for (const id of beds) {
    encode('public/art/' + id + '.webp', dir + '/art/' + id + '.jpg', [
      '-vf',
      'scale=1408:792,crop=808:792:336:0',
      '-pix_fmt',
      'yuvj420p',
      '-q:v',
      '3',
    ])
  }
  execFileSync('python', [
    '-c',
    'from fontTools.ttLib import TTFont; f=TTFont("public/fonts/brush.woff2",recalcTimestamp=False);f.flavor=None;f.save("' +
      dir +
      '/brush.ttf")',
  ])
  copyFileSync('public/fonts/ma-shan-zheng.txt', dir + '/font-license.txt')
  copyFileSync('node_modules/three-mini/LICENSE', dir + '/engine-license.txt')
  for (const name of soundtrack) {
    const id = name.slice(0, -4)
    const out = dir + '/audio/' + name
    // Keep one sample timeline for the indexed calls. The second host gets
    // the same encoded bytes, with no second lossy conversion.
    if (tt)
      encode('public/audio/' + name, out, [
        '-map_metadata',
        '-1',
        '-vn',
        '-ac',
        '1',
        '-ar',
        id === 'narrator' ? '16000' : '24000',
        '-c:a',
        'libmp3lame',
        '-b:a',
        id === 'narrator' ? '24k' : beds.includes(id) || id === 'hooves' ? '32k' : '40k',
      ])
    else copyFileSync('release/douyin/audio/' + name, out)
  }
  console.log(
    target,
    'bundle kB',
    Math.round(statSync(dir + '/game.js').size / 1024),
    'clips',
    soundtrack.length,
    'audio bytes',
    bytes(dir + '/audio'),
    'total bytes',
    bytes(dir)
  )
}
