/**
 * The site's colour schemes for a splat: two colours by turns, the second
 * a fifth of the way to black, so neighbouring letters stay apart where they
 * touch; and the colour the light brings up in them.
 *
 * - The Best Friends red and green: src/three/brandSchemes.ts (imported).
 * - The rainbow sign's brown and its amber light: src/three/RainbowSign.ts
 *   COLOR and LIT (copied: that module brings three.js with it).
 * - Each brand's colour and its second colour: src/data/brands.json, as
 *   src/three/brandWords.ts sets each name (build.mjs takes just those fields).
 */

import { BRAND_SCHEMES } from '../site/brandSchemes'
import brands from '../site/brands.json'
import { shade } from './color'

/** RainbowSign.ts: the letters' colour, and the light the mouse brings up in them */
export const SIGN_COLOR = '#be7342'
export const SIGN_LIT = '#ffb200'

export interface Scheme {
  id: string
  label: string
  group: 'Best Friends' | 'Rainbow sign' | 'Brands' | 'Custom'
  colors: [string, string]
  lit: string
  /** a brand's name as the cloud splats it, and its place in the cloud (for its tilt) */
  lines?: string[]
  index?: number
}

export const SCHEMES: Scheme[] = [
  { id: 'sign', label: 'The sign\u2019s brown', group: 'Rainbow sign', colors: [SIGN_COLOR, shade(SIGN_COLOR)], lit: SIGN_LIT },
  ...brands.map((b, index): Scheme => ({
    id: `brand:${b.id}`,
    label: b.name,
    group: 'Brands',
    colors: [b.color, shade(b.color)],
    lit: b.color2 ?? '#ffffff',
    lines: b.splat,
    index,
  })),
  { id: 'bf-green', label: 'Best Friends green', group: 'Best Friends', colors: BRAND_SCHEMES.green as [string, string], lit: SIGN_LIT },
  { id: 'bf-red', label: 'Best Friends red', group: 'Best Friends', colors: BRAND_SCHEMES.red as [string, string], lit: SIGN_LIT },
]

export const schemeById = (id: string) => SCHEMES.find((s) => s.id === id)
