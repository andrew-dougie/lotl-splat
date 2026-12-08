/**
 * The lab's chunky-pixel presentation (Lil Miner's Ruin's "warm-facets-v1"),
 * ported from src/three/PixelPresentation.ts: the picture made small and
 * enlarged with nearest pixels, darkened at the edges with an elliptical
 * vignette, each sRGB channel quantized into 48 steps round a static
 * ordered pattern, and faint scan lines every 3 CSS px.
 *
 * On labofthelost.com this pass is the standalone lab's: the hero (its set,
 * its sign, the splat on its glass) and the brand cloud are never pixelated
 * (LabScene.ts turns it off when the lab plays on the TV). So it's off here
 * unless asked for.
 */

import { begin, canvasTexture, fullQuad, getGl, IDENTITY, program, QUAD_VERTEX, snapshot, uniforms } from './gl'

/** PixelPresentation.ts PIXEL_PROFILE */
export const PIXEL_PROFILE = {
  channelSteps: 48,
  ditherStrength: 0.22,
  vignetteInner: 0.22,
  vignetteOuter: 0.72,
  vignetteMinimum: 0.56,
  vignetteAspect: 0.93,
  scanlineOpacity: 0.08,
} as const

export interface PixelLook {
  on: boolean
  /** a buffer pixel, in CSS px (the lab: about 1.4 to 2.1; its lettering, half that) */
  size: number
  /** steps per channel (the lab's 48) */
  steps: number
  /** the ordered pattern's strength (the lab's 0.22) */
  dither: number
  /** the elliptical vignette, 1 the lab's, 0 none */
  vignette: number
  /** the dark line every 3 CSS px, 1 the lab's 8% */
  scanlines: number
}

export const PIXEL_LAB: PixelLook = { on: false, size: 2, steps: 48, dither: 0.22, vignette: 1, scanlines: 1 }

const p = PIXEL_PROFILE
const FRAGMENT = /* glsl */ `#version 300 es
precision highp float;
in vec2 vUv;
out vec4 outColor;
uniform sampler2D tScene;
uniform vec2 uBuffer;
uniform float uDpr;
uniform float uSteps;
uniform float uDither;
uniform float uVignette;
uniform float uScan;

// three.js colorspace_pars_fragment
vec4 sRGBTransferEOTF( in vec4 value ) {
  return vec4( mix( pow( value.rgb * 0.9478672986 + vec3( 0.0521327014 ), vec3( 2.4 ) ), value.rgb * 0.0773993808, vec3( lessThanEqual( value.rgb, vec3( 0.04045 ) ) ) ), value.a );
}
vec4 sRGBTransferOETF( in vec4 value ) {
  return vec4( mix( pow( value.rgb, vec3( 0.41666 ) ) * 1.055 - vec3( 0.055 ), value.rgb * 12.92, vec3( lessThanEqual( value.rgb, vec3( 0.0031308 ) ) ) ), value.a );
}

void main() {
  // every effect is evaluated once per BUFFER pixel, so the pattern and
  // the vignette's steps stay as chunky as the scene itself
  vec2 cell = floor(vUv * uBuffer);
  vec2 uv = (cell + .5) / uBuffer;
  vec4 src = texture(tScene, uv); // straight alpha, sRGB, as the canvas had it
  vec3 s = src.rgb;
  vec3 c = sRGBTransferEOTF(vec4(s, 1.)).rgb;
  float d = mod(cell.x + mod(cell.y, 2.) * 2., 4.) / 4. - .375;
  vec2 q = uv - .5;
  float vig = 1. - smoothstep(${p.vignetteInner}, ${p.vignetteOuter}, length(q * vec2(${p.vignetteAspect}, 1.)));
  c *= mix(mix(1., ${p.vignetteMinimum}, uVignette), 1., vig);
  vec3 o = sRGBTransferOETF(vec4(c, 1.)).rgb;
  // quantize AFTER the sRGB encode: in linear the dark tones band differently
  o = floor(max(o, vec3(0.)) * uSteps + d * uDither) / uSteps;
  float line = step(2., mod(gl_FragCoord.y / uDpr, 3.));
  o = mix(o, vec3(.043, .063, .094), line * ${p.scanlineOpacity} * uScan);
  outColor = vec4(o * src.a, src.a);
}
`

/** The picture through the lab's pixel pass, at its own size (`scale` device px a CSS px). */
export function renderPixel(source: HTMLCanvasElement, look: PixelLook, scale: number): HTMLCanvasElement {
  const g = getGl()
  const { gl } = g
  const width = source.width
  const height = source.height
  const cell = Math.max(look.size * scale, 1)
  // the canvas's straight alpha, nearest pixels (it's sampled once a cell)
  const tex = canvasTexture(g, source, { mipmaps: false, nearest: true })
  begin(g, width, height)
  const prog = program(g, QUAD_VERTEX, FRAGMENT)
  gl.useProgram(prog)
  const u = uniforms(gl, prog)
  u.m3('uTransform', IDENTITY)
  u.tex('tScene', 0, tex)
  u.f('uBuffer', Math.max(1, Math.round(width / cell)), Math.max(1, Math.round(height / cell)))
  u.f('uDpr', scale)
  u.f('uSteps', look.steps)
  u.f('uDither', look.dither)
  u.f('uVignette', look.vignette)
  u.f('uScan', look.scanlines)
  const quad = fullQuad(g)
  quad.draw()
  quad.dispose()
  gl.deleteTexture(tex)
  return snapshot(g)
}
