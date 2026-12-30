// Creates a local SteamPipe preview descriptor and a list of files. No credentials or network access.
import { existsSync, readFileSync, writeFileSync, readdirSync, mkdirSync } from 'node:fs'
import { join, relative } from 'node:path'
const base = 'release/windows',
  out = 'release/steam'
const app = process.env.STEAM_APP_ID,
  depot = process.env.STEAM_DEPOT_ID
if (!existsSync(base + '/Wildbound.exe')) throw Error('Build Windows first')
if (Boolean(app) !== Boolean(depot) || [app, depot].some((v) => v && !/^[1-9][0-9]*$/.test(v)))
  throw Error('Provide both numeric IDs or leave both unset')
mkdirSync(out, { recursive: true })
const entries = readdirSync(base, { recursive: true, withFileTypes: true })
if (entries.some((e) => e.isSymbolicLink())) throw Error('No linked paths in the depot')
const listing = entries
  .filter((e) => e.isFile())
  .map((e) => relative(base, join(e.parentPath, e.name)).replaceAll('\\', '/'))
  .sort()
if (
  !listing.includes('content/index.html') ||
  listing.some((k) => /\.(?:pdb|dat|log|map|wav|json|ts)$/i.test(k))
)
  throw Error('Review the Windows build list')
const html = readFileSync(base + '/content/index.html', 'utf8')
for (const match of html.matchAll(/(?:href|src)="\.\/([^"]+)"/g))
  if (!listing.includes('content/' + match[1])) throw Error('Missing web asset ' + match[1])
const script = String.raw`"AppBuild"
{
  "AppID" "${app || 'REPLACE_APP_ID'}"
  "Desc" "Wildbound Windows x64 local verification"
  "Preview" "1"
  "ContentRoot" "..\windows"
  "BuildOutput" "..\..\checks\steampipe"
  "Depots"
  {
    "${depot || 'REPLACE_DEPOT_ID'}"
    {
      "FileMapping"
      {
        "LocalPath" "*"
        "DepotPath" "."
        "Recursive" "1"
      }
    }
  }
}
`
writeFileSync(out + '/app_build_preview.vdf', script)
writeFileSync(out + '/depot-files.txt', listing.join('\n') + '\n')
console.log(
  'Prepared offline preview only, depot files',
  listing.length,
  app ? 'with configured IDs' : 'with ID placeholders'
)
