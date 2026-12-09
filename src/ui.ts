/**
 * The plugin's panel: the words, where on the site the look comes from,
 * its colours and moment, every part of the look with the site's value as
 * the default, and a live preview of exactly what goes into Figma.
 */

import type { ToMain, ToUi } from './messages'
import { colorsOf, nameOf, PRESETS, revive, SITE_SIZES, type Look, type Settings } from './settings'
import { art, artHeight, pngOf, render, tiltOf, type Rendered } from './render'
import { ART_TEXELS } from './render/tube'
import { SCHEMES, schemeById } from './render/schemes'
import { detectFont } from './render/font'
import { shade } from './render/color'

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T
const post = (msg: ToMain) => parent.postMessage({ pluginMessage: msg }, '*')

let s: Settings = PRESETS.sign.make()
let last: { key: string; result: Rendered } | null = null
let selection: Extract<ToUi, { type: 'selection' }> | null = null
/** the selected text layer's words last taken, so the same selection isn't taken twice */
let takenText: string | null = null
/** the art look: a count of the layers Figma has drawn for it, the last
 *  drawing asked for, and why there's none, if there isn't */
let artVersion = 0
let lastExport: { id: string; texels: number; height: number | null } | null = null
let artMessage: string | null = null

/* ------------------------------ the controls ------------------------------ */

type Get = () => number
type Set = (v: number) => void

/** An effect: a switch, and its strength against the site's (1). */
function effect(parent: HTMLElement, id: string, label: string, get: Get, set: Set, max: number, title = '') {
  const row = document.createElement('div')
  row.className = 'row'
  row.title = title
  const name = document.createElement('label')
  const check = document.createElement('input')
  check.type = 'checkbox'
  check.checked = !s.off[id]
  name.append(check, label)
  const range = document.createElement('input')
  range.type = 'range'
  range.min = '0'
  range.max = String(max)
  range.step = '0.01'
  range.value = String(get())
  range.setAttribute('aria-label', `${label} strength`)
  const out = document.createElement('output')
  const show = () => {
    const v = get()
    out.textContent = s.off[id] ? 'off' : Math.abs(v - 1) < 0.005 ? 'site' : `${v.toFixed(2)}×`
    out.classList.toggle('site', !s.off[id] && Math.abs(v - 1) < 0.005)
    row.classList.toggle('off', !!s.off[id])
  }
  check.addEventListener('change', () => {
    s.off[id] = !check.checked
    show()
    changed()
  })
  range.addEventListener('input', () => {
    set(Number(range.value))
    if (s.off[id]) {
      s.off[id] = false
      check.checked = true
    }
    show()
    changed()
  })
  range.addEventListener('dblclick', () => {
    set(1)
    range.value = '1'
    show()
    changed()
  })
  show()
  row.append(name, range, out)
  parent.append(row)
}

/** A plain slider. */
function slider(parent: HTMLElement, label: string, get: Get, set: Set, min: number, max: number, step: number, fmt: (v: number) => string, title = '') {
  const row = document.createElement('div')
  row.className = 'row'
  row.title = title
  const name = document.createElement('label')
  name.textContent = label
  const range = document.createElement('input')
  range.type = 'range'
  range.min = String(min)
  range.max = String(max)
  range.step = String(step)
  range.value = String(get())
  range.setAttribute('aria-label', label)
  const out = document.createElement('output')
  out.textContent = fmt(get())
  range.addEventListener('input', () => {
    set(Number(range.value))
    out.textContent = fmt(get())
    changed()
  })
  row.append(name, range, out)
  parent.append(row)
  return { row, out }
}

/** A switch on its own. */
function toggle(parent: HTMLElement, label: string, get: () => boolean, set: (v: boolean) => void, title = '') {
  const row = document.createElement('div')
  row.className = 'row wide'
  row.title = title
  const name = document.createElement('label')
  const check = document.createElement('input')
  check.type = 'checkbox'
  check.checked = get()
  check.addEventListener('change', () => {
    set(check.checked)
    changed(true)
  })
  name.append(check, label)
  row.append(name)
  parent.append(row)
}

