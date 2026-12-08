// Copied from labofthelost.com's source (lotl-web e84480f, src/three/signLayout.ts)
// by scripts/sync-site.mjs. Don't edit it here: change the site's, then sync.

/**
 * The rainbow sign's words and where they hang (RainbowSign.ts draws them):
 * each word's letters, splatted once, and the arch (or, on a narrow screen,
 * the two half rainbows) they're strung on for a frame. Plain numbers and a
 * 2D canvas, no three.js, so the page's loading silhouette for the hero
 * (src/lib/wordSilhouettes.ts) lays the words out with this very code, where
 * they'll be, before any 3D has loaded.
 */

import { StretchSplat } from './StretchSplat'

export const WORDS = ['SOME', 'APPS', 'BY', 'ANDREW', 'WHITE']
/** off the curve, by word: out from it (in band heights), tilt (degrees), size */
export const LOOSE: [number, number, number][] = [
  [0.1, -5, 1.05],
  [-0.14, 4, 0.94],
  [0.16, -3, 1.1],
  [-0.05, 3.5, 0.97],
  [0.12, -4.5, 1.03],
]
/** screens narrower than this (width over height) get the two half rainbows */
export const NARROW = 0.85
/** On a narrow screen, by line, its words: the first line over the set, up
 *  the left half of a rainbow from its foot off the frame's left edge to its
 *  top; the second under the set, the same half rainbow turned right round
 *  (about the set), from its bottom up to its foot off the right edge. The
 *  two swirl round the set, each the other's turn of it. */
const LINES = [
  [0, 1, 2],
  [3, 4],
]
/** how steep a half rainbow stands at its foot (degrees), level at its top:
 *  `rather`, unless another in the range lets the words be clearly bigger
 *  (steeper, a line's narrower for its length and taller; flatter, wider and
 *  shorter, for a screen where the set leaves little room over and under it) */
const FOOT = { rather: 35, least: 25, most: 50, step: 5 }
/** how far each foot runs off its side of the frame (the first word's first
 *  letter off the left, the last word's last off the right), in band
 *  heights: a little of the letter. The lines' tops stay whole. */
const BLEED = 0.12
/** what the lines keep clear, in the frame's half sizes: its edges where the
 *  lines' tops come near them, and its top and bottom */
const MARGIN = { side: 0.07, end: 0.05 }
/** the gap between the set and each line: a fixed part and a part in band
 *  heights, so bigger words stand further off */
const CLEAR = { fixed: 0.02, band: 0.14 }
/** how far the line over the set may sink behind it if it needs the room
 *  (the set hides what's behind it), in band heights: a third of a letter.
 *  The line under it never comes near it. */
const TUCK = 0.3
/** the gaps between its words, against the arch's */
const HALVES_GAP = 0.7
/** how much of each word's own tilt and offset it keeps there, so the
 *  curves read clean and still hand-hung */
const HALVES_LOOSE = 0.35
/** how much taller than the splat drew them its letters may be stretched,
 *  to fill the room the frame's width leaves over and under the set: these
 *  tried, whichever makes the biggest letters */
const STANDS = [1, 1.1, 1.2, 1.3, 1.4]
/** the gap after each word, in band heights */
const GAPS = [0.26, 0.36, 0.3, 0.22]
const FONT = '-apple-system, BlinkMacSystemFont, "SF Pro Display", "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif'
/** the band's height on a word's canvas, and the room round it for its light */
export const BAND_PX = 320
export const PAD_PX = 70
/** how far the letters reach above and below a word's middle, in its band's
 *  heights (measured from the splat: 0.38 to 0.45, and a hair for the fringe) */
export const INK = 0.47
/** a word's letters measured in this many columns along it, to fit the
 *  half rainbows round the set by their letters' shapes */
const COLUMNS = 32
/** degrees to radians, as three.js's MathUtils.degToRad has it */
const DEG = Math.PI / 180

/** where TvStage wants it: the frame at the sign's depth, in world units */
export interface SignFrame {
  /** the frame's middle height and half its size */
  centerY: number
  halfHeight: number
  halfWidth: number
  /** CSS pixels a world unit spans at the sign's depth */
  pxPerWorld: number
  /** the set's half width, its top and its bottom */
  setHalfWidth: number
  setTop: number
  setBottom: number
}

/** A word's letters as the sign has them: its canvas, the letters' width on
 *  it (its band excluded), its own tilt, offset and size (LOOSE), and how far
 *  its letters reach above and below its middle, column by column (measured
 *  off the canvas when first wanted) */
