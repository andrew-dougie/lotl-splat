/**
 * Builds the plugin into dist/: code.js (Figma's side) and ui.html (the
 * panel, its script inlined, as Figma wants one file).
 *
 *   node build.mjs                      once
 *   node build.mjs --watch              on every change
 *   node build.mjs --compare [site]     dev/compare.ts, the plugin beside the
 *                                       site's own renderers, from a lotl-web
 *                                       checkout (default ../lotl-web/lotl-web)
 */
import * as esbuild from 'esbuild'
import { access, mkdir, readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const here = path.dirname(fileURLToPath(import.meta.url))
const dist = path.join(here, 'dist')
const args = process.argv.slice(2)
const watch = args.includes('--watch')

/** Inlines the panel's script into its page, on every build. */
const inlineUi = {
  name: 'inline-ui',
  setup(build) {
    build.onEnd(async (result) => {
      if (result.errors.length) return
      const js = result.outputFiles.find((f) => f.path.endsWith('.js'))
      const template = await readFile(path.join(here, 'src/ui.html'), 'utf8')
      // a </script> inside the bundle would end the tag early
      const script = js.text.replace(/<\/script/gi, '<\\/script')
      const html = template.replace('<!-- UI_SCRIPT -->', () => `<script>${script}</script>`)
      await mkdir(dist, { recursive: true })
      await writeFile(path.join(dist, 'ui.html'), html)
      console.log(`dist/ui.html  ${(html.length / 1024).toFixed(0)} KB`)
    })
  },
}

// the shaders live in cookbook/shaders/ and come in as text
const common = { bundle: true, logLevel: 'warning', tsconfig: path.join(here, 'tsconfig.json'), legalComments: 'none', loader: { '.vert': 'text', '.frag': 'text' } }

const code = {
  ...common,
  entryPoints: [path.join(here, 'src/code.ts')],
  outfile: path.join(dist, 'code.js'),
  // Figma's plugin sandbox
  target: 'es2017',
  format: 'iife',
}

const ui = {
  ...common,
  entryPoints: [path.join(here, 'src/ui.ts')],
  outfile: path.join(dist, 'ui.js'),
  write: false,
  target: 'es2020',
  format: 'iife',
  plugins: [inlineUi],
}

/** `@lotl-web/...` from the site's own checkout (its three.js comes from there too) */
function siteModules(site) {
  return {
    name: 'lotl-web',
    setup(build) {
      build.onResolve({ filter: /^@lotl-web\// }, (a) => build.resolve(`./${a.path.slice('@lotl-web/'.length)}`, { resolveDir: path.join(site, 'src'), kind: a.kind }))
    },
  }
}

if (args.includes('--compare')) {
  const given = args[args.indexOf('--compare') + 1]
  const site = path.resolve(given && !given.startsWith('--') ? given : path.join(here, '../lotl-web/lotl-web'))
  try {
    await access(path.join(site, 'src/three/RainbowSign.ts'))
  } catch {
    console.error(`No lotl-web checkout at ${site}: pass its path, e.g. node build.mjs --compare ~/code/lotl-web`)
    process.exit(1)
  }
  await esbuild.build({
    ...common,
    entryPoints: [path.join(here, 'dev/compare.ts')],
    outfile: path.join(dist, 'compare.js'),
    target: 'es2020',
    format: 'esm',
    // three.js, as the site has it
    nodePaths: [path.join(site, 'node_modules')],
    plugins: [siteModules(site)],
  })
  console.log(`dist/compare.js (against ${site})`)
} else if (watch) {
  const contexts = await Promise.all([esbuild.context(code), esbuild.context(ui)])
  await Promise.all(contexts.map((c) => c.watch()))
  console.log('watching…')
} else {
  await esbuild.build(code)
  await esbuild.build(ui)
  console.log('dist/code.js')
}