/** A choice of a few. */
function segment<T extends string | number>(parent: HTMLElement, label: string, options: [T, string][], get: () => T, set: (v: T) => void) {
  const row = document.createElement('div')
  row.className = 'row'
  const name = document.createElement('label')
  name.textContent = label
  const seg = document.createElement('div')
  seg.className = 'seg'
  seg.setAttribute('role', 'group')
  seg.setAttribute('aria-label', label)
  for (const [value, text] of options) {
    const b = document.createElement('button')
    b.textContent = text
    b.setAttribute('aria-pressed', String(get() === value))
    b.addEventListener('click', () => {
      set(value)
      for (const other of seg.children) other.setAttribute('aria-pressed', String(other === b))
      changed(true)
    })
    seg.append(b)
  }
  row.append(name, seg)
  parent.append(row)
}

function note(parent: HTMLElement, text: string) {
  const p = document.createElement('p')
  p.className = 'note'
  p.textContent = text
  parent.append(p)
}

const pct = (v: number) => `${Math.round(v * 100)}%`
const px = (v: number) => `${Math.round(v)}`
const times = (v: number) => `${v.toFixed(2)}×`

/* ------------------------------ the sections ------------------------------ */

function buildEffects() {
  const body = $('effectsBody')
  body.replaceChildren()
  const t = s.tube
  effect(body, 'scan', 'Scan lines', () => t.scan, (v) => (t.scan = v), 3.1, 'A band cut into the letters every 6 film px, the page showing through (68% left on the site)')
  effect(body, 'fringe', 'Red/cyan fringe', () => t.fringe, (v) => (t.fringe = v), 4, 'Red 2.5 film px one way at 20%, cyan the other at 22%')
  effect(body, 'glow', 'Glow', () => t.glow, (v) => (t.glow = v), 4, 'Their light round them, close in and further out')
  effect(body, 'jitter', 'Row jitter (fuzz)', () => t.jitter, (v) => (t.jitter = v), 4, 'Each row pushed sideways a film px, new every frame')
  effect(body, 'grain', 'Grain', () => t.grain, (v) => (t.grain = v), 5, 'The film\u2019s grain')
  effect(body, 'see', 'See-through', () => t.see, (v) => (t.see = v), 7, 'The page through the letters (86% opaque on the site)')
  slider(body, 'Neon', () => t.neon, (v) => (t.neon = v), 0.3, 1, 0.01, (v) => (v >= 0.995 ? 'full' : pct(v)), 'The tube\u2019s light; the site shimmers it between 86% and full, and now and then stutters')
  slider(body, 'Fuzz frame', () => s.tick, (v) => (s.tick = v), 0, 23, 1, px, 'The tube\u2019s own frame (its fuzz and grain), new every 1/24 s on the site; 0 is where it holds still')
  const light = s.light
  toggle(body, 'The roaming light', () => light.on, (v) => (light.on = v), 'On the site a round of light roams the words all the time; here, put it where you like')
  if (light.on) {
    slider(body, 'Light along', () => light.at, (v) => (light.at = v), 0, 1, 0.01, pct)
    slider(body, 'Light up/down', () => light.rise, (v) => (light.rise = v), -1, 1, 0.01, (v) => v.toFixed(2))
  }
}

function buildLayout() {
  const body = $('layoutBody')
  body.replaceChildren()
  if (s.look === 'sign') {
    slider(body, 'Letter height', () => s.band, (v) => (s.band = v), 24, 600, 1, (v) => `${px(v)}pt`, `The site\u2019s are ${SITE_SIZES.signBand} CSS px on a 1440 \u00d7 900 desktop`)
    slider(body, 'Arch', () => s.arch, (v) => (s.arch = v), 0, 1, 0.01, pct, `0 is a straight line; the site\u2019s is about ${pct(SITE_SIZES.signArch)} on a desktop`)
    toggle(body, 'Each word hung loose (tilted, sized and off the curve its own way)', () => s.loose, (v) => (s.loose = v))
  } else if (s.look === 'art') {
    const own = s.art.height === null
    toggle(body, 'Its own size', () => own, (v) => {
      s.art.height = v ? null : Math.round(artHeight(s))
      wantArt()
    })
    if (!own) slider(body, 'Height', () => s.art.height ?? art.height, (v) => { s.art.height = v; wantArt() }, 8, 1200, 1, (v) => `${px(v)}pt`)
    slider(body, 'Tilt', () => s.art.tilt, (v) => (s.art.tilt = v), -15, 15, 0.1, (v) => `${v.toFixed(1)}\u00b0`)
  } else {
    slider(body, 'Letter height', () => s.height, (v) => (s.height = v), 24, 800, 1, (v) => `${px(v)}pt`, 'Both lines together')
    const own = s.tilt === null
    toggle(body, 'The brand\u2019s own tilt in the cloud', () => own, (v) => (s.tilt = v ? null : tiltOf(s)))
    if (!own) slider(body, 'Tilt', () => s.tilt ?? 0, (v) => (s.tilt = v), -15, 15, 0.1, (v) => `${v.toFixed(1)}\u00b0`)
  }
}