export interface SignWord {
  canvas: HTMLCanvasElement
  room: number
  loose: [number, number, number]
  ink: { up: number[]; down: number[] } | null
}

/** A word on its curve: the circle's centre and the word's radius from it,
 *  the angle of its middle, which way its letters stand (1 outward, an arch;
 *  -1 inward, the arch upside down), and its length and band height. */
export interface Bent {
  i: number
  /** its own tilt (degrees) */
  tilt: number
  center: { x: number; y: number }
  radius: number
  angle: number
  facing: 1 | -1
  len: number
  band: number
  /** its letters stretched taller than the splat drew them, by this */
  stand: number
}

/** Every word's letters, splatted once in `colors` (just landed: past its
 *  punch, before any rumble builds). The letters fill a room 1.25 times
 *  their width at 100px, taller than the band: the splat stretches them up,
 *  tall and narrow, to most of it. */
export function signWords(colors: string[]): SignWord[] {
  const measure = document.createElement('canvas').getContext('2d')!
  measure.font = `900 100px ${FONT}`
  return WORDS.map((word, i) => {
    const room = measure.measureText(word).width * 1.25
    const width = Math.ceil(room + PAD_PX * 2)
    const height = BAND_PX + PAD_PX * 2
    const splat = new StretchSplat(
      [{ word, center: { x: width / 2, y: height / 2 }, room: { width: room, height: BAND_PX * 1.4 } }],
      width,
      height,
      { colors, hold: 3600, scale: 1 },
    )
    return { canvas: splat.letters(5 / 24), room, loose: LOOSE[i], ink: null }
  })
}

/** Strings the words across the frame: a broad rainbow most of the frame's
 *  width, its top just inside the frame's, its ends down beside the set where
 *  there's room and no word over the set lower than its top. On a narrow
 *  screen (a phone) it's two half rainbows instead, over and under the set. */
export function layoutSign(words: SignWord[], frame: SignFrame): Bent[] {
  if (frame.halfWidth / frame.halfHeight < NARROW) return halves(words, frame)
  const rows = [[0, 1, 2, 3, 4]]
  /** a row's length in band heights: its words and the gaps between them */
  const units = rows.map((row) => row.reduce((sum, i, k) => sum + words[i].room / BAND_PX + (k < row.length - 1 ? GAPS[i] : 0), 0))
  const step = 1.08 // from one row's middle to the next's, in band heights
  const width = frame.halfWidth * 2 * 0.9
  const top = frame.centerY + frame.halfHeight * 0.84
  /** where each word goes for a band of this height, and how high the sign reaches */
  const arrange = (start: number) => {
    let band = start
    let radius = 1
    let end = 0.2
    let ends = frame.setTop
    for (let pass = 0; pass < 4; pass++) {
      const depth = band * (1 + (rows.length - 1) * step) // the rows, stacked
      // the ends come down beside the set if they clear it, else sit above it
      const clear = width / 2 - depth > frame.setHalfWidth + 0.04
      ends = clear ? frame.setTop * 0.55 : frame.setTop + band * 0.4
      const rise = Math.max(0.05, top - ends - depth)
      // the circle through both ends and the top: its end angle from the
      // chord and rise; on a tall screen, never more than a rainbow, the
      // frame's width setting its size and its top coming down to suit
      end = Math.PI / 2 - 2 * Math.atan((2 * rise) / width)
      if (end < 0.2) {
        end = 0.2
        radius = width / 2 / Math.cos(end)
      } else {
        radius = rise / (1 - Math.sin(end))
      }
      // the words fill most of each row's length, and no more
      rows.forEach((_, r) => {
        band = Math.min(band, ((radius - r * step * band) * (Math.PI - 2 * end) * 0.94) / units[r])
      })
    }
    const span = Math.PI - 2 * end
    const placed: { i: number; angle: number; r: number; len: number }[] = []
    rows.forEach((row, r) => {
      const rowRadius = radius - r * step * band
      let along = (rowRadius * span - units[r] * band) / 2 // from the row's left end
      row.forEach((i, k) => {
        const w = words[i]
        const [out, , size] = w.loose
        const mid = along + (w.room * band) / BAND_PX / 2
        along += (w.room * band) / BAND_PX + (k < row.length - 1 ? GAPS[i] : 0) * band
        placed.push({ i, angle: Math.PI / 2 + span / 2 - mid / rowRadius, r: rowRadius + out * band, len: (w.room * band * size) / BAND_PX })
      })
    })
    // set by where its words end: the lowest a word reaches comes down to
    // the ends' height, but any word over the set clears its top
    const bottom = (p: (typeof placed)[number]) => Math.sin(p.angle) * p.r - band * INK
    let centerY = ends - Math.min(...placed.map(bottom))
    for (const p of placed) {
      const x = Math.cos(p.angle) * p.r
      if (Math.abs(x) - p.len / 2 < frame.setHalfWidth + 0.03) {
        centerY = Math.max(centerY, frame.setTop + 0.03 - bottom(p))
      }
    }
    const reach = centerY + Math.max(...placed.map((p) => Math.sin(p.angle) * p.r + band * INK))
    return { band, radius, centerY, placed, reach }
  }
  // as big as fits: smaller a step at a time while it would leave the frame
  let fit = arrange(Math.min(frame.halfHeight * 2 * 0.15, 0.3))
  for (let tries = 0; tries < 8 && fit.reach > top + frame.halfHeight * 0.1; tries++) fit = arrange(fit.band * 0.88)
  const { band, centerY, placed } = fit
  const center = { x: 0, y: centerY }
  return placed.map(({ i, angle, r, len }) => ({ i, tilt: words[i].loose[1], center, radius: r, angle, facing: 1, len, band, stand: 1 }))
}

