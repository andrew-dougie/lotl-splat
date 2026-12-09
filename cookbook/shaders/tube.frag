#version 300 es
// LOTL Splat, the neon tube: ported from labofthelost.com's RainbowSign.ts and
// brandWords.ts (the app's BrandStretchTube.swift). This file is what the
// plugin runs (src/render/tube.ts imports it), so it is the reference: every
// constant here is the site's. Strength uniforms are 1 for the site's look.
// See COOKBOOK.md for what each step does and how to port it.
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