function buildPixel() {
  const body = $('pixelBody')
  body.replaceChildren()
  note(body, 'The standalone lab’s look (Lil Miner’s Ruin). The site never puts it on these words, so it’s off by default.')
  const p = s.pixel
  toggle(body, 'Pixelate', () => p.on, (v) => (p.on = v))
  if (!p.on) return
  slider(body, 'Pixel size', () => p.size, (v) => (p.size = v), 0.5, 8, 0.05, (v) => `${v.toFixed(2)}pt`, 'The lab’s are 1.4 to 2.1 CSS px, its lettering half that')
  slider(body, 'Steps', () => p.steps, (v) => (p.steps = v), 4, 64, 1, px, 'Levels per channel (the lab’s 48)')
  slider(body, 'Dither', () => p.dither, (v) => (p.dither = v), 0, 1, 0.01, (v) => v.toFixed(2), 'The ordered pattern’s strength (the lab’s 0.22)')
  slider(body, 'Vignette', () => p.vignette, (v) => (p.vignette = v), 0, 1.5, 0.01, times)
  slider(body, 'Scan lines', () => p.scanlines, (v) => (p.scanlines = v), 0, 4, 0.01, times, 'A dark line every 3 CSS px (the lab’s 8%)')
}

function buildOutput() {
  const body = $('outputBody')
  body.replaceChildren()
  segment(body, 'Background', [['transparent', 'Clear'], ['white', 'White'], ['dark', 'Dark']], () => s.background, (v) => (s.background = v))
  note(body, 'The letters are a little see-through, as on the site: Clear, over white, is the site\u2019s page.')
  segment(body, 'Scale', [[1, '1\u00d7'], [2, '2\u00d7'], [3, '3\u00d7'], [4, '4\u00d7']], () => s.scale, (v) => {
    s.scale = v
    wantArt()
  })
  if (s.background === 'transparent') toggle(body, 'Trim to what\u2019s lit', () => s.trim, (v) => (s.trim = v))
}

function buildMoments() {
  const chips = $('moments')
  chips.replaceChildren()
  const site = 3600
  const moments: [string, number, number][] = [
    ['Punch', 0, site],
    ['Landed', 5, site],
    ['Rumble', 30, 1.3],
    ['Pop', 33, 1.3],
  ]
  for (const [label, frame, hold] of moments) {
    const b = document.createElement('button')
    b.textContent = label
    b.setAttribute('aria-pressed', String(s.frame === frame && Math.abs(s.hold - hold) < 1e-6))
    b.title = label === 'Landed' ? 'Just landed (frame 5): the site’s still' : label === 'Punch' ? 'Its first frame, punched tallest' : label === 'Rumble' ? 'Late in its hold, rumbling hardest' : 'Bursting'
    b.addEventListener('click', () => {
      s.frame = frame
      s.hold = hold
      syncFrame()
      changed(true)
    })
    chips.append(b)
  }
}

function syncFrame() {
  const range = $<HTMLInputElement>('frame')
  range.value = String(s.frame)
  $('frameOut').textContent = String(s.frame)
}

function buildSchemes() {
  const select = $<HTMLSelectElement>('scheme')
  select.replaceChildren()
  const groups = new Map<string, HTMLOptGroupElement>()
  for (const scheme of SCHEMES) {
    let group = groups.get(scheme.group)
    if (!group) {
      group = document.createElement('optgroup')
      group.label = scheme.group === 'Brands' ? 'Brands (the name cloud’s colours)' : scheme.group
      groups.set(scheme.group, group)
      select.append(group)
    }
    const o = document.createElement('option')
    o.value = scheme.id
    o.textContent = scheme.label
    group.append(o)
  }
  const custom = document.createElement('option')
  custom.value = 'custom'
  custom.textContent = 'Custom colours…'
  select.append(custom)
}

