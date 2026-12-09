/**
 * The plugin beside the site's own code, pixel for pixel. Built by
 * `npm run compare` (node build.mjs --compare [lotl-web checkout]) into
 * dist/compare.js for dev/compare.html (npm run dev serves it). The site's
 * modules (`@lotl-web/...`) come straight from the checkout, three.js and
 * all, so this checks the plugin's copies in src/site/ against the site as it
 * is now. Nothing here ships in the plugin.
 *
 *  1. Letters: the plugin's signWord and cutNameAt (on its copies of the
 *     site's code) against the site's own signWords and cutName: they should
 *     be identical, byte for byte.
 *  2. The rainbow sign: the site's RainbowSign (three.js, its own shader and
 *     meshes, laid out by its own layoutSign for a 1440 x 900 desktop), and
 *     the plugin's WebGL port given the same letters and strips.
 *  3. A brand name: the site's BrandWords (its atlas, its shader) and the
 *     plugin's cloud piece at the same size and tilt.
 *
 * Both are drawn square on, with the site's reduced-motion stills (no
 * roaming light, the tube's frame 0), on white, at the same pixel ratio.
 */

import * as THREE from 'three'
import { RainbowSign } from '@lotl-web/three/RainbowSign'
import { BAND_PX, layoutSign, signWords, tvFraming, WORDS } from '@lotl-web/three/signLayout'
import { cutName, scratchFor } from '@lotl-web/three/nameCloud'
import { BrandWords } from '@lotl-web/three/brandWords'
import { BRANDS } from '@lotl-web/data/brands'
import { cloudPieces, cutNameAt, renderPieces, signWord, stripPieces, TUBE_SITE, type Piece, type TubeOutput } from '../src/render/tube'
import { StretchSplat } from '../src/site/StretchSplat'
import { SIGN_COLOR } from '../src/render/schemes'
import { render } from '../src/render'
import { renderPixel, PIXEL_LAB } from '../src/render/pixel'
import { PRESETS, type Settings } from '../src/settings'
import { shade } from '../src/render/color'

/** TvStage.ts's framing constants, as it passes them to tvFraming */
const TV_LOOK = {
  fov: 20,
  set: { width: 0.66, height: 0.65, centerY: 0.325 },
  frame: { height: 0.42, width: 0.7 },
  lift: -0.06,
  liftNarrow: 0,
  signZ: 0.1,
  setFront: 0.3,
  orbit: { elevation: 0.085, tilt: 0.06, driftTilt: 0.012 },
}

const out = document.getElementById('out')!
const say = (line: string) => {
  out.textContent += line + '\n'
  console.log(line)
}
const results: Record<string, unknown> = {}
;(window as unknown as { __compare: typeof results }).__compare = results

function copy(source: CanvasImageSource & { width: number; height: number }) {
  const c = document.createElement('canvas')
  c.width = source.width
  c.height = source.height
  c.getContext('2d')!.drawImage(source, 0, 0)
  return c
}

function sameBytes(a: HTMLCanvasElement, b: HTMLCanvasElement) {
  if (a.width !== b.width || a.height !== b.height) return { same: false, why: `size ${a.width}x${a.height} vs ${b.width}x${b.height}` }
  const da = a.getContext('2d')!.getImageData(0, 0, a.width, a.height).data
  const db = b.getContext('2d')!.getImageData(0, 0, b.width, b.height).data
  let differ = 0
  for (let i = 0; i < da.length; i++) if (da[i] !== db[i]) differ++
  return { same: differ === 0, differ }
}

/** How far apart two renders on white are: over every pixel, and over the
 *  "ink" (where either isn't white), in 0..255 steps. */