/** A narrow screen's two half rainbows (LINES): the first over the set, up
 *  from its foot off the frame's left edge to its top; the second under the
 *  set, turned right round, up from its bottom to its foot off the right
 *  edge. Each wholly over or under the set, a clear gap from it, in the
 *  middle of its room (the first sinking behind the set only if it must);
 *  their tops whole inside the frame; one size for both, as big as that
 *  allows. */
function halves(words: SignWord[], frame: SignFrame): Bent[] {
  const gaps = GAPS.map((g) => g * HALVES_GAP)
  const units = LINES.map((line) => line.reduce((sum, i, k) => sum + words[i].room / BAND_PX + (k < line.length - 1 ? gaps[i] : 0), 0))
  const side = frame.halfWidth * (1 - MARGIN.side)
  const top = frame.centerY + frame.halfHeight * (1 - MARGIN.end)
  const bottom = frame.centerY - frame.halfHeight * (1 - MARGIN.end)
  /** the words for a band this high on half rainbows this steep at their
   *  feet (radians), their letters stretched this much taller, each line
   *  moved into its room, and whether they fit */
  const arrange = (band: number, foot: number, stand = 1) => {
    const bleed = BLEED * band
    const clear = CLEAR.fixed + CLEAR.band * band
    let fits = true
    const bent = LINES.flatMap((line, l) => {
      // its own circle, its top at 0, 0: the first's letters standing out
      // from it, from its foot on the left up to its top; the second's in
      // towards it, the curve turned round, from its bottom up to its foot
      // on the right
      const facing = l === 0 ? 1 : -1
      const radius = (units[l] * band) / foot
      const center = { x: 0, y: facing * -radius }
      const start = Math.PI / 2 + (l === 0 ? foot : 0)
      let along = 0
      const placed = line.map((i, k): Bent => {
        const w = words[i]
        const [out, tilt, size] = w.loose
        const mid = along + (w.room * band) / BAND_PX / 2
        along += (w.room * band) / BAND_PX + (k < line.length - 1 ? gaps[i] : 0) * band
        return {
          i, tilt: tilt * HALVES_LOOSE, center: { ...center }, radius: radius + facing * out * HALVES_LOOSE * band,
          angle: start - mid / radius, facing, len: (w.room * band * size) / BAND_PX, band, stand,
        }
      })
      const box = { left: Infinity, right: -Infinity, low: Infinity, high: -Infinity }
      for (const b of placed) reachOf(words, b, box)
      // its foot a little off its side of the frame, its top whole inside the other
      if (box.right - box.left > frame.halfWidth + bleed + side) fits = false
      const x = l === 0 ? -frame.halfWidth - bleed - box.left : frame.halfWidth + bleed - box.right
      // wholly over the set (the first) or under it (the second), clear of
      // it, inside the frame's top or bottom; in the middle of that room.
      // The first may sink behind the set's top if that's all that fits.
      let y: number
      if (l === 0) {
        const high = top - box.high
        const low = frame.setTop + clear - box.low
        if (frame.setTop - TUCK * band - box.low > high) fits = false
        y = low <= high ? (low + high) / 2 : high
      } else {
        const low = bottom - box.low
        const high = frame.setBottom - clear - box.high
        if (low > high) fits = false
        y = (low + high) / 2
      }
      for (const b of placed) {
        b.center.x += x
        b.center.y += y
      }
      return placed
    })
    return { bent, fits }
  }
  /** the biggest that fits on feet this steep (radians), its letters
   *  stretched this much (no line can be longer than twice the frame's width) */
  const biggest = (foot: number, stand: number) => {
    let low = 0
    let high = (4 * frame.halfWidth) / Math.min(...units)
    let fit = arrange(high * 0.1, foot, stand)
    for (let step = 0; step < 10; step++) {
      const mid = (low + high) / 2
      const tried = arrange(mid, foot, stand)
      if (tried.fits) {
        low = mid
        fit = tried
      } else {
        high = mid
      }
    }
    // how big its letters look: their height times their width
    return { size: low * low * stand, fit }
  }
  // the feet and stretch whose letters come out biggest (other feet than
  // the ones it would rather, and more stretch, only if clearly bigger)
  let best = biggest(FOOT.rather * DEG, STANDS[0])
  for (const stand of STANDS) {
    for (let degrees = FOOT.least; degrees <= FOOT.most; degrees += FOOT.step) {
      const tried = biggest(degrees * DEG, stand)
      if (tried.size > best.size * 1.08) best = tried
    }
  }
  return best.fit.bent
}

