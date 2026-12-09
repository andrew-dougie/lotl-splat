/**
 * The neon tube the hero's rainbow sign and the brand name cloud wear: the
 * splat's letters drawn once (just landed), then the app's tube
 * (BrandStretchTube.swift) put on them in a shader. Ported from
 * src/three/RainbowSign.ts and src/three/brandWords.ts `fragmentShader`
 * (the two are the same tube; the cloud's also thins its light out before
 * the edge of each name's room). Each row pushed sideways a film pixel (the
 * fuzz), softened a touch, a red fringe one way and a cyan one the other,
 * grain, scan lines cut in every six film pixels, the letters a little
 * see-through, and their light round them, close in and further out.
 *
 * A film pixel is a CSS pixel, as on the site (FILM_PX = 1), so the lines are
 * as fine on a giant word as a small one.
 *
 * The letters come from the site's own code, imported read-only: a sign
 * word as src/three/signLayout.ts `signWords` splats it, a name as
 * src/three/nameCloud.ts `cutName` does, each word's strip bent round its
 * curve by signLayout.ts `stripOf`.
 */

import { StretchSplat } from '../site/StretchSplat'
import { BAND_PX, LOOSE, PAD_PX, stripOf, type Bent, type SignWord } from '../site/signLayout'
import { CELL_H, CELL_W, PAD as CLOUD_PAD, nameTilt, scratchFor } from '../site/nameCloud'
import { begin, canvasTexture, getGl, mesh, program, snapshot, uniforms } from './gl'
import { hexToRgb } from './color'

/** signLayout.ts: the face the sign measures its words in */
const FONT = '-apple-system, BlinkMacSystemFont, "SF Pro Display", "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif'
/** signLayout.ts and nameCloud.ts: the splat just landed, past its punch, before any rumble */
export const SPLAT_AT = 5 / 24
/** signLayout.ts: the gap after each word, in band heights */
const GAPS = [0.26, 0.36, 0.3, 0.22]
/** StretchSplat.ts: the film's frames a second */
export const FPS = 24

/** The moment of film frame `frame`, exactly as the site writes it (5 / 24),
 *  nudged only if the division lands a hair before the frame. */
export function secondsAt(frame: number) {
  let s = frame / FPS
  if (Math.floor(s * FPS) < Math.floor(frame)) s = (frame + 1e-9) / FPS
  return s
}

/** nameCloud.ts: a hair round a name's letters */
const INK = 8
/** RainbowSign.ts / brandWords.ts: how far the light reaches, in band heights */
const HOVER_REACH = 1.1
/** degrees to radians */
const DEG = Math.PI / 180

export interface TubeLook {
  /** each row pushed sideways (the site's 1 film px) */
  jitter: number
  /** the red and cyan fringe under the letters (the site's 20% and 22%) */
  fringe: number
  /** their light round them, close in and further out (the site's 0.14 and 0.05) */
  glow: number
  /** how deep the scan lines cut in (the site's 68% left) */
  scan: number
  /** the film's grain (the site's 6%) */
  grain: number
  /** the page through the letters (the site's 86% opaque) */
  see: number
  /** the neon's light: 1 full, lower as it flickers (the site shimmers 0.86 to 1) */
  neon: number
}

export const TUBE_SITE: TubeLook = { jitter: 1, fringe: 1, glow: 1, scan: 1, grain: 1, see: 1, neon: 1 }

export interface TubeLight {
  on: boolean
  /** where along the words, 0 left to 1 right, and up or down (band heights) */
  at: number
  rise: number
  color: string
}

const VERTEX = /* glsl */ `#version 300 es
in vec2 aPosition;
in vec2 aUv;
out vec2 vUv;
out vec2 vPlace;
uniform vec2 uOrigin;
uniform vec2 uView;
uniform float uTurn;
void main() {
  vUv = aUv;
  float c = cos(uTurn);
  float s = sin(uTurn);
  vec2 world = uOrigin + vec2(aPosition.x * c - aPosition.y * s, aPosition.x * s + aPosition.y * c);
  vPlace = world;
  // CSS px, y up, the view's middle at 0, 0
  gl_Position = vec4(world / (uView * 0.5), 0.0, 1.0);
}`