function diff(a: HTMLCanvasElement, b: HTMLCanvasElement) {
  const da = a.getContext('2d')!.getImageData(0, 0, a.width, a.height).data
  const db = b.getContext('2d')!.getImageData(0, 0, b.width, b.height).data
  let sum = 0
  let inkSum = 0
  let ink = 0
  let max = 0
  let over2 = 0
  let over8 = 0
  let over16 = 0
  const n = da.length / 4
  const errs: number[] = []
  for (let i = 0; i < da.length; i += 4) {
    const e = Math.max(Math.abs(da[i] - db[i]), Math.abs(da[i + 1] - db[i + 1]), Math.abs(da[i + 2] - db[i + 2]))
    sum += e
    if (e > max) max = e
    const isInk = Math.min(da[i], da[i + 1], da[i + 2], db[i], db[i + 1], db[i + 2]) < 251
    if (isInk) {
      ink++
      inkSum += e
      errs.push(e)
      if (e > 2) over2++
      if (e > 8) over8++
      if (e > 16) over16++
    }
  }
  errs.sort((x, y) => x - y)
  const pc = (q: number) => errs[Math.min(errs.length - 1, Math.floor(q * errs.length))] ?? 0
  return {
    meanAll: +(sum / n).toFixed(3),
    meanInk: +(inkSum / Math.max(ink, 1)).toFixed(3),
    p95Ink: pc(0.95),
    p99Ink: pc(0.99),
    max,
    inkPixels: ink,
    inkOver2: +((over2 / Math.max(ink, 1)) * 100).toFixed(2) + '%',
    inkOver8: +((over8 / Math.max(ink, 1)) * 100).toFixed(2) + '%',
    inkOver16: +((over16 / Math.max(ink, 1)) * 100).toFixed(2) + '%',
  }
}

/** An amplified difference picture (x4), for looking at where they part. */
function diffImage(a: HTMLCanvasElement, b: HTMLCanvasElement) {
  const c = document.createElement('canvas')
  c.width = a.width
  c.height = a.height
  const ctx = c.getContext('2d')!
  const da = a.getContext('2d')!.getImageData(0, 0, a.width, a.height).data
  const db = b.getContext('2d')!.getImageData(0, 0, b.width, b.height).data
  const img = ctx.createImageData(c.width, c.height)
  for (let i = 0; i < da.length; i += 4) {
    for (let k = 0; k < 3; k++) img.data[i + k] = 255 - Math.min(255, Math.abs(da[i + k] - db[i + k]) * 4)
    img.data[i + 3] = 255
  }
  ctx.putImageData(img, 0, 0)
  return c
}

async function save(name: string, canvas: HTMLCanvasElement) {
  const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, 'image/png'))
  const res = await fetch(`/__save?name=${encodeURIComponent(name)}`, { method: 'POST', headers: { 'content-type': 'image/png' }, body: blob })
  const { path } = await res.json()
  ;(results.files as Record<string, string>)[name] = path
}

function show(title: string, ...canvases: HTMLCanvasElement[]) {
  const fig = document.createElement('figure')
  const cap = document.createElement('figcaption')
  cap.textContent = title
  fig.append(cap)
  for (const c of canvases) {
    c.style.width = `${c.width / devicePixelRatio}px`
    fig.append(c)
  }
  document.getElementById('figs')!.append(fig)
}

function siteRenderer(width: number, height: number, ratio: number) {
  const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true, alpha: true })
  renderer.setPixelRatio(ratio)
  renderer.setSize(width, height, false)
  // as TvStage and BrandStage set theirs
  renderer.toneMapping = THREE.NeutralToneMapping
  renderer.toneMappingExposure = 1
  return renderer
}

const plain = (ratio: number, background: TubeOutput['background']): TubeOutput => ({
  look: { ...TUBE_SITE },
  tick: 0,
  light: { on: false, at: 0.5, rise: 0, color: '#ffb200' },
  scale: ratio,
  background,
})