/** Widens `box` to take in where a word's letters reach, column by column
 *  along it, top and bottom, tilted as it hangs (relative to the sign). No
 *  allocations: the size search calls it hundreds of times. */
function reachOf(
  words: SignWord[],
  { i, tilt, center, radius, angle, facing, len, band, stand }: Bent,
  box: { left: number; right: number; low: number; high: number },
) {
  const w = words[i]
  const { up, down } = inkOf(w)
  const ax = center.x + Math.cos(angle) * radius
  const ay = center.y + facing * Math.sin(angle) * radius
  const turn = tilt * DEG
  const cos = Math.cos(turn)
  const sin = Math.sin(turn)
  const height = band * w.loose[2] * stand
  for (let c = 0; c < COLUMNS; c++) {
    const a = angle - (((c + 0.5) / COLUMNS - 0.5) * len) / radius
    for (let side = -1; side <= 1; side += 2) {
      const r = side > 0 ? up[c] : down[c]
      if (Number.isNaN(r)) continue
      const at = radius + facing * side * r * height
      const dx = center.x + Math.cos(a) * at - ax
      const dy = center.y + facing * Math.sin(a) * at - ay
      const x = ax + dx * cos - dy * sin
      const y = ay + dx * sin + dy * cos
      if (x < box.left) box.left = x
      if (x > box.right) box.right = x
      if (y < box.low) box.low = y
      if (y > box.high) box.high = y
    }
  }
}

/** How far a word's letters reach above and below its middle, column by
 *  column along it (COLUMNS), in band heights, each column taking in its
 *  neighbours' (for the tube's fuzz and fringe). Read off its canvas once. */
function inkOf(w: SignWord) {
  if (w.ink) return w.ink
  const { width, height } = w.canvas
  const { data } = w.canvas.getContext('2d')!.getImageData(0, 0, width, height)
  const inked = (x: number, y: number) => data[(y * width + x) * 4 + 3] > 40
  const mid = height / 2
  const up: number[] = []
  const down: number[] = []
  for (let c = 0; c < COLUMNS; c++) {
    let top = height
    let bottom = -1
    const from = Math.floor(PAD_PX + (w.room * c) / COLUMNS)
    const to = Math.min(width, Math.ceil(PAD_PX + (w.room * (c + 1)) / COLUMNS))
    // every other pixel each way is plenty: the reach is widened by the
    // neighbouring columns' anyway
    for (let x = from; x < to; x += 2) {
      for (let y = 0; y < top; y += 2) if (inked(x, y)) top = y
      for (let y = height - 1; y > bottom; y -= 2) if (inked(x, y)) bottom = y
    }
    up.push(bottom < 0 ? NaN : (mid - top) / BAND_PX)
    down.push(bottom < 0 ? NaN : (bottom - mid) / BAND_PX)
  }
  const widen = (reach: number[]) =>
    reach.map((_, c) => {
      const near = [reach[c - 1], reach[c], reach[c + 1]].filter((r) => r !== undefined && !Number.isNaN(r))
      return near.length ? Math.max(...near) : NaN
    })
  w.ink = { up: widen(up), down: widen(down) }
  return w.ink
}