const FRAGMENT = /* glsl */ `#version 300 es
precision highp float;
in vec2 vUv;
in vec2 vPlace;
out vec4 outColor;
uniform sampler2D uMap;
uniform vec2 uSize;
uniform vec2 uFilm;
uniform float uFrame;
uniform float uLight;
uniform vec3 uCursor;
uniform float uReach;
uniform vec3 uLit;
// the cloud thins its light out before the edge of the name's room
uniform float uEdge;
uniform float uPad;
// strengths (1 is the site's)
uniform float uJitter;
uniform float uFringe;
uniform float uGlowK;
uniform float uScan;
uniform float uGrain;
uniform float uSee;

float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
float valueNoise(float x, float seed) {
  float i = floor(x);
  float f = fract(x);
  return mix(hash(vec2(i, seed)), hash(vec2(i + 1.0, seed)), f * f * (3.0 - 2.0 * f));
}

// ---- RainbowSign.ts / brandWords.ts fragmentShader (no ripples on a still) ----
float litAt(vec2 p) {
  float d = distance(p, uCursor.xy) / uReach;
  return clamp(exp(-d * d * 2.2) * uCursor.z, 0.0, 1.0);
}

void main() {
  float texelsPerFilm = sqrt(uFilm.x * uFilm.y);
  // the word's furthest light (a coarse mip): where there's none, nothing
  // here is lit at all, so stop after one look
  vec4 far = textureLod(uMap, vUv, log2(30.0 * texelsPerFilm)) * 0.05;
  if (far.a < 0.0001) discard;
  far *= uGlowK;
  float lit = litAt(vPlace);
  vec2 bent = vUv;
  vec2 film = bent * uSize / uFilm;
  // the fuzz: each row pushed sideways a little, smooth down the rows, new
  // every film frame
  float rows = valueNoise(film.y * 0.3, uFrame * 7.0 + 1.0);
  vec2 uv = bent + vec2(1.0 * uJitter * (rows - 0.5) * uFilm.x / uSize.x, 0.0);
  // softened a touch across
  float sx = 1.2 * uFilm.x / uSize.x;
  vec4 soft = texture(uMap, uv) * 0.5 + texture(uMap, uv + vec2(sx, 0.0)) * 0.25 + texture(uMap, uv - vec2(sx, 0.0)) * 0.25;
  // the tube's fringe under them: red 2.5 film pixels left at 20%, cyan 2.5
  // right at 22%, the red on top (premultiplied), each as soft as the letters
  float off = 2.5 * uFilm.x / uSize.x;
  float fringeLod = log2(1.6 * texelsPerFilm);
  vec4 red = vec4(1.0, 40.0 / 255.0, 90.0 / 255.0, 1.0) * (textureLod(uMap, uv + vec2(off, 0.0), fringeLod).a * 0.2 * uFringe);
  vec4 cyan = vec4(0.0, 190.0 / 255.0, 1.0, 1.0) * (textureLod(uMap, uv - vec2(off, 0.0), fringeLod).a * 0.22 * uFringe);
  red = min(red, vec4(1.0));
  cyan = min(cyan, vec4(1.0));
  soft += (red + cyan * (1.0 - red.a)) * (1.0 - soft.a);
  // the grain
  float g = hash(floor(film * 0.85) + uFrame * 3.1);
  vec4 tube = soft * (1.0 - 0.03 * uGrain + 0.06 * uGrain * g);
  tube.a = clamp(tube.a, 0.0, 1.0);
  tube.rgb = min(tube.rgb, vec3(tube.a));
  // the scan lines: every 6 film pixels a band cut into the letters, the
  // page showing through it (premultiplied, so this is see-through, not dark)
  float p = film.y / 6.0;
  float w = fwidth(p);
  float f = fract(p);
  float dark = smoothstep(0.6 - w, 0.6 + w, f) - smoothstep(1.0 - w, 1.0 + w, f);
  tube *= mix(1.0, 1.0 - 0.32 * uScan, clamp(dark, 0.0, 1.0));
  // and the page through all of them, a little
  tube *= 1.0 - 0.14 * uSee;
  // the neon's flicker, its letters dimming a little
  tube *= 0.85 + 0.15 * uLight;
  // where the light is: the letters turn its colour there, and the page
  // shows through them less
  tube.rgb = mix(tube.rgb, uLit * tube.a, lit);
  tube = min(tube * (1.0 + 0.18 * lit), vec4(1.0));
  tube.rgb = min(tube.rgb, vec3(tube.a));
  // their light, close in and further out (from the mips)
  vec4 near = textureLod(uMap, uv, log2(11.0 * texelsPerFilm)) * 0.14 * uGlowK;
  vec4 glow = (near + far * (1.0 - near.a)) * uLight * uLight;
  if (lit > 0.002) {
    float halo = textureLod(uMap, uv, log2(16.0 * texelsPerFilm)).a * 0.5 * lit;
    glow = vec4(uLit, 1.0) * halo + glow * (1.0 - halo);
  }
  if (uEdge > 0.5) {
    // the light thins out before the edge of the name's room (brandWords.ts)
    vec2 inside = min(vUv, 1.0 - vUv) * uSize;
    glow *= smoothstep(0.0, uPad * 0.85, min(inside.x, inside.y));
  }
  outColor = tube + glow * (1.0 - tube.a);
}
`