async function run() {
  results.files = {}
  const colors = [SIGN_COLOR, shade(SIGN_COLOR)]

  // 1. the letters
  const site = signWords(colors)
  WORDS.forEach((w, i) => {
    const mine = signWord(w, colors, i)
    const r = sameBytes(copy(site[i].canvas), copy(mine.canvas))
    say(`letters  sign "${w}": ${r.same ? 'identical' : `DIFFER (${JSON.stringify(r)})`} (room ${site[i].room.toFixed(3)} vs ${mine.room.toFixed(3)})`)
    results[`letters:${w}`] = r.same
  })
  const cloud = BRANDS.filter((b) => b.cloud)
  for (const b of cloud) {
    const c = [b.color, shade(b.color)]
    const theirs = cutName(b, c, scratchFor())
    const mine = cutNameAt(b.splat, c)
    const r = sameBytes(theirs.cut, mine.cut)
    const boxes = JSON.stringify(theirs.ink) === JSON.stringify(mine.ink) && JSON.stringify(theirs.pad) === JSON.stringify(mine.pad)
    say(`letters  name "${b.splat.join(' / ')}": ${r.same && boxes ? 'identical' : `DIFFER (${JSON.stringify(r)}, boxes ${boxes})`}`)
    results[`letters:${b.id}`] = r.same && boxes
  }

  // 2. the rainbow sign, the site's RainbowSign against the plugin's port
  for (const ratio of [2, 1.25]) {
    const W = 1440
    const H = 900
    const framed = tvFraming(W, H, TV_LOOK)
    const frame = framed.sign
    const renderer = siteRenderer(W, H, ratio)
    const scene = new THREE.Scene()
    scene.background = new THREE.Color('#ffffff')
    const sign = new RainbowSign({ reducedMotion: true, z: TV_LOOK.signZ })
    scene.add(sign.group)
    sign.layout(frame)
    const hw = frame.halfWidth
    const hh = frame.halfHeight
    const camera = new THREE.OrthographicCamera(-hw, hw, frame.centerY + hh, frame.centerY - hh, 0.01, 50)
    camera.position.set(0, 0, 5)
    renderer.render(scene, camera)
    const theirs = copy(renderer.domElement)

    const words = signWords(colors)
    const bent = layoutSign(words, frame)
    const ppw = frame.pxPerWorld
    const pieces = stripPieces(words, bent, ppw)
    const view = { x0: -hw * ppw, x1: hw * ppw, y0: (frame.centerY - hh) * ppw, y1: (frame.centerY + hh) * ppw }
    const mine = renderPieces(pieces, bent[0].band * ppw * 1.1, plain(ratio, 'white'), view)
    const d = diff(theirs, mine)
    say(`sign @${ratio}x  ${theirs.width}x${theirs.height} vs ${mine.width}x${mine.height}: ${JSON.stringify(d)}  (band ${(bent[0].band * ppw).toFixed(1)} css px, BAND_PX ${BAND_PX})`)
    results[`sign@${ratio}`] = d
    await save(`sign-site@${ratio}`, theirs)
    await save(`sign-plugin@${ratio}`, mine)
    await save(`sign-diff@${ratio}`, diffImage(theirs, mine))
    if (ratio === 2) show(`Rainbow sign @${ratio}x: the site's RainbowSign / the plugin / difference x4`, theirs, mine, diffImage(theirs, mine))
    renderer.dispose()
  }

  // 3. brand names, the site's BrandWords against the plugin's cloud piece
  for (const id of ['bestfriends', 'yikyak', 'lilminersruin']) {
    const brand = cloud.find((b) => b.id === id)!
    const ratio = 2
    const W = 900
    const H = 540
    const box = { x0: -1, x1: 1, y0: -0.6, y1: 0.6 }
    const ppw = W / (box.x1 - box.x0)
    const words = new BrandWords([brand], true)
    words.arrange(box, [], 0, 0)
    const camera = new THREE.OrthographicCamera(box.x0, box.x1, box.y1, box.y0, 0.01, 50)
    camera.position.set(0, 0, 5)
    camera.updateMatrixWorld()
    words.update(0, [1], camera, W, H)
    const renderer = siteRenderer(W, H, ratio)
    renderer.setClearColor(0xffffff, 1)
    const scene = new THREE.Scene()
    scene.background = new THREE.Color('#ffffff')
    scene.add(words.mesh)
    renderer.render(scene, camera)
    const theirs = copy(renderer.domElement)

    const c = words.centers[0]
    const pieces = cloudPieces({ lines: brand.splat, colors: [brand.color, shade(brand.color)], height: words.sizes[0].h * ppw, tilt: (words.tilts[0] * 180) / Math.PI, frame: 5, hold: 3600 })
    const view = { x0: (box.x0 - c.x) * ppw, x1: (box.x1 - c.x) * ppw, y0: (box.y0 - c.y) * ppw, y1: (box.y1 - c.y) * ppw }
    const mine = renderPieces(pieces, (words.sizes[0].h * ppw * 1.1) / brand.splat.length, plain(ratio, 'white'), view)
    const d = diff(theirs, mine)
    say(`name "${brand.splat.join(' / ')}" @${ratio}x, ${(words.sizes[0].h * ppw).toFixed(1)} css px tall, tilt ${((words.tilts[0] * 180) / Math.PI).toFixed(2)} deg: ${JSON.stringify(d)}`)
    results[`name:${id}`] = d
    await save(`name-site-${id}`, theirs)
    await save(`name-plugin-${id}`, mine)
    await save(`name-diff-${id}`, diffImage(theirs, mine))
    show(`"${brand.name}": the site's BrandWords / the plugin / difference x4`, theirs, mine, diffImage(theirs, mine))
    renderer.dispose()
  }
  results.done = true
  say('done')
}

