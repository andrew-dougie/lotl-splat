/**
 * Which face the splat gets here. The site sets every splat in its plain
 * system font at weight 900 (StretchSplat.ts FONT): on a Mac that's SF Pro,
 * and 900 is SF Pro Black. A plugin's panel is a web page inside Figma, so it
 * gets whatever that machine's system font is; this says which, so a
 * fallback is never mistaken for the real thing.
 */

/** StretchSplat.ts FONT, in order */
const STACK: { css: string; name: string }[] = [
  { css: '-apple-system', name: 'SF Pro (the system font)' },
  { css: 'BlinkMacSystemFont', name: 'SF Pro (the system font)' },
  { css: '"SF Pro Display"', name: 'SF Pro Display' },
  { css: '"Segoe UI"', name: 'Segoe UI' },
  { css: 'Roboto', name: 'Roboto' },
  { css: '"Helvetica Neue"', name: 'Helvetica Neue' },
  { css: 'Arial', name: 'Arial' },
]

export interface FontStatus {
  /** the face the splat is drawn in */
  name: string
  /** whether it's the site's: SF Pro, with a real Black */
  sf: boolean
  black: boolean
}

const SAMPLE = 'SOME APPS BY ANDREW WHITE ‘E’ 0123'

export function detectFont(): FontStatus {
  const ctx = document.createElement('canvas').getContext('2d')!
  const width = (font: string) => {
    ctx.font = font
    return ctx.measureText(SAMPLE).width
  }
  let found = STACK[STACK.length - 1]
  for (const face of STACK) {
    // available if it isn't the fallback it's paired with, against two of them
    const a = width(`900 100px ${face.css}, monospace`) !== width('900 100px monospace')
    const b = width(`900 100px ${face.css}, serif`) !== width('900 100px serif')
    if (a && b) {
      found = face
      break
    }
  }
  // a real Black is wider than the Bold; a face with no Black draws its Bold
  const black = width(`900 100px ${found.css}`) > width(`700 100px ${found.css}`) * 1.01
  const sf = found.css === '-apple-system' || found.css === 'BlinkMacSystemFont' || found.css === '"SF Pro Display"'
  return { name: found.name, sf, black }
}