/** One word's letters and where its strip goes (CSS px, y up). */
export interface Piece {
  canvas: HTMLCanvasElement
  /** the strip's points, about its anchor, and their UVs */
  positions: number[]
  uvs: number[]
  index: number[]
  anchor: { x: number; y: number }
  turn: number
  /** texels a film (CSS) pixel, across and up */
  film: [number, number]
  /** whether its light thins out before the edge of its room (the cloud's
   *  and art's), and how much room that is (texels) */
  edge: boolean
  pad?: number
}

export interface SignRender {
  words: string[]
  colors: string[]
  /** the band's height (CSS px): how tall the letters stand */
  band: number
  /** each word a little off the curve, tilted and sized its own way (LOOSE) */
  loose: boolean
  /** how much of a rainbow it's strung on: 0 a straight line, 1 the most the site's arch bends */
  arch: number
  /** the letters' film frame (the site's: 5, just landed) */
  frame: number
  /** seconds it holds before it pops: the site's sign never pops (3600) */
  hold: number
}

export interface CloudRender {
  lines: string[]
  colors: string[]
  /** the letters' height (CSS px), both lines together */
  height: number
  /** tilt (degrees) */
  tilt: number
  frame: number
  /** seconds it holds before it pops: the site's names never pop (3600) */
  hold: number
}

export interface TubeOutput {
  look: TubeLook
  /** the tube's own frame: its fuzz and grain, new every 1/24 s on the site
   *  (0 is what it holds still at, for reduced motion) */
  tick: number
  light: TubeLight
  scale: number
  background: 'transparent' | 'white' | 'dark'
}

/** A sign word splatted as src/three/signLayout.ts `signWords` splats one (any word). */
export function signWord(word: string, colors: string[], i: number, seconds = SPLAT_AT, hold = 3600): SignWord {
  const measure = document.createElement('canvas').getContext('2d')!
  measure.font = `900 100px ${FONT}`
  const room = measure.measureText(word).width * 1.25
  const width = Math.ceil(room + PAD_PX * 2)
  const height = BAND_PX + PAD_PX * 2
  const splat = new StretchSplat(
    [{ word, center: { x: width / 2, y: height / 2 }, room: { width: room, height: BAND_PX * 1.4 } }],
    width,
    height,
    { colors, hold, scale: 1 },
  )
  return { canvas: splat.letters(seconds), room, loose: LOOSE[i % LOOSE.length], ink: null }
}

/** The sign's words strung on an arch (or a straight line), as the desktop
 *  arch in signLayout.ts `layoutSign` strings them: the words and the gaps
 *  between them along a circle, each a little off it. */
function signPieces(r: SignRender): Piece[] {
  const words = r.words.map((w, i) => {
    const art = signWord(w, r.colors, i, secondsAt(r.frame), r.hold)
    if (!r.loose) art.loose = [0, 0, 1]
    return art
  })
  return stripPieces(words, archOf(words, r.band, r.arch))
}

/** The words along one arch, the desktop sign's way (signLayout.ts
 *  `layoutSign`): each word and the gap after it laid along a circle, each a
 *  little off it by its own `loose`. `arch` 0 is a straight line, 1 the most
 *  the site's arch ever spans (pi - 0.4: its ends never lower than 0.2). */
