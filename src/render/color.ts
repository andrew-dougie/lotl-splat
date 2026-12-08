/**
 * Colour helpers, ported from three.js so the plugin needn't ship it.
 *
 * `shade` is the site's "a fifth of the way to black" for a splat's second,
 * neighbouring letters, exactly as src/three/RainbowSign.ts and
 * src/three/brandWords.ts compute it:
 *
 *   `#${new THREE.Color(hex).multiplyScalar(0.8).getHexString()}`
 *
 * three.js reads the hex as sRGB, works in linear, and writes sRGB back, so
 * the 0.8 is in LINEAR light (#be7342 -> #ac683b). The Best Friends red and
 * green in src/three/brandSchemes.ts were written by hand at 0.8 in sRGB
 * (#ff0000 -> #cc0000); those are taken as written.
 */

/** three.js ColorManagement's SRGBToLinear */
export const srgbToLinear = (c: number) => (c < 0.04045 ? c * 0.0773993808 : Math.pow(c * 0.9478672986 + 0.0521327014, 2.4))
/** three.js ColorManagement's LinearToSRGB */
export const linearToSrgb = (c: number) => (c < 0.0031308 ? c * 12.92 : 1.055 * Math.pow(c, 0.41666) - 0.055)

/** '#rrggbb' to 0..1 sRGB channels */
export function hexToRgb(hex: string): [number, number, number] {
  const n = parseInt(hex.replace('#', '').slice(0, 6), 16)
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255]
}

/** 0..1 sRGB channels to '#rrggbb', rounded as three.js's getHex does */
export function rgbToHex([r, g, b]: [number, number, number]) {
  const byte = (c: number) => Math.round(Math.min(Math.max(c * 255, 0), 255))
  return `#${((byte(r) << 16) | (byte(g) << 8) | byte(b)).toString(16).padStart(6, '0')}`
}

/** `hex` a fifth of the way to black, in linear light (three.js's Color) */
export function shade(hex: string) {
  const [r, g, b] = hexToRgb(hex).map((c) => linearToSrgb(srgbToLinear(c) * 0.8)) as [number, number, number]
  return rgbToHex([r, g, b])
}

/** whether a string is a '#rrggbb' colour */
export const isHex = (s: string) => /^#[0-9a-f]{6}$/i.test(s.trim())
