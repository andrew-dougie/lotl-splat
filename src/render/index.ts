/**
 * A set of settings drawn: the words on their tube, then the lab's pixel
 * pass if asked for, then cut down to what's lit if the background is
 * clear. Figma takes images up to 4096 px a side, so a render that would be
 * bigger is drawn again at a lower scale.
 */

import { colorsOf, linesOf, tubeLookOf, type Settings } from '../settings'
import { brandTilt, renderTube } from './tube'
import { renderPixel } from './pixel'
import { schemeById } from './schemes'

export const FIGMA_MAX = 4096

export interface Rendered {
  canvas: HTMLCanvasElement
  /** device px a CSS px (a Figma point) */
  scale: number
  /** the scale asked for, if the render had to come down from it */
  cappedFrom: number | null
  ms: number
}

/** The layer Figma last exported for the art look: its pixels, how tall it
 *  is (points) and how many pixels a point they were drawn at. */
export const art: { id: string | null; image: ImageBitmap | null; height: number; width: number; texels: number } = {
  id: null,
  image: null,
  height: 0,
  width: 0,
  texels: 0,
}

/** How tall the art is drawn (points): as set, or its own. */
export const artHeight = (s: Settings) => s.art.height ?? art.height

/** The cloud's tilt: as set, or the brand's own in the site's cloud. */
export function tiltOf(s: Settings) {
  if (s.tilt !== null) return s.tilt
  const scheme = schemeById(s.scheme)
  return scheme?.index !== undefined ? brandTilt(scheme.index) : 0
}

function draw(s: Settings, scale: number): HTMLCanvasElement {
  const { colors, lit } = colorsOf(s)
  const out = {
    look: tubeLookOf(s),
    tick: s.tick,
    light: { on: s.light.on, at: s.light.at, rise: s.light.rise, color: s.light.color ?? lit },
    scale,
    background: s.background,
  }
  if (s.look === 'art') {
    if (!art.image) throw new Error('Select a layer (an SVG, a vector, a frame, a logo, some text) to put it through the tube.')
    return renderTube('art', { art: art.image, height: artHeight(s), tint: s.art.own ? null : colors[0], tilt: s.art.tilt }, out)
  }
  if (s.look === 'sign') {
    return renderTube('sign', { words: linesOf(s), colors, band: s.band, loose: s.loose, arch: s.arch, frame: s.frame, hold: s.hold }, out)
  }
  return renderTube('cloud', { lines: linesOf(s), colors, height: s.height, tilt: tiltOf(s), frame: s.frame, hold: s.hold }, out)
}

export function render(s: Settings, scale = s.scale): Rendered {
  const t0 = performance.now()
  if (s.look !== 'art' && !linesOf(s).length) throw new Error('Type a word or two, or select a text layer.')
  let canvas = draw(s, scale)
  let cappedFrom: number | null = null
  const most = Math.max(canvas.width, canvas.height)
  if (most > FIGMA_MAX) {
    cappedFrom = scale
    scale = Math.floor(((scale * FIGMA_MAX) / most) * 100) / 100
    canvas = draw(s, scale)
  }
  if (s.pixel.on) canvas = renderPixel(canvas, s.pixel, scale)
  if (s.trim && s.background === 'transparent') canvas = trim(canvas, Math.round(2 * scale))
  return { canvas, scale, cappedFrom, ms: performance.now() - t0 }
}

/** The canvas cut down to what isn't clear, and `margin` px round it. */
export function trim(source: HTMLCanvasElement, margin: number): HTMLCanvasElement {
  const { width, height } = source
  const data = source.getContext('2d')!.getImageData(0, 0, width, height).data
  let x0 = width
  let y0 = height
  let x1 = -1
  let y1 = -1
  for (let y = 0; y < height; y++) {
    const row = y * width * 4
    for (let x = 0; x < width; x++) {
      if (data[row + x * 4 + 3] > 0) {
        if (x < x0) x0 = x
        if (x > x1) x1 = x
        if (y < y0) y0 = y
        if (y > y1) y1 = y
      }
    }
  }
  if (x1 < 0) return source
  x0 = Math.max(0, x0 - margin)
  y0 = Math.max(0, y0 - margin)
  x1 = Math.min(width - 1, x1 + margin)
  y1 = Math.min(height - 1, y1 + margin)
  const out = document.createElement('canvas')
  out.width = x1 - x0 + 1
  out.height = y1 - y0 + 1
  out.getContext('2d')!.drawImage(source, x0, y0, out.width, out.height, 0, 0, out.width, out.height)
  return out
}

/** The canvas as PNG bytes, for figma.createImage. */
export async function pngOf(canvas: HTMLCanvasElement): Promise<Uint8Array> {
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'))
  if (!blob) throw new Error('The render could not be saved as a PNG.')
  return new Uint8Array(await blob.arrayBuffer())
}
