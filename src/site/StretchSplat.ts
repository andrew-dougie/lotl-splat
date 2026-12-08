// Copied from labofthelost.com's source (lotl-web e84480f, src/three/StretchSplat.ts)
// by scripts/sync-site.mjs. Don't edit it here: change the site's, then sync.

/**
 * The Best Friends brand film's stretched word, splatted onto a 2D canvas:
 * a port of the app's BrandStretchWord (best-friends-ios, General UI/Brand),
 * itself the film's (explainer-film/film/scenes/tapebf.js).
 *
 * Each line is one word set huge in SF Pro Black (the app's own face, its
 * plain system font) and stretched tall,
 * the middle letters biggest as if under a lens, each letter leaning out from
 * the middle. It punches in taller over its first three frames and lands,
 * holds rumbling more and more, then pops: its letters burst outward and fade
 * in four frames with a scatter of round pieces. All on the film's own 24
 * frames a second, its sizes scaled from its 1920-wide frame to the room.
 *
 * Two lines lock together as one block: the first stands on a seam between
 * them and grows up from it, the second hangs from it and grows down, so
 * their letters meet along it a hair apart however the lens swells them (the
 * lean is gentler there, to keep the join), and the gaps between words close
 * up.
 *
 * The film's tube is drawn here too: a red and a cyan fringe, each letter's
 * own glow, and each row of the word pushed sideways a little, differently
 * every frame. The scan lines are left to whatever shows the canvas (on the
 * CRT, the set's own).
 */

import { BRAND_SCHEMES } from './brandSchemes'

export interface SplatLine {
  word: string
  /** its middle and how big it may be, in canvas pixels */
  center: { x: number; y: number }
  room: { width: number; height: number }
}

export interface SplatOptions {
  /** seconds it holds before it pops */
  hold?: number
  /** the letters' colours, round again */
  colors?: string[]
  font?: string
  /** the film's scale (its glow, fringe and fuzz), in place of one taken from
   *  each line's width: words that share a sign share a look */
  scale?: number
}

const FPS = 24
const FONT = '-apple-system, BlinkMacSystemFont, "SF Pro Display", "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif'
const DEFAULT_COLORS = BRAND_SCHEMES.red
/** the tube's fringe and fuzz, twice the film's so they read on a small glass */
const TUBE = 2
/** a word gap, as a share of the face's own: closed up, still a gap */
const SPACE = 0.75
/** the join between locked lines, as a share of the canvas's width */
const SEAM_GAP = 0.012

const hash = (i: number, salt: number) => {
  const v = Math.sin(i * 12.9898 + salt * 78.233) * 43758.5453
  return v - Math.floor(v)
}
const seg = (f: number, a: number, b: number) => Math.min(Math.max((f - a) / (b - a), 0), 1)
const eo = (t: number) => 1 - (1 - t) ** 3
const lerp = (a: number, b: number, t: number) => a + (b - a) * t

interface Laid {
  line: SplatLine
  letters: string[]
  colors: string[]
  sf: number
  size: number
  capH: number
  widths: number[]
}

export class StretchSplat {
  readonly holdFrames: number
  private lines: Laid[]
  private word: HTMLCanvasElement
  private wordCtx: CanvasRenderingContext2D
  private font: string
  /** the film frame last drawn, so a caller redraws only when it moves on */
  frame = -1

  constructor(lines: SplatLine[], width: number, height: number, opts: SplatOptions = {}) {
    this.holdFrames = (opts.hold ?? 1.3) * FPS
    this.font = opts.font ?? FONT
    this.word = document.createElement('canvas')
    this.word.width = width
    this.word.height = height
    this.wordCtx = this.word.getContext('2d')!
    const palette = opts.colors ?? DEFAULT_COLORS
    let k = 0
    this.lines = lines.map((line) => {
      const letters = Array.from(line.word)
      const ctx = this.wordCtx
      // the word fills the room's width (its word gaps closed up)
      const advance = (ch: string) => ctx.measureText(ch).width * (ch === ' ' ? SPACE : 1)
      ctx.font = `900 100px ${this.font}`
      const natural = letters.reduce((sum, ch) => sum + advance(ch), 0)
      const size = (100 * line.room.width * 0.9) / Math.max(natural, 1)
      ctx.font = `900 ${size}px ${this.font}`
      const capH = ctx.measureText('H').actualBoundingBoxAscent || size * 0.7
      return {
        line,
        letters,
        colors: letters.map(() => palette[k++ % palette.length]),
        sf: opts.scale ?? (line.room.width / 1920) * 1.25,
        size,
        capH,
        widths: letters.map(advance),
      }
    })
    // two lines or more lock together on the seam between the first two
    this.seam = lines.length >= 2 ? (lines[0].center.y + lines[1].center.y) / 2 : null
    this.seamGap = width * SEAM_GAP
  }

