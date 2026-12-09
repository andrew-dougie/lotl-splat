/**
 * Everything the panel can set, the site's values for each place the site
 * sets words on the page in the stretched-word splat (the presets), and how
 * a set of settings becomes a render.
 *
 * Both places wear the same neon tube with its scan lines built in: the
 * rainbow sign over the hero's set (src/three/RainbowSign.ts) and the brand
 * name cloud round Andrew (src/three/brandWords.ts).
 */

import { TUBE_SITE, type TubeLook } from './render/tube'
import { PIXEL_LAB, type PixelLook } from './render/pixel'
import { schemeById, SIGN_LIT } from './render/schemes'
import { shade } from './render/color'

export type Look = 'sign' | 'cloud' | 'art'

export interface Settings {
  v: 2
  look: Look
  /** the words: the sign a word each, the cloud a line each (one or two) */
  text: string
  scheme: string
  custom: { a: string; b: string; auto: boolean; lit: string }
  /** the letters' film frame (24 a second) and how long they hold before they pop (seconds) */
  frame: number
  hold: number
  /** the tube's own frame: its fuzz and grain */
  tick: number
  /** each effect on or off; strengths are in `tube` (1 the site's) */
  off: Record<string, boolean>
  tube: TubeLook
  light: { on: boolean; at: number; rise: number; color: string | null }
  background: 'transparent' | 'white' | 'dark'
  /** sign: the letters' band (CSS px), the arch, each word hung loose */
  band: number
  arch: number
  loose: boolean
  /** cloud: the letters' height (CSS px, both lines) and tilt (degrees; null the brand's own) */
  height: number
  tilt: number | null
  /** art: the layer put through the tube (its id and name, to find it
   *  again), how tall it's drawn (null its own size), whether it keeps its
   *  own colours or takes the scheme's, and its tilt (degrees) */
  art: { id: string | null; name: string | null; height: number | null; own: boolean; tilt: number }
  pixel: PixelLook
  scale: number
  trim: boolean
}

/** The site at a 1440 x 900 desktop, measured with its own tvFraming and
 *  layoutSign: the sign's letters 135 CSS px tall on an arch about 0.36 of
 *  the most it bends; a brand name about 96 px tall. */
export const SITE_SIZES = { signBand: 135, signArch: 0.36, cloudHeight: 96 }

const base = (): Omit<Settings, 'look' | 'text' | 'scheme'> => ({
  v: 2,
  custom: { a: '#be7342', b: shade('#be7342'), auto: true, lit: SIGN_LIT },
  frame: 5,
  hold: 3600,
  tick: 0,
  off: {},
  tube: { ...TUBE_SITE },
  light: { on: false, at: 0.3, rise: 0, color: null },
  background: 'transparent',
  band: SITE_SIZES.signBand,
  arch: SITE_SIZES.signArch,
  loose: true,
  height: SITE_SIZES.cloudHeight,
  tilt: null,
  art: { id: null, name: null, height: null, own: true, tilt: 0 },
  pixel: { ...PIXEL_LAB },
  scale: 2,
  trim: true,
})

export const PRESETS: Record<Look, { label: string; hint: string; make: () => Settings }> = {
  sign: {
    label: 'Rainbow sign',
    hint: 'The words hung over the hero’s set: each its own splat on the neon tube, strung on an arch.',
    make: () => ({ ...base(), look: 'sign', text: 'SOME APPS BY ANDREW WHITE', scheme: 'sign' }),
  },
  cloud: {
    label: 'Brand cloud',
    hint: 'A brand’s name as it floats round Andrew: one or two lines locked together, in the brand’s colour.',
    make: () => ({ ...base(), look: 'cloud', text: 'BEST\nFRIENDS', scheme: 'brand:bestfriends' }),
  },
  art: {
    label: 'Your art',
    hint: 'Any layer you select (an SVG, a vector, a frame, a logo, a text layer in its own font) through the same tube.',
    make: () => ({ ...base(), look: 'art', text: '', scheme: 'sign' }),
  },
}

/** The splat's two colours and its light's. */
export function colorsOf(s: Settings): { colors: [string, string]; lit: string } {
  if (s.scheme === 'custom') {
    return { colors: [s.custom.a, s.custom.auto ? shade(s.custom.a) : s.custom.b], lit: s.custom.lit }
  }
  const scheme = schemeById(s.scheme) ?? schemeById('sign')!
  return { colors: scheme.colors, lit: scheme.lit }
}

/** The words: the sign a word each (a dozen at most), the cloud a line each (two at most). */
export function linesOf(s: Settings): string[] {
  const raw = s.text.replace(/\u2028|\r/g, '\n')
  if (s.look === 'sign') return raw.split(/\s+/).filter(Boolean).slice(0, 12)
  return raw.split('\n').map((l) => l.trim()).filter(Boolean).slice(0, 2)
}

/** an effect's strength: 0 when it's off */
const k = (s: Settings, id: string, value: number) => (s.off[id] ? 0 : value)

export function tubeLookOf(s: Settings): TubeLook {
  const t = s.tube
  return {
    jitter: k(s, 'jitter', t.jitter),
    fringe: k(s, 'fringe', t.fringe),
    glow: k(s, 'glow', t.glow),
    scan: k(s, 'scan', t.scan),
    grain: k(s, 'grain', t.grain),
    see: k(s, 'see', t.see),
    neon: t.neon,
  }
}

/** A name for the frame it goes in. */
export function nameOf(s: Settings) {
  if (s.look === 'art') return `Splat \u00b7 ${s.art.name ?? 'art'}`
  const words = linesOf(s).join(s.look === 'sign' ? ' ' : ' / ')
  return `Splat · ${words || 'empty'}`
}

/** Settings read back from storage or a splat, filled out with today's defaults. */
export function revive(json: string | null): Settings | null {
  if (!json) return null
  try {
    const saved = JSON.parse(json) as Partial<Settings>
    if (saved.v !== 2 || !saved.look || !(saved.look in PRESETS)) return null
    const d = PRESETS[saved.look].make()
    return {
      ...d,
      ...saved,
      custom: { ...d.custom, ...saved.custom },
      off: { ...saved.off },
      tube: { ...d.tube, ...saved.tube },
      light: { ...d.light, ...saved.light },
      art: { ...d.art, ...saved.art },
      pixel: { ...d.pixel, ...saved.pixel },
    } as Settings
  } catch {
    return null
  }
}
