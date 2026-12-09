#version 300 es
// LOTL Splat, the neon tube: the vertex stage. Each word's strip (or a
// name's or art's quad) is drawn in CSS px, y up, about its anchor, turned by
// its tilt; the view's middle is 0, 0. This file is what the plugin runs
// (src/render/tube.ts imports it). See COOKBOOK.md.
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
}