/** A point on a word's curve: `t` above its middle line (as its letters stand). */
export function onCurve(center: { x: number; y: number }, radius: number, angle: number, facing: 1 | -1, t: number) {
  const r = radius + facing * t
  return { x: center.x + Math.cos(angle) * r, y: center.y + facing * Math.sin(angle) * r }
}

/** A word's strip bent round its curve, about its own middle (`anchor`, in
 *  the sign's plane), before its own tilt (`turn`, radians, about the
 *  anchor): `segments` + 1 pairs of points from its canvas's left edge to
 *  its right, each pair from the canvas's bottom to its top, relative to the
 *  anchor. The canvas's padding goes round the letters, so the letters sit
 *  where `len` and the band say. */
export function stripOf({ i, tilt, center, radius, angle, facing, len, band, stand }: Bent, words: SignWord[], segments = 24) {
  const size = words[i].loose[2]
  const pad = PAD_PX * (band / BAND_PX)
  const anchor = onCurve(center, radius, angle, facing, 0)
  const half = (len / 2 + pad) / radius
  const thick = ((band * size) / 2 + pad) * stand
  const points: { x: number; y: number }[] = []
  for (let j = 0; j <= segments; j++) {
    const a = angle + half - (j / segments) * 2 * half
    for (const t of [-thick, thick]) {
      const p = onCurve(center, radius, a, facing, t)
      points.push({ x: p.x - anchor.x, y: p.y - anchor.y })
    }
  }
  return { anchor, turn: tilt * DEG, points }
}

/** what the TV hero's framing is made of (TvStage's constants): the
 *  camera's field of view (degrees); the set's size and how much of the
 *  canvas it fills; how far it sits above the canvas's middle (canvas
 *  heights), and on a narrow screen; the sign's depth and the set's front;
 *  and the camera's swing up (radians: its elevation, the pointer's tilt
 *  and the idle drift's) */
export interface TvLook {
  fov: number
  set: { width: number; height: number; centerY: number }
  frame: { height: number; width: number }
  lift: number
  liftNarrow: number
  signZ: number
  setFront: number
  orbit: { elevation: number; tilt: number; driftTilt: number }
}

/** The TV hero's framing for a canvas this size (CSS px): how far the set
 *  sits above the middle, the height the camera sees and how far back it
 *  stands, and the frame the sign is strung across at its depth, clear of
 *  the set however high the pointer tilts the camera. TvStage frames with
 *  it, and the hero's loading silhouette lays the sign out from it. */
export function tvFraming(cssWidth: number, cssHeight: number, look: TvLook) {
  const aspect = cssWidth / cssHeight
  const lift = aspect < NARROW ? look.liftNarrow : look.lift
  const tanHalf = Math.tan((look.fov / 2) * DEG)
  // fit the set to the frame's height unless it would be too wide
  const visibleHeight = Math.max(look.set.height / look.frame.height, look.set.width / (look.frame.width * aspect))
  const distance = visibleHeight / (2 * tanHalf)
  const signHalfHeight = (distance - look.signZ) * tanHalf
  const aimY = look.set.centerY - visibleHeight * lift
  const high = look.orbit.elevation + look.orbit.tilt + look.orbit.driftTilt
  const cameraY = aimY + Math.sin(high) * distance
  const cameraZ = Math.cos(high) * distance
  const sign: SignFrame = {
    centerY: aimY,
    halfHeight: signHalfHeight,
    halfWidth: signHalfHeight * aspect,
    pxPerWorld: cssHeight / (2 * signHalfHeight),
    // the set as the camera sees it at the sign's depth, from its highest:
    // the top's back edge shows over its front, and its front corners stand
    // a little wider than the sign's plane
    setHalfWidth: (look.set.width / 2) * ((cameraZ - look.signZ) / (cameraZ - look.setFront)) + 0.03,
    setTop: cameraY - ((cameraY - look.set.height) * (cameraZ - look.signZ)) / (cameraZ + look.setFront) + 0.02,
    // and its front's bottom edge, seen past to the sign's depth
    setBottom: cameraY * (1 - (cameraZ - look.signZ) / (cameraZ - look.setFront)) - 0.02,
  }
  return { aspect, lift, tanHalf, visibleHeight, distance, sign }
}