function syncColors() {
  $<HTMLSelectElement>('scheme').value = s.scheme
  $('custom').hidden = s.scheme !== 'custom'
  const { colors, lit } = colorsOf(s)
  $('swatches').replaceChildren(
    ...[...colors, lit].map((c, i) => {
      const span = document.createElement('span')
      span.style.background = c
      span.title = i === 2 ? `Light ${c}` : c
      return span
    }),
  )
  $<HTMLInputElement>('colorA').value = s.custom.a
  $<HTMLInputElement>('colorB').value = s.custom.auto ? shade(s.custom.a) : s.custom.b
  $<HTMLInputElement>('colorB').disabled = s.custom.auto
  $<HTMLInputElement>('colorLit').value = s.custom.lit
  $<HTMLInputElement>('autoShade').checked = s.custom.auto
  $('ownRow').hidden = s.look !== 'art'
  $<HTMLInputElement>('ownColors').checked = s.art.own
}

function buildPresets() {
  const box = $('presets')
  box.replaceChildren()
  for (const [id, preset] of Object.entries(PRESETS) as [Look, (typeof PRESETS)[Look]][]) {
    const b = document.createElement('button')
    b.textContent = preset.label
    b.title = preset.hint
    b.setAttribute('aria-pressed', String(s.look === id))
    b.addEventListener('click', () => {
      const words = s.text
      const keepWords = takenText !== null && words === takenText
      s = preset.make()
      // the words taken from the selection stay; the preset's own otherwise
      if (keepWords) s.text = words
      // the art look starts on the selected layer
      if (s.look === 'art' && selection?.art) s.art = { ...s.art, id: selection.art.id, name: selection.art.name }
      rebuild()
      changed(true)
      wantArt(true)
    })
    box.append(b)
  }
  $('presetHint').textContent = PRESETS[s.look].hint
}

/** Every control, from the settings. */
function rebuild() {
  buildPresets()
  $<HTMLTextAreaElement>('text').value = s.text
  $('textLabel').textContent = s.look === 'sign' ? 'Words (each its own splat)' : 'Words (one line, or two that lock together)'
  syncColors()
  syncFrame()
  buildMoments()
  buildEffects()
  buildLayout()
  buildPixel()
  buildOutput()
  showSource()
  showArt()
}

/* ------------------------------ the art look ------------------------------ */

/** Asks Figma to draw the art's layer (or the selected one) as many pixels
 *  tall as the tube wants, unless the last drawing will do. */
function wantArt(force = false) {
  if (s.look !== 'art') return
  const id = s.art.id ?? selection?.art?.id ?? null
  if (!id) {
    artMessage = 'Select a layer (an SVG, a vector, a frame, a logo, some text) to put it through the tube.'
    showArt()
    return
  }
  // as fine as the site's letters, or as the output if that's finer
  const texels = Math.max(ART_TEXELS, s.scale)
  const height = s.art.height
  const same = lastExport && lastExport.id === id && lastExport.texels === texels && (lastExport.height === height || (height !== null && lastExport.height !== null && Math.abs(lastExport.height - height) / height < 0.05))
  if (!force && same) return
  lastExport = { id, texels, height }
  post({ type: 'export', id, texels, height })
}

/** The Layer section: which layer goes through the tube, and the selected one if it's another. */
function showArt() {
  const on = s.look === 'art'
  $('wordsBox').hidden = on
  $('momentBox').hidden = on
  $('artBox').hidden = !on
  if (!on) return
  const box = $('artSource')
  box.replaceChildren()
  if (artMessage && !art.image) {
    box.append(artMessage)
    return
  }
  if (art.image && s.art.name) {
    box.append(`\u201c${s.art.name}\u201d, ${Math.round(art.width)} \u00d7 ${Math.round(art.height)} pt, through the tube.`)
  } else {
    box.append('Drawing the layer\u2026')
  }
  const other = selection?.art
  if (other && other.id !== s.art.id && !selection?.splat) {
    const use = document.createElement('button')
    use.className = 'link'
    use.textContent = `Use \u201c${other.name}\u201d`
    use.addEventListener('click', () => takeArt(true))
    box.append(' ', use)
  }
}