export function archOf(words: SignWord[], band: number, arch: number): Bent[] {
  const units = words.reduce((sum, w, k) => sum + w.room / BAND_PX + (k < words.length - 1 ? GAPS[k % GAPS.length] : 0), 0)
  const total = units * band
  const span = Math.max(arch, 0) * (Math.PI - 0.4)
  const radius = span > 1e-3 ? total / span : total * 1e4
  const center = { x: 0, y: -radius }
  let along = 0
  return words.map((w, i) => {
    const [out, tilt, size] = w.loose
    const mid = along + (w.room * band) / BAND_PX / 2
    along += (w.room * band) / BAND_PX + (i < words.length - 1 ? GAPS[i % GAPS.length] : 0) * band
    const angle = Math.PI / 2 + total / radius / 2 - mid / radius
    return { i, tilt, center, radius: radius + out * band, angle, facing: 1, len: (w.room * band * size) / BAND_PX, band, stand: 1 }
  })
}

/** Each word's strip bent round its curve (signLayout.ts `stripOf`, built
 *  into a mesh as RainbowSign.ts `bend` does), in CSS px. */
export function stripPieces(words: SignWord[], bent: Bent[], pxPerUnit = 1): Piece[] {
  return bent.map((b) => {
    const w = words[b.i]
    const segments = 24
    const { anchor, turn, points } = stripOf(b, words, segments)
    const positions: number[] = []
    const uvs: number[] = []
    const index: number[] = []
    for (let j = 0; j <= segments; j++) {
      const u = j / segments
      for (let v = 0; v <= 1; v++) {
        const p = points[j * 2 + v]
        positions.push(p.x * pxPerUnit, p.y * pxPerUnit)
        uvs.push(u, v)
      }
      if (j < segments) {
        const k = j * 2
        index.push(k, k + 2, k + 1, k + 1, k + 2, k + 3)
      }
    }
    // RainbowSign.ts filmFor: a film pixel a CSS pixel, along and across
    const size = w.loose[2]
    return {
      canvas: w.canvas,
      positions,
      uvs,
      index,
      anchor: { x: anchor.x * pxPerUnit, y: anchor.y * pxPerUnit },
      turn,
      film: [w.room / Math.max(b.len * pxPerUnit, 1), BAND_PX / Math.max(b.band * size * b.stand * pxPerUnit, 1)] as [number, number],
      edge: false,
    }
  })
}

/** A brand's name splatted and cut down as src/three/nameCloud.ts `cutName` does it. */
export function cloudPieces(r: CloudRender): Piece[] {
  const cut = cutNameAt(r.lines, r.colors, secondsAt(r.frame), r.hold)
  const [, , , inkH] = cut.ink
  const m = r.height / inkH
  const [pl, pr, pb, pt] = cut.pad
  const w = cut.ink[2] * m
  const h = r.height
  // brandWords.ts arrange: the letters and the room round them for their light
  const x0 = -w / 2 - pl * m
  const x1 = w / 2 + pr * m
  const y0 = -h / 2 - pb * m
  const y1 = h / 2 + pt * m
  return [{
    canvas: cut.cut,
    positions: [x0, y0, x1, y0, x1, y1, x0, y1],
    uvs: [0, 0, 1, 0, 1, 1, 0, 1],
    index: [0, 1, 2, 0, 2, 3],
    anchor: { x: 0, y: 0 },
    turn: r.tilt * DEG,
    film: [inkH / Math.max(h, 1), inkH / Math.max(h, 1)],
    edge: true,
  }]
}

/** Any art (a layer Figma drew: an SVG, a vector, a frame, a text layer)
 *  through the tube, in place of a splat's letters. */
export interface ArtRender {
  /** the layer as Figma exported it (straight alpha) */
  art: CanvasImageSource & { width: number; height: number }
  /** how tall it's drawn (CSS px, Figma points) */
  height: number
  /** one flat colour in place of its own, or null to keep its own */
  tint: string | null
  /** tilt (degrees) */
  tilt: number
}

/** room round the art for its light, in film px: as much as the sign gives
 *  its words (signLayout.ts PAD_PX, 70 of a 320 band at 135 CSS px, ~30) */
const ART_PAD = 30

