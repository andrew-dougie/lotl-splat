# LOTL Splat

LOTL Splat is a Figma plugin that sets your words the way [labofthelost.com](https://labofthelost.com) sets its own. Each word is drawn as a stretched-word splat, then put on the neon tube the site's words wear, scan lines and all.

![The rainbow sign, drawn by the plugin](docs/sign.webp)

It covers the two places the site uses this look, and anything else you want to put through it:

- **Rainbow sign:** "SOME APPS BY ANDREW WHITE", hung over the hero's TV. Each word is its own splat, strung on an arch.
- **Brand cloud:** the brand names floating round Andrew. A name is one line, or two that lock together, in the brand's own colour.
- **Your art:** any layer you select (an imported SVG, a vector, a logo, a frame, or a text layer in its own font) goes through the same tube.

The plugin draws in its panel and puts the result on your canvas. You get a frame the words' size in points, filled with a 2× image (or 1×, 3× or 4×).

**Want the look in your own project?** It doesn't have to be Figma. [COOKBOOK.md](COOKBOOK.md) shows how to rebuild it in any language or engine, with every constant, the reference shader, a Python version and an SVG filter for plain web pages. Point your coding agent at it:

> Read https://github.com/andrew-dougie/lotl-splat/blob/main/COOKBOOK.md and give our site's headings the LOTL splat look.

## Examples

The site's brand names, each in its own colours and at its own tilt from the cloud:

![The brand cloud's names](docs/brand-names.webp)

Your own words, on the sign in Best Friends red, and as a two-line name in a custom pink:

![Your own words](docs/your-words.webp)

Your art through the same tube: an SVG flask, kept in its own colours, then flattened to Yik Yak's teal with its lime light on it, then with the lab's chunky pixels:

![An SVG through the tube](docs/your-art.webp)

Every part of the tube can be turned up, down or off, starting from the site's settings. You can also draw the letters at another moment of the splat's animation:

![Each effect against the site's](docs/effects.webp)

The panel:

<img src="docs/panel.webp" width="349" alt="The plugin's panel: a preview, the two presets, the words, colour, moment and effects">

## Install it in Figma desktop

1. Build it once. You need Node 18 or newer:

   ```bash
   git clone https://github.com/andrew-dougie/lotl-splat.git
   cd lotl-splat
   npm install
   npm run build
   ```

   This writes `dist/code.js` and `dist/ui.html`. Build again after you pull changes.
2. In Figma desktop, open a design file.
3. Choose **Plugins → Development → Import plugin from manifest…**
4. Pick `manifest.json` in this folder.
5. Run it from **Plugins → Development → LOTL Splat**.

Figma reads the built files each time the plugin runs. To pick up a change, run `npm run build` again, or keep `npm run watch` going, then reopen the plugin.

If you move the folder, import the manifest again from its new place.

## Use it

1. **Choose a preset.** *Rainbow sign* or *Brand cloud* start from the site's own values. *Your art* puts a layer of yours through the same tube.
2. **Give it words, or a layer.**
   - For the sign or the cloud, type the words, or select a text layer and its words come in. The sign takes one word per splat. The cloud takes one line, or two lines that lock together.
   - For *Your art*, select any layer and it comes in. That can be an SVG you've imported or pasted, a vector, a logo, a frame or a text layer. Selecting another layer brings that one in instead.
3. **Choose a colour.** The options are:
   - the sign's brown
   - any brand in the cloud, which brings in its name too
   - the Best Friends red or green
   - your own colours

   As on the site, every other letter is a fifth of the way to black, so neighbouring letters stay apart where they touch.

   *Your art* keeps its own colours unless you untick **Keep its own colours**. Then it's flattened to the colour you chose. Either way, the colour you chose also sets the light's.
4. **Choose a moment** (not for *Your art*, which doesn't splat). *Landed* (frame 5) is what the site shows. *Punch*, *Rumble* and *Pop* are the splat's other moments.
5. **Adjust the effects** (all optional):
   - Turn any effect up, down or off: scan lines, red/cyan fringe, glow, row jitter, grain or see-through. The site's own value is marked *site*. Double-click a slider to put it back.
   - *Neon* sets how bright the tube is.
   - *Fuzz frame* picks which jitter and grain you get.
   - *The roaming light* puts the round of light that roams the site's words wherever you like.
   - *Chunky pixels* adds the standalone lab's pixel pass. The site never puts it on these words, so it starts off.
6. **Set the size and layout.** Choose the letter height, and the sign's arch or the name's tilt. On a 1440 × 900 desktop the site's sign letters are 135 pt tall, on an arch of about 36%. *Your art* comes in at its own size; untick **Its own size** to set its height. You can tilt it too.
7. **Choose the output.** Pick a background:
   - *Clear*, the default. The letters stay a little see-through, as on the site, so over white it's the site's page.
   - *White*
   - *Dark*

   Then pick a scale. With a clear background you can also trim the image to what's lit.
8. **Put it in Figma.**
   - **Insert** puts a new frame beside your selection.
   - **Update selected** redraws a splat you made before, in place.
   - Every splat remembers its settings. Select one and click **Edit it here** to carry on where you left off.

Figma takes images up to 4096 px a side. If a render would be bigger, the plugin lowers the scale and tells you.

### The font

The site sets every splat in your system font at weight 900. On a Mac that's SF Pro Black. The panel is a web page inside Figma, so it gets the same font. The line under the preview tells you which font it found:

- **"SF Pro Black, as the site"**: the letters match the site's.
- **A yellow note**: SF Pro Black isn't available, for example on Windows. The note names the font it's using instead, and the letters won't match the site's.

## How it works

The plugin draws in two steps, the way the site does: first the letters, then the tube.

### 1. The letters

The letters come from the site's own splat code, `StretchSplat`, which is a port of the Best Friends app's stretched word:

- Each line is set in SF Pro Black at weight 900 and stretched tall to fill its room.
- The middle letters are drawn biggest, as if under a lens, and each letter leans out from the middle.
- Two lines lock together along a seam between them: the first stands on it and the second hangs from it.
- Every other letter is a fifth of the way to black.

The splat animates on the film's 24 frames a second. It punches in tall, lands, rumbles harder and harder, then pops. The site freezes it at frame 5, just after it lands.

There are two layouts:

- **Sign:** each word is splatted on its own, the site's `signWords`. The words are strung along an arch with the site's gaps, each a little off the curve with its own tilt and size (`LOOSE`). Each word's strip is bent round its circle by the site's `stripOf`.
- **Cloud:** the name's one or two lines are splatted together and cut down to the letters plus room for their glow, the site's `cutName`. The name gets its brand's tilt from the cloud.

### 2. The tube

The tube is a WebGL2 port of the shader the site's sign and cloud share, from `RainbowSign.ts` and `brandWords.ts`. It works in *film pixels*, and one film pixel is one CSS pixel, as on the site. That keeps the lines as fine on a giant word as on a small one. The tube adds, in order:

- **Row jitter:** each row of the word pushed sideways a film pixel, smooth down the rows and new every frame.
- **Softening:** the letters blurred a touch, sideways.
- **Fringe:** a red fringe 2.5 film pixels one way, at 20%, and a cyan one the other way, at 22%, both under the letters.
- **Grain:** the film's grain, at 6%.
- **Scan lines:** a band cut into the letters every 6 film pixels. It's see-through, not dark, so the page shows through at 68%.
- **See-through:** the whole word lets 14% of the page through.
- **Glow:** the letters' own light, close in and further out, taken from blurred, smaller copies of the letters.
- **The light (optional):** the round of light that turns the letters its colour where it falls.

On top of that, the optional chunky-pixel pass is a port of the lab's: big nearest pixels, 48 steps per channel with an ordered dither, a vignette, and a faint line every 3 pt.

### Your art, in place of the letters

*Your art* skips the letters and puts your layer where the letters would go:

1. Figma's side exports the layer as a PNG with `exportAsync`, so Figma draws it exactly as you see it: fills, strokes, images, effects and text in its own font. It asks for 2.4 px a point, about what the site's letters have, or more if your output scale is finer.
2. The panel pads the image with room for its glow, the way the cloud cuts a name. If you've asked for it, it flattens the image to one colour.
3. The image goes through the same tube as the words.

The art isn't stretched or put under the lens. Those belong to the splat's letters; your layer keeps its shape.

### 3. Into Figma

Figma's side of the plugin (`src/code.ts`) is small:

- It tells the panel what's selected, and exports a layer for *Your art* when the panel asks.
- It turns the panel's PNG into an image fill on a frame sized in points. The image inside is 2× or more.
- It stores each splat's settings on its frame, so you can edit it later.

## How close it is to the site

The plugin draws its letters with copies of the site's own code, in `src/site/` (copied by `npm run sync-site`, below). `dev/compare.html` draws the same words through the site's own renderers, three.js and all, and through the plugin, then compares the two pixel for pixel.

**Against the site's renderers.** These were the results on 2026-12-08, against lotl-web `e84480f`:

| What | Result |
| --- | --- |
| Letters: all 5 sign words and all 15 cloud names | Identical to the site's, byte for byte |
| The rainbow sign through the tube, at 1.25× and 2× | No pixel more than 2/255 from the site's `RainbowSign` |
| Brand names through the tube | 0.4 to 0.8/255 from the site's `BrandWords` on average; at most 0.06% of pixels more than 8/255 apart |

The brand names differ by a hair because the site draws all its names into one shared texture. Its neighbours bleed faintly into the furthest glow; the plugin draws each name on its own.

![The site's RainbowSign against the plugin, with the difference ×4](docs/proof-sign.webp)

**Against the live site.** These are the live page's words (on the dev server, 1440 × 900) beside the plugin's, at the same pixel ratio:

![The live brand cloud against the plugin](docs/proof-live-cloud.webp)

![The live rainbow sign against the plugin](docs/proof-live-sign.webp)

The live sign stands in a 3D room, so it's seen a little from below, and its light roams the words. The plugin draws it flat, with the light wherever you put it.

## Keep it in step with the site

`src/site/` holds four files copied from the site's source. It also holds the brands in the site's name cloud, with only what a splat needs:

| File | From the site |
| --- | --- |
| `StretchSplat.ts` | `src/three/StretchSplat.ts` |
| `brandSchemes.ts` | `src/three/brandSchemes.ts` |
| `signLayout.ts` | `src/three/signLayout.ts` |
| `nameCloud.ts` | `src/three/nameCloud.ts` (its `Brand` type declared locally) |
| `brands.json` | `src/data/brands.json`: id, name, colours and splat lines only |

When the site's splat changes, refresh the copies, rebuild, and check the plugin still matches:

```bash
npm run sync-site -- ../lotl-web/lotl-web    # path to a lotl-web checkout
npm run build
npm run compare -- ../lotl-web/lotl-web      # builds dev/compare.html against that checkout
npm run dev                                  # then open http://localhost:5199/dev/compare.html
```

Some code can't be copied this way, because it comes with three.js. Instead it's ported, with a comment naming its source:

- the tube shader, in `cookbook/shaders/tube.frag` (the plugin imports it, so the cookbook's shader is the one that runs)
- the pixel pass, in `cookbook/shaders/pixel.frag`
- `cutName`, copied so its frame can be set
- the sign's colours

## Work on it

| Command | What it does |
| --- | --- |
| `npm run build` | Builds the plugin into `dist/` |
| `npm run watch` | Rebuilds on every change |
| `npm run typecheck` | Checks the types |
| `npm run dev` | Serves this folder on port 5199 |

`dev/harness.html` runs the built plugin in a browser against a small mock of Figma's API. Its canvas shows the splats you insert. You can select the stand-in text layer or the stand-in SVG, update a splat, and edit it again.

| File | What it does |
| --- | --- |
| `src/code.ts` | Figma's side: the selection, inserting and updating frames, saved settings |
| `src/ui.ts`, `src/ui.html` | The panel |
| `src/settings.ts` | The presets, defaults and every setting |
| `src/render/tube.ts` | The letters and the neon tube, in WebGL2 |
| `src/render/pixel.ts` | The lab's pixel pass |
| `src/render/schemes.ts`, `color.ts` | The site's colours, and its fifth-of-the-way-to-black shade |
| `src/render/font.ts` | Which font the panel draws in |
| `src/site/` | The site's own splat code, copied (see above) |
| `scripts/sync-site.mjs` | Refreshes `src/site/` from a lotl-web checkout |
| `dev/` | The harness, the comparison page and the local server |
| `COOKBOOK.md`, `cookbook/` | How to rebuild the look anywhere: the shaders, a Python reference, an SVG filter, and fixtures to check a port against |
| `AGENTS.md` | Where a coding agent should start |

## Licence

[MIT](LICENSE), © 2026 Andrew White. That includes the copies of the site's splat code in `src/site/`.
