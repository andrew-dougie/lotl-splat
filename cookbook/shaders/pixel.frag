#version 300 es
// LOTL Splat, the lab's chunky-pixel pass (Lil Miner's Ruin's
// "warm-facets-v1"), ported from labofthelost.com's PixelPresentation.ts.
// This file is what the plugin runs (src/render/pixel.ts imports it).
// See COOKBOOK.md.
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
  float vig = 1. - smoothstep(0.22, 0.72, length(q * vec2(0.93, 1.)));
  c *= mix(mix(1., 0.56, uVignette), 1., vig);
  vec3 o = sRGBTransferOETF(vec4(c, 1.)).rgb;
  // quantize AFTER the sRGB encode: in linear the dark tones band differently
  o = floor(max(o, vec3(0.)) * uSteps + d * uDither) / uSteps;
  float line = step(2., mod(gl_FragCoord.y / uDpr, 3.));
  o = mix(o, vec3(.043, .063, .094), line * 0.08 * uScan);
  outColor = vec4(o * src.a, src.a);
}