  private seam: number | null
  private seamGap: number

  /** The film frame `seconds` in. */
  static frameAt(seconds: number) {
    return Math.floor(seconds * FPS)
  }

  /** Whether it has popped (its letters bursting) by `seconds`. */
  popped(seconds: number) {
    return seconds * FPS >= this.holdFrames
  }

  /** Whether it's all gone by `seconds`. */
  done(seconds: number) {
    return seconds * FPS >= this.holdFrames + 12
  }

  /** Draws it as it is `seconds` in, onto `ctx` (cleared by the caller). */
  draw(ctx: CanvasRenderingContext2D, seconds: number) {
    const { fi, sfMax } = this.paint(seconds)
    // the tube: each letter's own light round it, a red fringe to the left
    // and a cyan one to the right, then the letters, each row of them pushed
    // sideways a little, differently every frame
    const sf = sfMax
    const shift = 2.5 * sf * TUBE
    ctx.save()
    ctx.filter = `blur(${(11 * sf).toFixed(1)}px)`
    ctx.globalAlpha = 0.55
    ctx.drawImage(this.word, 0, 0)
    ctx.filter = 'none'
    ctx.globalAlpha = 1
    this.fuzzed(ctx, -shift, fi, 0.3, 'rgb(255, 40, 90)')
    this.fuzzed(ctx, shift, fi, 0.34, 'rgb(0, 190, 255)')
    this.fuzzed(ctx, 0, fi, 1, null)
    ctx.restore()
  }

  /** Just its letters as they are `seconds` in, without the tube, for a
   *  caller that puts its own tube on them (the rainbow sign does, on the
   *  GPU). The canvas is the splat's own, redrawn on the next call. */
  letters(seconds: number) {
    this.paint(seconds)
    return this.word
  }

