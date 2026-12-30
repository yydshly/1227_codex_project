import { DatabaseSync } from 'node:sqlite'
import { mkdirSync, chmodSync } from 'node:fs'
import { dirname, join, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
export const root = dirname(fileURLToPath(import.meta.url))
export const publicDir = join(root, 'public')
export const database = resolve(process.env.DATA_DIR || join(root, 'data'))
if (database === publicDir || database.startsWith(publicDir + sep))
  throw Error('DATA_DIR must be outside public/')
mkdirSync(database, { recursive: true, mode: 0o700 })
const dbPath = join(database, 'letters.sqlite')
export const db = new DatabaseSync(dbPath)
if (process.platform !== 'win32') chmodSync(dbPath, 0o600)
db.exec(`PRAGMA busy_timeout=4000;PRAGMA journal_mode=WAL;PRAGMA synchronous=FULL;PRAGMA secure_delete=ON;
CREATE TABLE IF NOT EXISTS letters (
 number INTEGER PRIMARY KEY, reference TEXT UNIQUE NOT NULL,
 request TEXT UNIQUE NOT NULL, created TEXT NOT NULL, version TEXT NOT NULL,
 category TEXT NOT NULL, scene TEXT NOT NULL, message TEXT NOT NULL,
 state TEXT NOT NULL DEFAULT 'new'
);
CREATE INDEX IF NOT EXISTS received ON letters(created);`)
export function expire() {
  db.prepare('DELETE FROM letters WHERE created<?').run(new Date(Date.now() - 90 * 86400000).toISOString())
  db.exec('PRAGMA wal_checkpoint(PASSIVE)')
}
