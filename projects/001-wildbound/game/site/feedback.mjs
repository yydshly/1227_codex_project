// Private console only. No login data, database or administrative route in the web root.
import { db, expire, publicDir } from './db.mjs'
import { resolve, sep } from 'node:path'
import { existsSync, chmodSync } from 'node:fs'
const [verb, what, mode] = process.argv.slice(2)
expire()
const selection = 'SELECT reference,created,version,category,scene,message,state FROM letters'
if (verb === 'list') {
  if (what && !['all', 'new', 'open', 'done'].includes(what)) throw Error('Expected all, new, open or done')
  const data = db.prepare(
    selection + (what === 'all' ? '' : ' WHERE state=?') + ' ORDER BY number DESC LIMIT 100'
  )
  const items = what === 'all' ? data.all() : data.all(what || 'new')
  console.log(JSON.stringify(items, null, 2))
} else if (verb === 'set' && what && ['new', 'open', 'done'].includes(mode)) {
  const result = db.prepare('UPDATE letters SET state=? WHERE reference=?').run(mode, what)
  console.log(result.changes ? 'OK' : 'No matching ticket')
  if (!result.changes) process.exitCode = 1
} else if (verb === 'export') {
  for (const row of db.prepare(selection + ' ORDER BY number').iterate()) console.log(JSON.stringify(row))
} else if (verb === 'backup' && what) {
  const dest = resolve(what)
  if (dest === publicDir || dest.startsWith(publicDir + sep)) throw Error('Use a private backup directory')
  if (existsSync(dest)) throw Error('Destination already exists')
  db.prepare('VACUUM INTO ?').run(dest)
  if (process.platform !== 'win32') chmodSync(dest, 0o600)
  console.log('OK')
} else {
  console.log(
    'node feedback.mjs list [new|open|done|all]\nnode feedback.mjs set <reference> open|done|new\nnode feedback.mjs export\nnode feedback.mjs backup <new-file>'
  )
}
db.close()