/** ?render=[{"name":..,"look":..,"patch":{..}}]&scale=1.25: the plugin's own
 *  render() for each (a preset's settings, patched), saved; no comparison. */
async function renders(spec: { name: string; look: 'sign' | 'cloud'; patch: Partial<Settings> }[], scale: number) {
  results.files = {}
  for (const r of spec) {
    const settings = { ...PRESETS[r.look].make(), ...r.patch } as Settings
    const out = render(settings, scale)
    say(`render ${r.name}: ${out.canvas.width}x${out.canvas.height} @${out.scale}x in ${Math.round(out.ms)} ms`)
    results[r.name] = [out.canvas.width, out.canvas.height]
    await save(r.name, out.canvas)
  }
  results.done = true
}

/** ?fixtures: what cookbook/reference/check.py checks the Python reference
 *  against: the splat's letters, and words through the tube, as the plugin
 *  draws them, with the settings that made each (fixtures.json). */
async function fixtures() {
  results.files = {}
  const spec: Record<string, unknown> = {}
  const letters = (name: string, lines: { word: string; center: [number, number]; room: [number, number] }[], width: number, height: number, colors: string[], frame: number, hold: number) => {
    const splat = new StretchSplat(lines.map((l) => ({ word: l.word, center: { x: l.center[0], y: l.center[1] }, room: { width: l.room[0], height: l.room[1] } })), width, height, { colors, hold, scale: 1 })
    spec[name] = { kind: 'letters', lines, width, height, colors, frame, hold, scale: 1 }
    return copy(splat.letters(frame / 24))
  }
  const brown = [SIGN_COLOR, shade(SIGN_COLOR)]
  const teal = ['#0DD5B2', shade('#0DD5B2')]
  // a sign word as signWords splats it: ANDREW, room = 900 weight width x 1.25
  const sign = signWord('ANDREW', brown, 3)
  const W = sign.canvas.width
  const H = sign.canvas.height
  const andrew = letters('letters-andrew', [{ word: 'ANDREW', center: [W / 2, H / 2], room: [sign.room, 320 * 1.4] }], W, H, brown, 5, 3600)
  // two lines locked on their seam, as nameCloud splats a name (before its cut)
  const yik = letters('letters-yikyak', [
    { word: 'YIK', center: [376, 56 + 360 * 0.31], room: [640 * 0.78, 360 * 0.4] },
    { word: 'YAK', center: [376, 56 + 360 * 0.69], room: [640 * 0.78, 360 * 0.4] },
  ], 752, 472, teal, 5, 3600)
  // and its rumble and pop, for the motion
  const rumble = letters('letters-yikyak-rumble', [
    { word: 'YIK', center: [376, 56 + 360 * 0.31], room: [640 * 0.78, 360 * 0.4] },
    { word: 'YAK', center: [376, 56 + 360 * 0.69], room: [640 * 0.78, 360 * 0.4] },
  ], 752, 472, teal, 30, 1.3)
  const pop = letters('letters-yikyak-pop', [
    { word: 'YIK', center: [376, 56 + 360 * 0.31], room: [640 * 0.78, 360 * 0.4] },
    { word: 'YAK', center: [376, 56 + 360 * 0.69], room: [640 * 0.78, 360 * 0.4] },
  ], 752, 472, teal, 33, 1.3)
  for (const [name, c] of [['letters-andrew', andrew], ['letters-yikyak', yik], ['letters-yikyak-rumble', rumble], ['letters-yikyak-pop', pop]] as const) await save(name, c)

  // the tube on ANDREW's letters, square on, as the sign draws a word 135 px
  // tall (320 texels of band over 135 CSS px), at 2 device px a CSS px
  const tpf = 320 / 135
  const quad = (canvas: HTMLCanvasElement, edge: boolean): Piece[] => {
    const w = canvas.width / tpf
    const h = canvas.height / tpf
    return [{ canvas, positions: [-w / 2, -h / 2, w / 2, -h / 2, w / 2, h / 2, -w / 2, h / 2], uvs: [0, 0, 1, 0, 1, 1, 0, 1], index: [0, 1, 2, 0, 2, 3], anchor: { x: 0, y: 0 }, turn: 0, film: [tpf, tpf], edge, pad: 56 }]
  }
  const tubes: [string, HTMLCanvasElement, boolean, Partial<TubeOutput['look']>, Partial<TubeOutput['light']>, number][] = [
    ['tube-andrew-steady', andrew, false, { jitter: 0, grain: 0 }, {}, 0],
    ['tube-andrew-site', andrew, false, {}, {}, 0],
    ['tube-andrew-lit', andrew, false, { jitter: 0, grain: 0 }, { on: true, at: 0.4, rise: 0, color: '#ffb200' }, 0],
    ['tube-yikyak-steady', yik, true, { jitter: 0, grain: 0 }, {}, 0],
    ['tube-andrew-loud', andrew, false, { jitter: 0, grain: 0, fringe: 3, glow: 2.5, scan: 2 }, {}, 0],
  ]
  for (const [name, canvas, edge, look, light, tick] of tubes) {
    const out: TubeOutput = { look: { ...TUBE_SITE, ...look }, tick, light: { on: false, at: 0.5, rise: 0, color: '#ffb200', ...light }, scale: 2, background: 'transparent' }
    const reach = 135 * 1.1
    const r = renderPieces(quad(canvas, edge), reach, out)
    spec[name] = { kind: 'tube', input: name.includes('yikyak') ? 'letters-yikyak' : 'letters-andrew', texelsPerFilm: tpf, scale: 2, edge, pad: 56, look: out.look, tick, light: out.light, reach, size: [r.width, r.height] }
    await save(name, r)
    say(`fixture ${name}: ${r.width}x${r.height}`)
  }
  // the lab's pixel pass on the steady tube, on white (it darkens the page too)
  {
    const steady = renderPieces(quad(andrew, false), 135 * 1.1, { look: { ...TUBE_SITE, jitter: 0, grain: 0 }, tick: 0, light: { on: false, at: 0.5, rise: 0, color: '#ffb200' }, scale: 2, background: 'white' })
    const look = { ...PIXEL_LAB, on: true, size: 2.5 }
    const px = renderPixel(steady, look, 2)
    await save('pixel-andrew-input', steady)
    await save('pixel-andrew', px)
    spec['pixel-andrew'] = { kind: 'pixel', input: 'pixel-andrew-input', scale: 2, pixel: look }
    say(`fixture pixel-andrew: ${px.width}x${px.height}`)
  }
  ;(results as Record<string, unknown>).spec = spec
  await fetch('/__save?name=fixtures.json', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(spec, null, 2) + '\n' })
  results.done = true
  say('fixtures done')
}

const params = new URLSearchParams(location.search)
const job = params.has('fixtures') ? fixtures() : params.get('render') ? renders(JSON.parse(params.get('render')!), Number(params.get('scale') ?? 2)) : run()
job.catch((error) => {
  say(`FAILED: ${error instanceof Error ? error.stack : error}`)
  results.error = String(error)
})
