# LOTL Splat cookbook

This cookbook explains how to rebuild [labofthelost.com](https://labofthelost.com)'s word look in any language or engine. The look is the stretched-word splat on the neon tube, with its scan lines built in.

It's written for coding agents, and for the people who prompt them. Every constant here is the site's own. Every claim about how close a port gets was measured against the plugin's output, and you can re-run those measurements on your own port.

## For the person prompting

Point your agent at this file and say what you want the look on. For example:

> Read https://github.com/andrew-dougie/lotl-splat/blob/main/COOKBOOK.md and give our landing page's headings the LOTL splat look. We're on React with no WebGL, so use the SVG filter recipe.

> Using the LOTL Splat cookbook (github.com/andrew-dougie/lotl-splat), add a `splat(text)` function to our Python image pipeline that renders words the way labofthelost.com does. Port `cookbook/reference/lotl_splat.py` and check it with `check.py`.

> Put our app icon through the LOTL neon tube in SwiftUI, following github.com/andrew-dougie/lotl-splat COOKBOOK.md (the Metal section).

> Port the LOTL tube shader (`cookbook/shaders/tube.frag`) to our Unity project as a UI material.

## For the agent

**What to read**, in this order:

1. **This file:** what the look is, its units, and each step with its constants.
2. **[`cookbook/shaders/tube.frag`](cookbook/shaders/tube.frag):** the tube, in GLSL ES 3.0. It's the exact code the Figma plugin runs, so it is the reference. Port it line by line.
3. **[`src/site/StretchSplat.ts`](src/site/StretchSplat.ts):** the letters, in plain Canvas 2D (about 300 lines with its comments). This is the site's own code, copied unchanged.
4. **[`cookbook/reference/lotl_splat.py`](cookbook/reference/lotl_splat.py):** the whole pipeline again in NumPy and Pillow, on the CPU. It's a second-language template that's been checked against the plugin (below).

**Questions to answer before you start:**

- **Letters or tube?** Does the project want the *letters*, meaning words stretched and leaning under a lens? Or only the *tube* (the scan lines, fringe and glow) on text or art it already draws? The tube works on anything with an alpha channel.
- **GPU or not?** Can the project run a fragment shader (WebGL, Metal, Vulkan, OpenGL ES, HLSL, a game engine)? If so, port `tube.frag` and you'll match exactly. If not, use the blur recipe (CPU, Core Image, Android `RenderEffect`) or the SVG filter (plain web pages).
- **Still or animated?** The site's still is the *landed* frame, with the tube's noise at tick 0.

**When you're done**, render the fixtures in [`cookbook/reference/fixtures/`](cookbook/reference/fixtures) with your port, then run `python3 cookbook/reference/check.py --render <your folder>`. See [Check your port](#check-your-port) for the numbers to aim for.

## The pipeline

```
words ──► 1. the letters (StretchSplat) ──► 2. the tube (tube.frag) ──► [3. chunky pixels] ──► out
              any art with an alpha channel ──┘
```

1. **The letters.** Each line of words is set in SF Pro Black, stretched tall, and bulged in the middle as if under a lens. Each letter leans out from the middle. Two lines lock together along a seam. Every other letter is a fifth of the way to black. The result is a straight-alpha RGBA image with transparent room round the letters for their light.
2. **The tube.** This is per pixel, over that image:
   1. Each row is pushed sideways (the fuzz) and softened a touch.
   2. A red and a cyan fringe go under the letters.
   3. Grain is added.
   4. Scan lines are cut in every 6 film px; they let the page show through.
   5. The whole word is made 86% opaque.
   6. A glow goes round it, close in and further out.
   7. Optionally, a round of light lights the letters where it falls.
3. **Chunky pixels (optional).** This is the standalone lab's pixel pass. The site never puts it on these words.

## Units and conventions

Get these right and everything else follows. Most failed ports fail here.

| Term | Meaning |
| --- | --- |
| **Film pixel** | The tube's unit. One film pixel is one CSS px, pt or dp: one logical pixel. On a 2× screen it's 2 device px. Fringe offsets, scan-line pitch and glow sizes are in film px, so a giant word gets lines as fine as a small one. |
| **scale** | Output (device) pixels per film pixel. The site renders at the screen's pixel ratio. The plugin uses 1× to 4×. |
| **texelsPerFilm (tpf)** | Pixels of the letters image per film pixel. The sign's words are 320 texels tall on screen at 135 CSS px, so tpf = 320 / 135 ≈ 2.37. For art, the plugin uses 2.4, or the output scale if that's bigger. |
| **Colour** | sRGB values are used as they are, with no conversion to linear light. Blending and the tube's maths happen on the sRGB numbers, as the site's canvas and shader do. Only the chunky-pixel pass decodes to linear (for its vignette). |
| **Alpha** | Premultiplied throughout the tube. Premultiply the letters image when you load it, as WebGL's `UNPACK_PREMULTIPLY_ALPHA` does. The shader's output is premultiplied too, so blend it with `ONE, ONE_MINUS_SRC_ALPHA`. Read back or export it straight if your format wants straight alpha. |
| **Texture** | The letters image is mipmapped and sampled trilinearly (`LINEAR_MIPMAP_LINEAR`), clamped to the edge. The glow and fringe read explicit mip levels (`textureLod`). The `texture()` reads use the level the screen's derivatives pick. |
| **Mip levels** | Each level is half the previous, rounded down. Each texel is the previous level sampled bilinearly at the new texel's centre, kept 8-bit. That's what the GPU the plugin was checked on does, and the Python reference matches it to within 0.1/255. A plain 2×2 box drifts on odd sizes. |
| **Orientation** | UVs run from the bottom left: the image is flipped on upload, as WebGL's `UNPACK_FLIP_Y` does. This only moves where the scan lines' phase falls, which you'll only notice when diffing. |
| **Noise** | `hash(p) = fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453)`. GPUs compute `sin` of large numbers differently, so exact noise values vary between machines. Any decent hash is fine: the noise only needs to look random, not match. |

## 1. The letters

The canonical code is [`src/site/StretchSplat.ts`](src/site/StretchSplat.ts), in `constructor` and `paint`. The steps below give its formulas in order. `hash(i, salt) = fract(sin(i·12.9898 + salt·78.233) · 43758.5453)` is computed in double precision, as JavaScript's `Math.sin` is, so the letters *are* deterministic across languages.

**Setup, for each line** (a word, its centre `c`, and its room `W × H`, in canvas px):

1. Measure each character's advance at 900 weight, 100 px. A space counts 0.75 of its width.
2. Size the font to fill 90% of the room's width: `size = 100 · W · 0.9 / Σ advances`.
3. Measure `capH`, the ascent of "H" at that size (`actualBoundingBoxAscent`; or 0.7 × size).
4. Colours go to each letter in turn, round the palette, continuing from one line to the next.
5. Set the film scale: `sf = W / 1920 · 1.25`. The sign and cloud pass `scale: 1` instead.

**At time `t` seconds** (film frame `f = t · 24`, `fi = floor(f)`, hold `hold · 24` frames; the TV's hold is 1.3 s, the sign's and cloud's 3600):

| Quantity | Formula |
| --- | --- |
| `fj` | `min(fi, 2)` |
| lens strength `amt` | `0.7 · (0.9 + 0.22·hash(fj, 11))` |
| `punch` | `lerp(1.3, 1, easeOut(seg(f, 0, 3)))`, where `easeOut(t) = 1 − (1 − t)³` |
| `squeeze` | `1 − 0.05·seg(f, hold − 3, hold)` |
| `shrink` | `lerp(1, 0.97, seg(f, 3, hold)) · squeeze` |
| `tall` | `clamp(H·0.62 / (capH·(1 + amt·0.5)), 1, 3.2)` |
| `stretch` | `tall · (0.95 + 0.1·hash(fj, 13)) · punch` |
| `dx` | `(hash(fj, 17) − 0.5) · 16 · sf` |
| each letter's place `u` | its middle along the line, from −1 to 1 |
| each letter's scale `s` | `(1 − amt·0.5 + amt·cos(u·π/2)^1.2) · shrink`. Letters are laid side by side at their scaled widths. |
| `fit` | `min(1, W·0.96 / total width)` |
| rumble `amp` | `(1.5 + 8·seg(f, 4, hold)²) · sf` |
| `rx` | `(hash(fi, 41) − 0.5) · 2·amp` |
| `ry` | `(hash(fi, 43) − 0.5) · 1.2·amp` |
| pop `u′` | `easeOut(seg(f, hold, hold + 4))` |
| `fade` | `1 − seg(f, hold, hold + 4)^1.4` |

`seg(f, a, b) = clamp((f − a)/(b − a), 0, 1)`.

**Two lines lock on a seam** halfway between their centres:

- The first line stands on it and the last hangs from it.
- Each sits `seamGap/2 + capH·sy/2` off it, where `seamGap = 0.012 · canvas width`.
- Their lean is 0.4 of a free line's.

**Each letter `i`**, where `bx` is its laid-out x and `by` its y:

1. Scale: `sx = s·fit`, `sy = s·stretch`.
2. Lean, in degrees: `lean = u·7 / √stretch`.
3. Position:
   - `ox = bx + rx + (hash(fi·31+i, 47) − 0.5)·amp·0.6 + (bx − cx)·0.11·u′`
   - `oy = by + ry + (hash(fi·31+i, 53) − 0.5)·amp·0.6 + (by − middle − 120·sf)·0.1·u′ − 26·sf·u′`
4. Rotation, in degrees: `r = lean + (hash(fi·31+i, 59) − 0.5)·(amp/sf)·0.14 + (hash(i, 7) − 0.5)·16·u′`.
5. Draw it:

   ```
   translate(ox, oy); rotate(r); scale(sx·(1 + 0.2u′), sy·(1 + 0.2u′))
   fillText(ch, 0, capH/2)   // centred on its advance, on its baseline, alpha = fade
   ```

**A pop** (`0 < v = (f − hold)/12 < 1`) throws 26 round pieces of the line's first colour outward. They slow, shrink and fade. The formulas are at the end of `paint()`.

### Layouts

| Where | How it's laid out |
| --- | --- |
| **Rainbow sign word** (`signWords`) | Canvas `ceil(room + 140) × 460`, where `room = (word's advance at 900 weight, 100 px) · 1.25`. One line at the canvas centre, its room `room × 448`. `scale: 1`, `hold: 3600`, drawn at `t = 5/24`. On screen the band (320 canvas px) is 135 CSS px at a 1440 × 900 desktop. Words are strung on an arch with gaps of 0.26, 0.36, 0.30 and 0.22 band heights; each word is off the curve, tilted and sized per `LOOSE`, and bent along its circle (`stripOf`). |
| **Brand name** (`cutName`) | Canvas 752 × 472. One line at the centre with room 499.2 × 252, or two lines at y = 56 + 360 × {0.31, 0.69} with room 499.2 × 144 each. `scale: 1`, `hold: 3600`, `t = 5/24`. Then cut to the letters plus 8 px, plus 56 px of room for the light. The light fades to nothing between 0.85 × 56 px in from the cut's edge and the edge itself. |

### Colours

- The second colour is the first, a fifth of the way to black **in linear light**: `#be7342` becomes `#ac683b` (`three.js Color(hex).multiplyScalar(0.8)`). The Best Friends red and green were darkened directly in sRGB, as `#cc0000` and `#2e7e31`.
- The sign is `#be7342`, and its light `#ffb200`.
- Brand colours, second colours and names are in [`src/site/brands.json`](src/site/brands.json).

### The font

SF Pro at weight 900 (Black), as the system font: `-apple-system, BlinkMacSystemFont, "SF Pro Display"`. On macOS it's `/System/Library/Fonts/SFNS.ttf`, a variable font. Set **Weight** to 900 and **Optical Size** to the font size, capped at 96, as browsers do.

Measure advances and cap height without hinting, or measure at 1000 px and scale down. Pixel-rounded metrics shift the letters by a pixel or so.

Anywhere without SF Pro, a heavy grotesque (Inter Black, Roboto Black) gives the same *kind* of word, but it won't match.

## 2. The tube

The canonical code is [`cookbook/shaders/tube.frag`](cookbook/shaders/tube.frag); the vertex stage is [`tube.vert`](cookbook/shaders/tube.vert). It runs once per output pixel over a quad that maps UV 0..1 onto the letters image.

Inputs: `uSize` is the image's size in texels. `uFilm` is texels per film px across and up (`tpf, tpf` for a square-on image). `uFrame` is the tick. The strengths `uJitter` to `uSee` are all 1 for the site's look.

In order, with `film = uv · uSize / uFilm` (this pixel's position in film px) and `fpx = uFilm / uSize` (a film px in UVs):

| Step | What it does (the site's values) |
| --- | --- |
| **Far glow, and early out** | `far = textureLod(uv, log2(30·tpf)) · 0.05`. If `far.a < 0.0001`, discard: nothing here is lit. |
| **The fuzz** | `rows = valueNoise(film.y · 0.3, tick·7 + 1)`; `uv.x += (rows − 0.5) · fpx.x`. Value noise is a smoothstep blend of the hash at whole numbers. |
| **Softening** | `soft = 0.5·tex(uv) + 0.25·tex(uv ± 1.2·fpx.x)` |
| **Fringe** (premultiplied) | `red = (1, 40/255, 90/255, 1) · textureLod(uv + 2.5·fpx.x, log2(1.6·tpf)).a · 0.20`. `cyan = (0, 190/255, 1, 1) · textureLod(uv − 2.5·fpx.x, same).a · 0.22`. Then `soft += (red + cyan·(1 − red.a)) · (1 − soft.a)`. Red ends up on the left and cyan on the right, both under the letters. |
| **Grain** | `g = hash(floor(film · 0.85) + tick·3.1)`; `t = soft · (0.97 + 0.06·g)`; then clamp alpha, and `rgb = min(rgb, a)`. |
| **Scan lines** | `p = film.y / 6`; `w = fwidth(p)`; `dark = smoothstep(0.6 ± w, frac p) − smoothstep(1 ± w, frac p)`; `t *= mix(1, 0.68, dark)`. Every 6 film px a 2.4 px band keeps only 68%. These cut *through* the letters, so whatever is behind shows; they don't darken. |
| **See-through** | `t *= 0.86` |
| **Neon** | `t *= 0.85 + 0.15·light`, where `light` is 1 for a still. The site shimmers it `0.93 + 0.07·sin(41t + seed)·sin(27.3t + 2·seed)` and now and then stutters to 0.3 or 0.8. |
| **The light** (optional) | `lit = exp(−(d/reach)²·2.2)`, where `d` is in film px from the light and `reach` is 1.1 band heights. Then: `t.rgb = mix(t.rgb, litColor·t.a, lit)`; `t = min(t·(1 + 0.18·lit), 1)`. |
| **Glow** | `near = textureLod(uv, log2(11·tpf)) · 0.14`; `glow = (near + far·(1 − near.a)) · light²`. With the light on, a halo of `textureLod(uv, log2(16·tpf)).a · 0.5 · lit` in its colour goes under. |
| **Room edge** (cloud and art only) | `glow *= smoothstep(0, pad·0.85, distance to the image's edge in texels)`, where `pad` is the room round the letters (56 texels for a name). |
| **Out** | `t + glow·(1 − t.a)`, premultiplied. |

### Without explicit mip levels

Some platforms can't sample a chosen mip level: SwiftUI `layerEffect`, AGSL, Core Image, CSS. There, blur the premultiplied letters with a Gaussian instead. Measured against the plugin, the best fit is **σ = 0.45 × the level's width**:

| Level | Level's width | σ (film px) | σ (texels) |
| --- | --- | --- | --- |
| fringe | 1.6 | 0.72 | 0.72·tpf |
| near glow | 11 | 4.95 | 4.95·tpf |
| light's halo | 16 | 7.2 | 7.2·tpf |
| far glow | 30 | 13.5 | 13.5·tpf |

Sample each blurred copy at the same UVs. With σ = 0.45, the result lands within **2/255 on average** of the plugin, with 99% of pixels within 8/255. That's barely visible next to the 0.1/255 of the mip version.

The softening samples use plain bilinear sampling if you have no mips. At output scales below `tpf` the edges then shimmer a little more.

## 3. Chunky pixels (optional)

The canonical code is [`cookbook/shaders/pixel.frag`](cookbook/shaders/pixel.frag). It runs over the finished image:

1. Divide it into cells of `size · scale` device px. The lab's cells are 1.4 to 2.1 CSS px.
2. Sample each cell once, at its centre, with nearest-pixel sampling.
3. Decode to linear and apply the vignette: `1 − smoothstep(0.22, 0.72, |q · (0.93, 1)|)`, from 0.56 at the edge to 1.
4. Encode to sRGB.
5. Quantise each channel to 48 steps with an ordered dither: `floor(c·48 + d·0.22) / 48`, where `d = ((x + (y mod 2)·2) mod 4)/4 − 0.375`.
6. Darken every third CSS px row by 8% toward `(0.043, 0.063, 0.094)`.

## Porting notes, by platform

| Platform | How |
| --- | --- |
| **WebGL2 / three.js** | Use `tube.frag` and `tube.vert` as they are. For a raw WebGL2 pipeline see `src/render/tube.ts` and `gl.ts`. In three.js: a `ShaderMaterial` with `glslVersion: THREE.GLSL3`, `premultipliedAlpha: true` and `transparent: true`, with a `CanvasTexture` set to `premultiplyAlpha = true` and the default mipmaps. Matches exactly. |
| **WebGL1** | `#extension GL_EXT_shader_texture_lod` for `texture2DLodEXT`, and `GL_OES_standard_derivatives` for `fwidth`. Or use the blur recipe. |
| **Plain web, no WebGL** | [`cookbook/web/svg-filter.html`](cookbook/web/svg-filter.html) is the tube as an SVG filter. Copy the `<svg><filter id="lotl-tube">` into the page and put `filter: url(#lotl-tube)` on any element: text, an `<img>`, an inline SVG. Filter units are CSS px, so film px come out right. It's an approximation: Gaussian blurs, `feTurbulence` for the row noise, a striped `feImage` for the scan lines, and no grain. The letters' lens and lean need per-letter transforms, so port `StretchSplat` to absolutely positioned spans, or draw it on a canvas. |
| **Metal (iOS/macOS)** | For an exact match, port `tube.frag` to an MSL fragment function. Use `texture.sample(s, uv, level(lod))` for `textureLod`, `fwidth` as is, and an `MTLTexture` with `generateMipmaps`. For **SwiftUI** `.layerEffect` (a `[[stitchable]]` shader, iOS 17+) there are no mips: pass in pre-blurred layers made with Core Image `CIGaussianBlur` at the σ values above, or do the whole thing in Core Image. Check how the blur's radius maps to σ before you trust the look. |
| **Android** | For an exact match, port to OpenGL ES 3.0 (the GLSL works almost unchanged). Or use AGSL (`RuntimeShader`, API 33+), with the blurred layers made by `RenderEffect.createBlurEffect`. Check how its radius maps to σ before you trust the look. |
| **Unity (HLSL)** | `tex2Dlod(s, float4(uv, 0, lod))` for `textureLod`, and `fwidth` as is. Import the texture with mipmaps and trilinear filtering, and set the material to premultiplied blending (`Blend One OneMinusSrcAlpha`). |
| **Godot** | `textureLod` and `fwidth` exist as written. Use `render_mode blend_premul_alpha` and a mipmapped texture with `filter_linear_mipmap`. |
| **CPU (any language)** | Follow `cookbook/reference/lotl_splat.py`. It's NumPy and Pillow, mip pyramid and trilinear sampling included, written to be read. It's the template for Rust, Go, C# and the rest. |
| **Video (After Effects, Blender, ffmpeg)** | Render frames with the CPU reference or a shader node. Step the letters' film frame and the tube's tick at 24 fps. |

## Animation

A still is the **landed** frame: film frame 5 (t = 5/24 s) with the tube's tick at 0. To animate:

- **The letters:** frame 0 punches in tall, frames 3 to `hold` rumble harder and harder, and `hold` to `hold + 4` pop, with pieces flying until `hold + 12`. The site's TV splat holds for 1.3 s.
- **The tube:** step `tick = floor(time·24)` for the fuzz and grain, and flicker `light` as above.
- **The light:** it roams on its own in smooth strokes, with minimum-jerk easing along a slight bow (see `RainbowSign.ts` in the site's source). Its rings ripple out behind it. Ripples aren't in this cookbook. A still has none.

## Check your port

[`cookbook/reference/fixtures/`](cookbook/reference/fixtures) holds images the plugin drew, with the exact settings for each in `fixtures.json`:

| Fixture | What it is |
| --- | --- |
| `letters-andrew`, `letters-yikyak` | The letters at the landed frame: one sign word, and two lines locked on their seam |
| `letters-yikyak-rumble`, `letters-yikyak-pop` | The same name at frame 30 (rumbling) and frame 33 (popping), with a 1.3 s hold |
| `tube-*-steady` | The tube with the fuzz and grain off: deterministic, so your port should match closely |
| `tube-andrew-site` | The tube exactly as the site has it, noise included |
| `tube-andrew-lit` | The steady tube with the light on |
| `tube-andrew-loud` | Fringe, glow and scan lines turned up |
| `pixel-andrew` | The chunky-pixel pass over a steady tube |

Render each with your port, save them under the same names, and run:

```bash
python3 cookbook/reference/check.py --render path/to/your/renders
```

It prints, for each fixture:

- the mean and 99th-percentile difference on the ink, in 0–255 steps, composited on white
- the share of pixels more than 8 and 32 apart
- how well the letters overlap (IoU)

It also writes difference pictures to `cookbook/reference/out/`.

These are what the Python reference gets (on macOS, with SF Pro), so they're what to aim for:

| Stage | Mean on ink | 99% within | Overlap |
| --- | --- | --- | --- |
| Letters (FreeType, not the browser's rasteriser) | 1.3 to 2.2 | 42 to 62 (anti-aliased edges) | 0.99 |
| Tube, steady | 0.09 to 0.17 | 1 | 0.9995+ |
| Tube, with the site's noise | 0.47 | 4 | 0.998 |
| Tube, blur recipe instead of mips | about 2 | 8 | n/a |
| Chunky pixels | 0.05 | 1 | 1.0 |

A shader port of `tube.frag` with real mipmaps should land where the Python reference does. A blur-recipe port should land at about 2/255. If you're far off, check these first:

1. premultiplied alpha
2. sRGB values not linearised
3. film px versus device px (the `scale` and `tpf` above)
4. mip levels and trilinear sampling

## Licence

[MIT](LICENSE). The look is Lab of the Lost's. If you use it, a nod to [labofthelost.com](https://labofthelost.com) is appreciated but not required.