/** The selected layer as the art (when it changes, or when asked). */
function takeArt(force = false) {
  const sel = selection?.art
  if (s.look !== 'art' || !sel || selection?.splat || (!force && sel.id === s.art.id)) return
  s.art = { ...s.art, id: sel.id, name: sel.name, height: null }
  buildLayout()
  wantArt(true)
}

/** Figma drew the art's layer. */
async function gotArt(msg: Extract<ToUi, { type: 'art' }>) {
  const image = await createImageBitmap(new Blob([msg.png as Uint8Array<ArrayBuffer>], { type: 'image/png' }))
  art.image?.close()
  art.image = image
  art.id = msg.id
  art.width = msg.width
  art.height = msg.height
  art.texels = msg.px / msg.height
  s.art.id = msg.id
  s.art.name = msg.name
  artVersion++
  artMessage = null
  showArt()
  changed(true)
}

/* ------------------------------ the preview ------------------------------ */

let pending = 0
let saveTimer = 0

/** Something changed: draw again (soon), and remember the settings. */
function changed(structural = false) {
  if (structural) {
    buildMoments()
    buildEffects()
    buildLayout()
    buildPixel()
    buildOutput()
  }
  window.clearTimeout(pending)
  pending = window.setTimeout(draw, 30)
  window.clearTimeout(saveTimer)
  saveTimer = window.setTimeout(() => post({ type: 'save', settings: JSON.stringify(s) }), 500)
}

function current(): Rendered {
  const key = `${JSON.stringify(s)}|${s.look === 'art' ? artVersion : 0}`
  if (last && last.key === key) return last.result
  const result = render(s)
  last = { key, result }
  return result
}

function draw() {
  const stage = $('stage')
  stage.querySelector('.error')?.remove()
  try {
    const r = current()
    const canvas = $<HTMLCanvasElement>('preview')
    canvas.hidden = false
    canvas.width = r.canvas.width
    canvas.height = r.canvas.height
    const ctx = canvas.getContext('2d')!
    ctx.clearRect(0, 0, canvas.width, canvas.height)
    ctx.drawImage(r.canvas, 0, 0)
    stage.style.backgroundColor = '#ffffff'
    const pt = (n: number) => Math.round(n / r.scale)
    $('dims').textContent = `${pt(r.canvas.width)} × ${pt(r.canvas.height)} pt at ${r.scale}×` + (r.cappedFrom ? ` (Figma’s 4096 px limit; asked ${r.cappedFrom}×)` : '')
    $('busy').textContent = `${Math.round(r.ms)} ms`
    $<HTMLButtonElement>('insert').disabled = false
  } catch (error) {
    $<HTMLCanvasElement>('preview').hidden = true
    const div = document.createElement('div')
    div.className = 'error'
    div.textContent = error instanceof Error ? error.message : String(error)
    stage.append(div)
    $<HTMLButtonElement>('insert').disabled = true
    console.error(error)
  }
}

/* ------------------------------ Figma ------------------------------ */

async function send(kind: 'insert' | 'update') {
  const button = $<HTMLButtonElement>(kind)
  button.disabled = true
  try {
    const r = current()
    const png = await pngOf(r.canvas)
    const base = { png, width: r.canvas.width, height: r.canvas.height, scale: r.scale, name: nameOf(s), settings: JSON.stringify(s) }
    if (kind === 'update' && selection?.splat) post({ type: 'update', id: selection.splat.id, ...base })
    else post({ type: 'insert', ...base })
  } catch (error) {
    post({ type: 'notify', text: error instanceof Error ? error.message : String(error), error: true })
  } finally {
    button.disabled = false
  }
}

function showSource() {
  const box = $('source')
  box.replaceChildren()
  const sel = selection
  if (sel?.splat) {
    box.append(`A splat is selected (“${sel.splat.name}”).`)
    const edit = document.createElement('button')
    edit.className = 'link'
    edit.textContent = 'Edit it here'
    edit.addEventListener('click', () => {
      const back = revive(sel.splat!.settings)
      if (!back) return
      s = back
      rebuild()
      changed()
      wantArt(true)
    })
    box.append(edit)
  } else if (sel?.text != null) {
    box.append(s.text === sel.text ? `From the selected layer “${sel.textName}”.` : `Selected: “${sel.textName}”.`)
    if (s.text !== sel.text) {
      const use = document.createElement('button')
      use.className = 'link'
      use.textContent = 'Use its words'
      use.addEventListener('click', () => takeSelection(true))
      box.append(use)
    }
  } else {
    box.append('Type here, or select a text layer to use its words.')
  }
  $('update').hidden = !sel?.splat
}

