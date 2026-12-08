// Copied from labofthelost.com's source (lotl-web e84480f, src/three/nameCloud.ts)
// by scripts/sync-site.mjs. Don't edit it here: change the site's, then sync.
// One change: its Brand type is declared here, not imported.

/**
 * The brands' names round Andrew (brandWords.ts draws them): each name's
 * letters, splatted and cut down to them; its tilt; the room the cloud has
 * in the brands stage's picture; and where each name goes in it. Plain
 * numbers and a 2D canvas, no three.js, so the page's loading silhouette for
 * the brands (src/lib/cloudSilhouette.ts) lays the names out with this very
 * code, where they'll be. (The room they have in the picture, brandFraming.ts,
 * is the stage camera's.)
 */

/** the site's Brand, as much of it as cutName reads (src/data/brands.ts) */
type Brand = { splat: string[] }
import { StretchSplat } from './StretchSplat'

/** a box (metres) */
export interface Box {
  x0: number
  y0: number
  x1: number
  y1: number
}

/** the room the names have: the picture's edges in their plane (metres),
 *  less the section's heading */
export type Frame = Box

/** the splat's canvas for a name, before it's cut down to its letters */
export const CELL_W = 640
export const CELL_H = 360
/** room round a name's letters on the atlas for its light (texels), and a
 *  hair round the letters themselves, so the cloud keeps them a touch apart */
export const PAD = 56
const INK = 8
/** the splat just landed: past its punch, before any rumble (the hero's) */
const SPLAT_AT = 5 / 24
/** the most tilt either way, degrees */
const TILT = 5
/** degrees to radians, as three.js's MathUtils.degToRad has it */
const DEG = Math.PI / 180

const hash = (i: number, salt: number) => {
  const v = Math.sin(i * 12.9898 + salt * 78.233) * 43758.5453
  return v - Math.floor(v)
}

/** the `i`th name's tilt (radians): a little either way */
export const nameTilt = (i: number) => (hash(i, 3) * 2 - 1) * TILT * DEG

/** a name's letters, cut out with the room round them for their light: the
 *  cut, the letters' box on it, how far the cut reaches past them (left,
 *  right, below, above) and its lines */
export interface Cut {
  cut: HTMLCanvasElement
  ink: [number, number, number, number]
  pad: [number, number, number, number]
  lines: number
}

/** the canvas a name is splatted onto, before it's cut down (one, reused) */
export function scratchFor() {
  const sw = CELL_W + PAD * 2
  const sh = CELL_H + PAD * 2
  const scratch = document.createElement('canvas')
  scratch.width = sw
  scratch.height = sh
  const sctx = scratch.getContext('2d', { willReadFrequently: true })!
  return { scratch, sctx, sw, sh }
}

/** A name's letters in `colors`, cut out with the room round them for their light. */
export function cutName(b: Brand, colors: string[], { scratch, sctx, sw, sh }: ReturnType<typeof scratchFor>): Cut {
  const two = b.splat.length > 1
  const splat = new StretchSplat(
    b.splat.map((word, k) => ({
      word,
      center: { x: sw / 2, y: PAD + (two ? CELL_H * (k === 0 ? 0.31 : 0.69) : CELL_H / 2) },
      room: { width: CELL_W * 0.78, height: CELL_H * (two ? 0.4 : 0.7) },
    })),
    sw,
    sh,
    { colors, hold: 3600, scale: 1 },
  )
  sctx.clearRect(0, 0, sw, sh)
  sctx.drawImage(splat.letters(SPLAT_AT), 0, 0)
  // the letters' box, and a hair round it
  const data = sctx.getImageData(0, 0, sw, sh).data
  let x0 = sw
  let y0 = sh
  let x1 = 0
  let y1 = 0
  for (let y = 0; y < sh; y += 2) {
    for (let x = 0; x < sw; x += 2) {
      if (data[(y * sw + x) * 4 + 3] > 8) {
        if (x < x0) x0 = x
        if (x > x1) x1 = x
        if (y < y0) y0 = y
        if (y > y1) y1 = y
      }
    }
  }
  x0 = Math.max(0, x0 - INK)
  y0 = Math.max(0, y0 - INK)
  x1 = Math.min(sw, x1 + INK)
  y1 = Math.min(sh, y1 + INK)
  // and the room round that for their light
  const qx0 = Math.max(0, x0 - PAD)
  const qy0 = Math.max(0, y0 - PAD)
  const qx1 = Math.min(sw, x1 + PAD)
  const qy1 = Math.min(sh, y1 + PAD)
  const cut = document.createElement('canvas')
  cut.width = qx1 - qx0
  cut.height = qy1 - qy0
  cut.getContext('2d')!.drawImage(scratch, qx0, qy0, cut.width, cut.height, 0, 0, cut.width, cut.height)
  return {
    cut,
    ink: [x0 - qx0, y0 - qy0, x1 - x0, y1 - y0],
    pad: [x0 - qx0, qx1 - x1, qy1 - y1, y0 - qy0],
    lines: b.splat.length,
  }
}

