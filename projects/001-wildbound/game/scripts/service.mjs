import { createHash } from 'node:crypto'
import { readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { join, relative } from 'node:path'
import { pathToFileURL } from 'node:url'
export function worker(base, version) {
  const hash = (bytes) => createHash('sha256').update(bytes).digest('hex')
  const inventory = {}
  for (const file of readdirSync(base, { recursive: true, withFileTypes: true })) {
    if (!file.isFile() || file.name === 'sw.js') continue
    const path = join(file.parentPath, file.name)
    inventory[relative(base, path).replaceAll('\\', '/')] = hash(readFileSync(path))
  }
  const build = hash(JSON.stringify([version, inventory, readFileSync('site/play-worker.js', 'utf8')])).slice(
    0,
    18
  )
  const script =
    'const BUILD=' +
    JSON.stringify(build) +
    ',VERSION=' +
    JSON.stringify(version) +
    ',INVENTORY=' +
    JSON.stringify(inventory) +
    ';\n' +
    readFileSync('site/play-worker.js', 'utf8')
  writeFileSync(join(base, 'sw.js'), script)
  return build
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href)
  console.log('Offline build', worker('dist', JSON.parse(readFileSync('package.json')).version))