/** The art on a canvas with room round it for its light, as the cloud cuts
 *  a name (nameCloud.ts `cutName`), and its quad. */
export function artPieces(r: ArtRender): Piece[] {
  const tpf = r.art.height / Math.max(r.height, 1)
  const pad = Math.ceil(ART_PAD * tpf)
  const canvas = document.createElement('canvas')
  canvas.width = r.art.width + pad * 2
  canvas.height = r.art.height + pad * 2
  const ctx = canvas.getContext('2d')!
  ctx.drawImage(r.art, pad, pad)
  if (r.tint) {
    ctx.globalCompositeOperation = 'source-in'
    ctx.fillStyle = r.tint
    ctx.fillRect(0, 0, canvas.width, canvas.height)
    ctx.globalCompositeOperation = 'source-over'
  }
  const w = canvas.width / tpf
  const h = canvas.height / tpf
  return [{
    canvas,
    positions: [-w / 2, -h / 2, w / 2, -h / 2, w / 2, h / 2, -w / 2, h / 2],
    uvs: [0, 0, 1, 0, 1, 1, 0, 1],
    index: [0, 1, 2, 0, 2, 3],
    anchor: { x: 0, y: 0 },
    turn: r.tilt * DEG,
    film: [tpf, tpf],
    edge: true,
    pad,
  }]
}

/** Texels a film px the tube wants under it: about what the site's sign and
 *  cloud have (2.37 and ~2.5), so the art's edges are as soft as theirs. */
export const ART_TEXELS = 2.4

/** src/three/nameCloud.ts `cutName`, copied with its splat's moment and
 *  hold as parameters (the site only ever draws the just-landed frame and
 *  never pops a name). At SPLAT_AT and 3600 it cuts exactly what cutName
 *  does: dev/compare.html checks it against the site's, pixel for pixel. */
export function cutNameAt(lines: string[], colors: string[], seconds = SPLAT_AT, hold = 3600) {
  const { scratch, sctx, sw, sh } = scratchFor()
  const two = lines.length > 1
  const splat = new StretchSplat(
    lines.map((word, k) => ({
      word,
      center: { x: sw / 2, y: CLOUD_PAD + (two ? CELL_H * (k === 0 ? 0.31 : 0.69) : CELL_H / 2) },
      room: { width: CELL_W * 0.78, height: CELL_H * (two ? 0.4 : 0.7) },
    })),
    sw,
    sh,
    { colors, hold, scale: 1 },
  )
  sctx.clearRect(0, 0, sw, sh)
  sctx.drawImage(splat.letters(seconds), 0, 0)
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
  const qx0 = Math.max(0, x0 - CLOUD_PAD)
  const qy0 = Math.max(0, y0 - CLOUD_PAD)
  const qx1 = Math.min(sw, x1 + CLOUD_PAD)
  const qy1 = Math.min(sh, y1 + CLOUD_PAD)
  const cut = document.createElement('canvas')
  cut.width = qx1 - qx0
  cut.height = qy1 - qy0
  cut.getContext('2d')!.drawImage(scratch, qx0, qy0, cut.width, cut.height, 0, 0, cut.width, cut.height)
  return {
    cut,
    ink: [x0 - qx0, y0 - qy0, x1 - x0, y1 - y0] as [number, number, number, number],
    pad: [x0 - qx0, qx1 - x1, qy1 - y1, y0 - qy0] as [number, number, number, number],
    lines: lines.length,
  }
}

/** The tube's light reach (RainbowSign.ts: the band; brandWords.ts: a line's height). */
function reachFor(kind: 'sign' | 'cloud' | 'art', r: SignRender | CloudRender | ArtRender) {
  if (kind === 'sign') return (r as SignRender).band * HOVER_REACH
  // a round about a third of the art, as the site's lights a letter or two of a word
  if (kind === 'art') return Math.min((r as ArtRender).height, 140) * 0.45 * HOVER_REACH
  return ((r as CloudRender).height / Math.max((r as CloudRender).lines.length, 1)) * HOVER_REACH
}