  /** The letters (and any pieces) into the word canvas. */
  private paint(seconds: number) {
    const f = seconds * FPS
    const fi = Math.floor(f)
    this.frame = fi
    const hold = this.holdFrames
    const end = hold + 4
    const w = this.wordCtx
    w.clearRect(0, 0, this.word.width, this.word.height)

    const pieces: { x: number; y: number; r: number; color: string; alpha: number }[] = []
    let sfMax = 0
    const last = this.lines.length - 1
    this.lines.forEach((L, li) => {
      const { sf, capH, widths } = L
      sfMax = Math.max(sfMax, sf)
      const { width: W, height: H } = L.line.room
      const cx = L.line.center.x
      const cy = L.line.center.y
      // as it lands: its first three frames punched taller, then holding,
      // shrinking a touch, and squeezed just before it pops
      const fj = Math.min(fi, 2)
      const amt = 0.7 * (0.9 + 0.22 * hash(fj, 11))
      const punch = lerp(1.3, 1, eo(seg(f, 0, 3)))
      const squeeze = 1 - 0.05 * seg(f, hold - 3, hold)
      const shrink = lerp(1, 0.97, seg(f, 3, hold)) * squeeze
      const tall = Math.min(Math.max((H * 0.62) / (capH * (1 + amt * 0.5)), 1), 3.2)
      const stretch = tall * (0.95 + 0.1 * hash(fj, 13)) * punch
      const dx = (hash(fj, 17) - 0.5) * 16 * sf
      // the lens's bulge: the middle letters biggest
      const total = widths.reduce((a, b) => a + b, 0)
      let cursor = 0
      const us = widths.map((lw) => {
        const u = (cursor + lw / 2 - total / 2) / (total / 2)
        cursor += lw
        return u
      })
      const xs: number[] = []
      const ss: number[] = []
      let x = 0
      widths.forEach((lw, i) => {
        const s = (1 - amt * 0.5 + amt * Math.cos((us[i] * Math.PI) / 2) ** 1.2) * shrink
        ss.push(s)
        xs.push(x + (lw * s) / 2)
        x += lw * s
      })
      const fit = Math.min(1, (W * 0.96) / Math.max(x, 1))
      // it rumbles, more and more; then its letters burst outward and are
      // gone in four frames
      const amp = (1.5 + 8 * seg(f, 4, hold) ** 2) * sf
      const rx = (hash(fi, 41) - 0.5) * 2 * amp
      const ry = (hash(fi, 43) - 0.5) * 1.2 * amp
      const u = eo(seg(f, hold, end))
      const fade = 1 - seg(f, hold, end) ** 1.4
      w.font = `900 ${L.size}px ${this.font}`
      w.textAlign = 'center'
      w.textBaseline = 'alphabetic'
      // locked: the first line stands on the seam, the last hangs from it
      const seam = this.seam
      const side = seam === null ? 0 : li === 0 ? -1 : li === last ? 1 : 0
      const middle = seam ?? cy
      L.letters.forEach((ch, i) => {
        const bx = cx + (xs[i] - x / 2) * fit + dx
        const sx = ss[i] * fit
        const sy = ss[i] * stretch
        const by = side === 0 ? cy : middle + side * (this.seamGap / 2 + (capH * sy) / 2)
        const lean = ((us[i] * 7) / Math.sqrt(stretch)) * (side === 0 ? 1 : 0.4)
        const ox = bx + rx + (hash(fi * 31 + i, 47) - 0.5) * amp * 0.6 + (bx - cx) * 0.11 * u
        const oy = by + ry + (hash(fi * 31 + i, 53) - 0.5) * amp * 0.6 + (by - middle - 120 * sf) * 0.1 * u - 26 * sf * u
        const r = lean + (hash(fi * 31 + i, 59) - 0.5) * (amp / sf) * 0.14 + (hash(i, 7) - 0.5) * 16 * u
        if (fade <= 0) return
        w.save()
        w.globalAlpha = fade
        w.translate(ox, oy)
        w.rotate((r * Math.PI) / 180)
        w.scale(Math.max(sx * (1 + 0.2 * u), 0.001), Math.max(sy * (1 + 0.2 * u), 0.001))
        // held at the middle of its capitals, so it stretches about there
        w.fillStyle = L.colors[i]
        w.fillText(ch, 0, capH / 2)
        w.restore()
      })
      // the pieces of a pop: out from where the word was, slowing,
      // shrinking, gone in twelve frames
      const v = (f - hold) / 12
      if (v > 0 && v < 1) {
        const span = x * fit
        for (let j = 0; j < 26; j++) {
          const px = cx + (hash(j, 2) - 0.5) * span * 0.92
          const py = cy + (hash(j, 3) - 0.5) * H * 0.34
          const ang = Math.atan2(py - cy, (px - cx) * 0.45) + (hash(j, 4) - 0.5) * 1.1
          const d = (70 + 250 * hash(j, 5)) * sf * (1 - (1 - v) ** 3)
          const sz = lerp(1.25, 0.3, v) * (0.45 + 0.9 * hash(j, 6))
          pieces.push({
            x: px + Math.cos(ang) * d,
            y: py + Math.sin(ang) * d - 30 * sf * v,
            r: 10 * sf * sz,
            color: L.colors[0],
            alpha: (1 - v) ** 1.3,
          })
        }
      }
    })
    for (const p of pieces) {
      w.globalAlpha = p.alpha
      w.fillStyle = p.color
      w.beginPath()
      w.arc(p.x, p.y, p.r, 0, Math.PI * 2)
      w.fill()
    }
    w.globalAlpha = 1
    return { fi, sfMax }
  }

  private tint: HTMLCanvasElement | null = null

  /** The word in rows, each pushed sideways by the frame's noise (up to 10
   *  film pixels), offset by `dx`, at `alpha`, in `color` or its own. */
  private fuzzed(ctx: CanvasRenderingContext2D, dx: number, fi: number, alpha: number, color: string | null) {
    let src: HTMLCanvasElement = this.word
    if (color) {
      if (!this.tint) {
        this.tint = document.createElement('canvas')
        this.tint.width = this.word.width
        this.tint.height = this.word.height
      }
      const t = this.tint.getContext('2d')!
      t.globalCompositeOperation = 'copy'
      t.drawImage(this.word, 0, 0)
      t.globalCompositeOperation = 'source-in'
      t.fillStyle = color
      t.fillRect(0, 0, this.tint.width, this.tint.height)
      t.globalCompositeOperation = 'source-over'
      src = this.tint
    }
    const sf = Math.max(...this.lines.map((l) => l.sf))
    const row = Math.max(2, Math.round(3.3 * sf * TUBE))
    const reach = 10 * sf * TUBE
    ctx.globalAlpha = alpha
    for (let y = 0; y < src.height; y += row) {
      // noise stretched along the rows: smooth down the rows, new every frame
      const n = rowNoise(y / row, fi)
      ctx.drawImage(src, 0, y, src.width, row, dx + (n - 0.5) * reach, y, src.width, row)
    }
    ctx.globalAlpha = 1
  }
}

/** Value noise down the rows, reseeded each frame. */
function rowNoise(r: number, frame: number) {
  const i = Math.floor(r / 3)
  const t = r / 3 - i
  const a = hash(i, frame * 7 + 1)
  const b = hash(i + 1, frame * 7 + 1)
  const s = t * t * (3 - 2 * t)
  return a + (b - a) * s
}