/** The selected text layer's words, as the input. */
function takeSelection(force = false) {
  const text = selection?.text
  if (text == null || (!force && text === takenText)) return
  takenText = text
  s.text = text
  $<HTMLTextAreaElement>('text').value = text
  changed(true)
}

window.onmessage = (event: MessageEvent) => {
  const msg = event.data?.pluginMessage as ToUi | undefined
  if (!msg) return
  if (msg.type === 'settings') {
    const saved = revive(msg.settings)
    if (saved) s = saved
    rebuild()
    draw()
    wantArt(true)
  } else if (msg.type === 'selection') {
    selection = msg
    if (s.look === 'art') takeArt()
    else takeSelection()
    showSource()
    showArt()
  } else if (msg.type === 'art') {
    void gotArt(msg)
  } else if (msg.type === 'art-error') {
    artMessage = msg.message
    showArt()
    draw()
  } else if (msg.type === 'error') {
    console.error(msg.message)
  }
}

/* ------------------------------ wiring ------------------------------ */

function wire() {
  buildSchemes()
  const text = $<HTMLTextAreaElement>('text')
  text.addEventListener('input', () => {
    s.text = text.value
    showSource()
    changed(true)
  })
  $<HTMLSelectElement>('scheme').addEventListener('change', (e) => {
    s.scheme = (e.target as HTMLSelectElement).value
    const scheme = schemeById(s.scheme)
    // a brand's colours in the cloud bring its name, unless the words are the user's own
    if (s.look === 'cloud' && scheme?.lines && (takenText === null || s.text !== takenText)) s.text = scheme.lines.join('\n')
    if (s.look === 'cloud') $<HTMLTextAreaElement>('text').value = s.text
    syncColors()
    changed(true)
  })
  const custom = () => {
    s.custom.a = $<HTMLInputElement>('colorA').value
    s.custom.b = $<HTMLInputElement>('colorB').value
    s.custom.lit = $<HTMLInputElement>('colorLit').value
    s.custom.auto = $<HTMLInputElement>('autoShade').checked
    syncColors()
    changed()
  }
  for (const id of ['colorA', 'colorB', 'colorLit', 'autoShade']) $(id).addEventListener('input', custom)
  $<HTMLInputElement>('ownColors').addEventListener('change', (e) => {
    s.art.own = (e.target as HTMLInputElement).checked
    changed()
  })
  $<HTMLInputElement>('frame').addEventListener('input', (e) => {
    s.frame = Number((e.target as HTMLInputElement).value)
    $('frameOut').textContent = String(s.frame)
    buildMoments()
    changed()
  })
  $('reset').addEventListener('click', () => {
    const words = s.text
    const layer = s.art
    s = PRESETS[s.look].make()
    s.text = words
    s.art = { ...s.art, id: layer.id, name: layer.name }
    rebuild()
    changed(true)
    wantArt()
  })
  $('insert').addEventListener('click', () => send('insert'))
  $('update').addEventListener('click', () => send('update'))

  const font = detectFont()
  const fontLine = $('font')
  if (font.sf && font.black) {
    fontLine.textContent = 'SF Pro Black, as the site'
    fontLine.className = 'ok'
  } else {
    fontLine.textContent = `Font: ${font.name}${font.black ? ' Black' : ''}`
    const warn = $('fontWarn')
    warn.hidden = false
    warn.textContent = font.sf
      ? 'SF Pro is here, but without its Black weight, so the letters are drawn in its Bold and come out thinner than the site’s.'
      : `SF Pro isn’t available to this plugin, so the words are drawn in ${font.name}${font.black ? ' Black' : ''} instead. They won’t match the site’s letters; on a Mac, Figma’s panel has SF Pro.`
  }
  rebuild()
  draw()
  post({ type: 'ready' })
}

wire()