/** Bounds of the pieces' strips, CSS px. */
function boundsOf(pieces: Piece[]) {
  const box = { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity }
  for (const p of pieces) {
    const c = Math.cos(p.turn)
    const s = Math.sin(p.turn)
    for (let k = 0; k < p.positions.length; k += 2) {
      const x = p.anchor.x + p.positions[k] * c - p.positions[k + 1] * s
      const y = p.anchor.y + p.positions[k] * s + p.positions[k + 1] * c
      box.x0 = Math.min(box.x0, x)
      box.x1 = Math.max(box.x1, x)
      box.y0 = Math.min(box.y0, y)
      box.y1 = Math.max(box.y1, y)
    }
  }
  return box
}

/** The words on their tube: a canvas round them, `scale` device px a CSS px. */
export function renderTube(kind: 'sign' | 'cloud' | 'art', r: SignRender | CloudRender | ArtRender, out: TubeOutput): HTMLCanvasElement {
  const pieces = kind === 'sign' ? signPieces(r as SignRender) : kind === 'cloud' ? cloudPieces(r as CloudRender) : artPieces(r as ArtRender)
  return renderPieces(pieces, reachFor(kind, r), out)
}

/** Pieces on the tube, onto a canvas `view` (CSS px, y up) or round them. */
export function renderPieces(pieces: Piece[], reach: number, out: TubeOutput, view?: { x0: number; y0: number; x1: number; y1: number }): HTMLCanvasElement {
  const box = view ?? boundsOf(pieces)
  // a view is given exactly; the pieces' own bounds round out
  const cssW = view ? Math.round(box.x1 - box.x0) : Math.ceil(box.x1 - box.x0)
  const cssH = view ? Math.round(box.y1 - box.y0) : Math.ceil(box.y1 - box.y0)
  const width = Math.max(8, Math.round(cssW * out.scale))
  const height = Math.max(8, Math.round(cssH * out.scale))
  const mid = { x: (box.x0 + box.x1) / 2, y: (box.y0 + box.y1) / 2 }

  const g = getGl()
  const { gl } = g
  const bg: [number, number, number, number] = out.background === 'white' ? [1, 1, 1, 1] : out.background === 'dark' ? [0.043, 0.047, 0.05, 1] : [0, 0, 0, 0]
  begin(g, width, height, bg)
  gl.enable(gl.BLEND)
  // premultiplied, as three.js blends a premultipliedAlpha material
  gl.blendFuncSeparate(gl.ONE, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA)
  const p = program(g, VERTEX, FRAGMENT)
  gl.useProgram(p)
  const u = uniforms(gl, p)
  const look = out.look
  // the light: somewhere along the words
  const lightAt = { x: box.x0 + (box.x1 - box.x0) * out.light.at, y: mid.y + (out.light.rise * reach) / HOVER_REACH }
  for (const piece of pieces) {
    // three.js CanvasTexture, premultiplyAlpha, mipmapped, anisotropy (sign 8, cloud 4)
    const tex = canvasTexture(g, piece.canvas, { premultiply: true, anisotropy: piece.edge ? 4 : 8 })
    const m = mesh(g, piece.positions, piece.uvs, piece.index)
    u.tex('uMap', 0, tex)
    u.f('uOrigin', piece.anchor.x - mid.x, piece.anchor.y - mid.y)
    u.f('uView', width / out.scale, height / out.scale)
    u.f('uTurn', piece.turn)
    u.f('uSize', piece.canvas.width, piece.canvas.height)
    u.f('uFilm', piece.film[0], piece.film[1])
    u.f('uFrame', out.tick)
    u.f('uLight', look.neon)
    u.f('uCursor', lightAt.x - mid.x, lightAt.y - mid.y, out.light.on ? 1 : 0)
    u.f('uReach', reach)
    u.f('uLit', ...hexToRgb(out.light.color))
    u.f('uEdge', piece.edge ? 1 : 0)
    u.f('uPad', piece.pad ?? CLOUD_PAD)
    u.f('uJitter', look.jitter)
    u.f('uFringe', look.fringe)
    u.f('uGlowK', look.glow)
    u.f('uScan', look.scan)
    u.f('uGrain', look.grain)
    u.f('uSee', look.see)
    m.draw()
    m.dispose()
    gl.deleteTexture(tex)
  }
  gl.disable(gl.BLEND)
  return snapshot(g)
}

/** nameCloud.ts's tilt for the `i`th brand (degrees) */
export const brandTilt = (i: number) => nameTilt(i) / DEG