/** a name to place: how prominent it is (1..6), its letters' width over
 *  their height, and its tilt (radians) */
export interface CloudName {
  weight: number
  aspect: number
  tilt: number
}

/** where a name went: its letters' middle and size (metres, the names' plane) */
export interface Placed {
  x: number
  y: number
  w: number
  h: number
}

/** The names laid out as a cloud in the frame, biggest first: each takes the
 *  best free place on a fine grid over the frame (clear of `avoid`, the
 *  names already down and the frame's edges): near him, the bigger brands
 *  nearer `focusY` (his head, or on a phone the top of the room they have,
 *  by his hips), on whichever side has more room left. The whole cloud as
 *  big as it can be while every name finds a place. A step at a time: it
 *  yields after each try at a size (a dozen or so), so a caller with time to
 *  spare can spread it out; `arrangeCloud` runs it straight through. */
export function* arrangeSteps(names: CloudName[], frame: Frame, avoid: Box[], focusY: number): Generator<void, Placed[] | null> {
  const order = names.map((_, i) => i).sort((a, b) => names[b].weight - names[a].weight)
  const { x0: left, x1: right, y0: bottom, y1: top } = frame
  const halfW = (right - left) / 2
  const halfH = (top - bottom) / 2
  const cx = (left + right) / 2
  const pad = halfH * 0.014
  const extent = (i: number, h: number) => {
    const w = h * names[i].aspect
    const c = Math.abs(Math.cos(names[i].tilt))
    const s = Math.abs(Math.sin(names[i].tilt))
    return { w, h, hx: (w * c + h * s) / 2, hy: (w * s + h * c) / 2 }
  }
  const overlaps = (a: Box, b: Box) => a.x0 < b.x1 && b.x0 < a.x1 && a.y0 < b.y1 && b.y0 < a.y1
  const GX = 64
  const GY = 44
  const place = (scale: number) => {
    const boxes: Box[] = avoid.map((b) => ({ x0: b.x0 - pad, y0: b.y0 - pad, x1: b.x1 + pad, y1: b.y1 + pad }))
    const out: Placed[] = []
    const used = [0, 0]
    for (let k = 0; k < order.length; k++) {
      const i = order[k]
      // a name's height goes with its weight (1..6): a 6 is six times a 1
      const e = extent(i, scale * Math.max(1, Math.min(6, names[i].weight)))
      // the big ones near his head, the rest anywhere near him
      const prefY = focusY - (k / order.length) * halfH * 0.9
      let best: Box | null = null
      let bestScore = Infinity
      for (let gy = 0; gy <= GY; gy++) {
        const y = bottom + e.hy + ((top - bottom - 2 * e.hy) * gy) / GY
        for (let gx = 0; gx <= GX; gx++) {
          const x = left + e.hx + ((right - left - 2 * e.hx) * gx) / GX
          const box = { x0: x - e.hx, y0: y - e.hy, x1: x + e.hx, y1: y + e.hy }
          if (box.x0 < left || box.x1 > right || box.y0 < bottom || box.y1 > top) continue
          if (boxes.some((b) => overlaps(box, b))) continue
          const side = x < cx ? 0 : 1
          const score = Math.abs(x - cx) / halfW + 0.7 * Math.abs(y - prefY) / halfH + 0.6 * used[side] / (halfW * halfH * 2)
          if (score < bestScore) { bestScore = score; best = box }
        }
      }
      if (!best) return null
      const x = (best.x0 + best.x1) / 2
      const y = (best.y0 + best.y1) / 2
      boxes.push({ x0: best.x0 - pad, y0: best.y0 - pad, x1: best.x1 + pad, y1: best.y1 + pad })
      used[x < cx ? 0 : 1] += e.w * e.h
      out[i] = { x, y, w: e.w, h: e.h }
    }
    return out
  }
  // the biggest cloud that fits
  let lo = halfH * 0.03
  let hi = halfH * 0.6
  let best = place(lo)
  for (let step = 0; step < 12; step++) {
    yield
    const mid = (lo + hi) / 2
    const got = place(mid)
    if (got) { best = got; lo = mid } else hi = mid
  }
  return best
}

/** The names laid out as a cloud (arrangeSteps), straight through. */
export function arrangeCloud(names: CloudName[], frame: Frame, avoid: Box[], focusY: number) {
  const steps = arrangeSteps(names, frame, avoid, focusY)
  let r = steps.next()
  while (!r.done) r = steps.next()
  return r.value
}
