/**
 * Copies the splat's own code in from a labofthelost.com (lotl-web) checkout,
 * so the plugin draws the letters with exactly the site's code:
 *
 *   src/three/StretchSplat.ts, brandSchemes.ts, signLayout.ts, nameCloud.ts
 *     -> src/site/ (unchanged but for a header, and nameCloud's one type import)
 *   src/data/brands.json
 *     -> src/site/brands.json (only the brands in the site's name cloud, and
 *        only what a splat needs: id, name, colour, second colour, its lines)
 *
 *   node scripts/sync-site.mjs [path to lotl-web]   (default ../lotl-web/lotl-web)
 *
 * Run it after the site's splat changes, then `npm run build`, and
 * `npm run compare` to check the plugin still matches.
 */
import { execFileSync } from 'node:child_process'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const here = path.dirname(fileURLToPath(import.meta.url))
const root = path.resolve(here, '..')
const site = path.resolve(process.argv[2] ?? path.join(root, '../lotl-web/lotl-web'))
const out = path.join(root, 'src/site')

let commit = 'unknown'
try {
  commit = execFileSync('git', ['-C', site, 'rev-parse', '--short', 'HEAD'], { encoding: 'utf8' }).trim()
} catch {
  // not a git checkout: say so in the headers
}

const FILES = ['StretchSplat.ts', 'brandSchemes.ts', 'signLayout.ts', 'nameCloud.ts']

/** nameCloud.ts takes its Brand type from the site's brand data; the splat
 *  only reads a brand's lines */
const BRAND_TYPE = "import type { Brand } from '../data/brands'"
const BRAND_LOCAL = "/** the site's Brand, as much of it as cutName reads (src/data/brands.ts) */\ntype Brand = { splat: string[] }"

await mkdir(out, { recursive: true })
for (const file of FILES) {
  let text = await readFile(path.join(site, 'src/three', file), 'utf8')
  if (file === 'nameCloud.ts') {
    if (!text.includes(BRAND_TYPE)) throw new Error(`nameCloud.ts no longer imports its Brand type as expected; update ${path.relative(root, here)}/sync-site.mjs`)
    text = text.replace(BRAND_TYPE, BRAND_LOCAL)
  }
  const header = `// Copied from labofthelost.com's source (lotl-web ${commit}, src/three/${file})\n// by scripts/sync-site.mjs. Don't edit it here: change the site's, then sync.\n${file === 'nameCloud.ts' ? '// One change: its Brand type is declared here, not imported.\n' : ''}\n`
  const target = path.join(out, file)
  const before = await readFile(target, 'utf8').catch(() => null)
  await writeFile(target, header + text)
  console.log(`${before === null ? 'added  ' : before === header + text ? 'same   ' : 'changed'} src/site/${file}`)
}

const { brands } = JSON.parse(await readFile(path.join(site, 'src/data/brands.json'), 'utf8'))
// as src/data/brands.ts fills them in (cloud: true, color2: '#ffb200', the name in capitals)
const lean = brands
  .filter((b) => b.cloud !== false)
  .map((b) => ({ id: b.id, name: b.name, color: b.color, color2: b.color2 ?? '#ffb200', splat: b.splat ?? [b.name.toUpperCase()] }))
const json = JSON.stringify(lean, null, 2) + '\n'
const before = await readFile(path.join(out, 'brands.json'), 'utf8').catch(() => null)
await writeFile(path.join(out, 'brands.json'), json)
console.log(`${before === null ? 'added  ' : before === json ? 'same   ' : 'changed'} src/site/brands.json (${lean.length} brands)`)
await writeFile(path.join(out, 'SOURCE'), `lotl-web ${commit}\n`)
