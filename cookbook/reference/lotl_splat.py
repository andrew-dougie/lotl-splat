"""
LOTL Splat, in plain Python (NumPy and Pillow): a CPU reference for porting
the look to any language. It mirrors, step for step:

  splat_letters()  src/site/StretchSplat.ts  (the stretched-word splat's letters)
  tube()           cookbook/shaders/tube.frag (the neon tube over them)
  pixelate()       cookbook/shaders/pixel.frag (the lab's chunky pixels, optional)

check.py compares it with fixtures the plugin drew (cookbook/reference/fixtures).
It's written to be read: every constant is the site's, named as the site names it.

    python3 lotl_splat.py word "HELLO" out.png               # a sign word on the tube
    python3 lotl_splat.py art logo.png out.png --height 120  # any art on the tube

Needs numpy and Pillow, and SF Pro (macOS has it as SFNS.ttf); any heavy sans
works in its place, but then the letters are that face's, not the site's.
"""
from __future__ import annotations

import math
import argparse
from dataclasses import dataclass, field

import numpy as np
from PIL import Image, ImageDraw, ImageFont

# ----------------------------------------------------------------------------
# 1. The letters: StretchSplat.ts
# ----------------------------------------------------------------------------

FPS = 24               # the film's frames a second
SPACE = 0.75           # a word gap, as a share of the face's own
SEAM_GAP = 0.012       # the join between locked lines, a share of the canvas's width
SF_PRO = '/System/Library/Fonts/SFNS.ttf'


def hash_(i: float, salt: float) -> float:
    """StretchSplat's hash: double precision, as JavaScript's Math.sin."""
    v = math.sin(i * 12.9898 + salt * 78.233) * 43758.5453
    return v - math.floor(v)


def seg(f, a, b):
    return min(max((f - a) / (b - a), 0.0), 1.0)


def eo(t):
    return 1 - (1 - t) ** 3


def lerp(a, b, t):
    return a + (b - a) * t


class Face:
    """SF Pro at weight 900 (Black), its optical size following the size as
    the browser's does. Any other font file is used as it is."""

    def __init__(self, path: str = SF_PRO):
        self.path = path
        self._cache: dict[float, ImageFont.FreeTypeFont] = {}

    def at(self, size: float) -> ImageFont.FreeTypeFont:
        key = round(size, 4)
        font = self._cache.get(key)
        if font is None:
            font = ImageFont.truetype(self.path, size, layout_engine=ImageFont.Layout.BASIC)
            try:
                axes = font.get_variation_axes()
                values = []
                for axis in axes:
                    name = axis['name'].decode() if isinstance(axis['name'], bytes) else axis['name']
                    if name == 'Weight':
                        values.append(900)
                    elif name == 'Optical Size':
                        values.append(min(max(size, axis['minimum']), axis['maximum']))
                    else:
                        values.append(axis['default'])
                font.set_variation_by_axes(values)
            except (OSError, AttributeError):
                pass  # not a variable font: use it as it is
            self._cache[key] = font
        return font

    # FreeType rounds metrics to whole pixels; a browser's are fractional.
    # Measured at 1000 px and scaled, they come out as the browser's do.
    def advance(self, ch: str, size: float) -> float:
        return self.at(1000).getlength(ch) * size / 1000

    def cap_height(self, size: float) -> float:
        # measureText('H').actualBoundingBoxAscent
        left, top, right, bottom = self.at(1000).getbbox('H', anchor='ls')
        return (-top * size / 1000) or size * 0.7


@dataclass
class Line:
    word: str
    center: tuple[float, float]   # its middle, canvas px
    room: tuple[float, float]     # how big it may be, canvas px


def _hex(c: str) -> tuple[int, int, int]:
    c = c.lstrip('#')
    return int(c[0:2], 16), int(c[2:4], 16), int(c[4:6], 16)


def splat_letters(lines: list[Line], width: int, height: int, colors: list[str], seconds: float,
                  hold: float = 1.3, scale: float | None = None, face: Face | None = None,
                  supersample: int = 4) -> Image.Image:
    """The splat's letters (no tube) as they are `seconds` in: StretchSplat's
    `letters(seconds)`. Straight-alpha RGBA, `width` x `height`."""
    face = face or Face()
    hold_frames = hold * FPS
    k = supersample
    # each line set to fill its room's width (its word gaps closed up)
    laid = []
    n = 0
    for line in lines:
        letters = list(line.word)
        adv100 = [face.advance(ch, 100) * (SPACE if ch == ' ' else 1) for ch in letters]
        natural = sum(adv100)
        size = 100 * line.room[0] * 0.9 / max(natural, 1)
        cap = face.cap_height(size)
        widths = [face.advance(ch, size) * (SPACE if ch == ' ' else 1) for ch in letters]
        cols = [colors[(n + i) % len(colors)] for i in range(len(letters))]
        n += len(letters)
        sf = scale if scale is not None else line.room[0] / 1920 * 1.25
        laid.append(dict(line=line, letters=letters, colors=cols, sf=sf, size=size, cap=cap, widths=widths))
    seam = (lines[0].center[1] + lines[1].center[1]) / 2 if len(lines) >= 2 else None
    seam_gap = width * SEAM_GAP

    big = Image.new('RGBA', (width * k, height * k), (0, 0, 0, 0))
    f = seconds * FPS
    fi = math.floor(f)
    end = hold_frames + 4
    pieces = []
    last = len(laid) - 1
    for li, L in enumerate(laid):
        sf, cap, widths = L['sf'], L['cap'], L['widths']
        W, H = L['line'].room
        cx, cy = L['line'].center
        # as it lands: its first three frames punched taller, then holding,
        # shrinking a touch, and squeezed just before it pops
        fj = min(fi, 2)
        amt = 0.7 * (0.9 + 0.22 * hash_(fj, 11))
        punch = lerp(1.3, 1, eo(seg(f, 0, 3)))
        squeeze = 1 - 0.05 * seg(f, hold_frames - 3, hold_frames)
        shrink = lerp(1, 0.97, seg(f, 3, hold_frames)) * squeeze
        tall = min(max((H * 0.62) / (cap * (1 + amt * 0.5)), 1), 3.2)
        stretch = tall * (0.95 + 0.1 * hash_(fj, 13)) * punch
        dx = (hash_(fj, 17) - 0.5) * 16 * sf
        # the lens's bulge: the middle letters biggest
        total = sum(widths)
        cursor = 0.0
        us = []
        for lw in widths:
            us.append((cursor + lw / 2 - total / 2) / (total / 2))
            cursor += lw
        xs, ss = [], []
        x = 0.0
        for i, lw in enumerate(widths):
            s = (1 - amt * 0.5 + amt * math.cos(us[i] * math.pi / 2) ** 1.2) * shrink
            ss.append(s)
            xs.append(x + lw * s / 2)
            x += lw * s
        fit = min(1, W * 0.96 / max(x, 1))
        # it rumbles, more and more; then its letters burst outward and are gone in four frames
        amp = (1.5 + 8 * seg(f, 4, hold_frames) ** 2) * sf
        rx = (hash_(fi, 41) - 0.5) * 2 * amp
        ry = (hash_(fi, 43) - 0.5) * 1.2 * amp
        u = eo(seg(f, hold_frames, end))
        fade = 1 - seg(f, hold_frames, end) ** 1.4
        # locked: the first line stands on the seam, the last hangs from it
        side = 0 if seam is None else (-1 if li == 0 else (1 if li == last else 0))
        middle = seam if seam is not None else cy
        font = face.at(L['size'])
        for i, ch in enumerate(L['letters']):
            bx = cx + (xs[i] - x / 2) * fit + dx
            sx = ss[i] * fit
            sy = ss[i] * stretch
            by = cy if side == 0 else middle + side * (seam_gap / 2 + cap * sy / 2)
            lean = (us[i] * 7) / math.sqrt(stretch) * (1 if side == 0 else 0.4)
            ox = bx + rx + (hash_(fi * 31 + i, 47) - 0.5) * amp * 0.6 + (bx - cx) * 0.11 * u
            oy = by + ry + (hash_(fi * 31 + i, 53) - 0.5) * amp * 0.6 + (by - middle - 120 * sf) * 0.1 * u - 26 * sf * u
            r = lean + (hash_(fi * 31 + i, 59) - 0.5) * (amp / sf) * 0.14 + (hash_(i, 7) - 0.5) * 16 * u
            if fade <= 0:
                continue
            _letter(big, ch, L['size'], font, face, cap, L['colors'][i], fade, k,
                    ox, oy, r, max(sx * (1 + 0.2 * u), 0.001), max(sy * (1 + 0.2 * u), 0.001))
        # the pieces of a pop: out from where the word was, slowing, shrinking, gone in twelve frames
        v = (f - hold_frames) / 12
        if 0 < v < 1:
            span = x * fit
            for j in range(26):
                px = cx + (hash_(j, 2) - 0.5) * span * 0.92
                py = cy + (hash_(j, 3) - 0.5) * H * 0.34
                ang = math.atan2(py - cy, (px - cx) * 0.45) + (hash_(j, 4) - 0.5) * 1.1
                d = (70 + 250 * hash_(j, 5)) * sf * (1 - (1 - v) ** 3)
                sz = lerp(1.25, 0.3, v) * (0.45 + 0.9 * hash_(j, 6))
                pieces.append((px + math.cos(ang) * d, py + math.sin(ang) * d - 30 * sf * v, 10 * sf * sz, L['colors'][0], (1 - v) ** 1.3))
    for (px, py, pr, color, alpha) in pieces:
        layer = Image.new('RGBA', big.size, (0, 0, 0, 0))
        ImageDraw.Draw(layer).ellipse([(px - pr) * k, (py - pr) * k, (px + pr) * k, (py + pr) * k], fill=(*_hex(color), round(255 * alpha)))
        big = Image.alpha_composite(big, layer)
    return big.reduce(k)


def _letter(big: Image.Image, ch, size, font, face, cap, color, alpha, k, ox, oy, rot_deg, sx, sy):
    """fillText(ch, 0, cap / 2), centred on its advance, on its baseline,
    after translate(ox, oy), rotate(rot), scale(sx, sy): drawn `k` times
    finer than the canvas, as a vector would be."""
    g = max(sx, sy, 1.0)
    gfont = face.at(size * k * g)
    pad = int(size * k * g * 0.6) + 8
    adv = gfont.getlength(ch)
    mw = int(adv + pad * 2)
    mh = int(size * k * g * 2 + pad * 2)
    q0 = (mw / 2, mh * 0.6)        # where the glyph's centre on its baseline sits in the mask
    mask = Image.new('L', (mw, mh), 0)
    ImageDraw.Draw(mask).text(q0, ch, font=gfont, fill=255, anchor='ms')
    # the canvas transform M = T(ox, oy) R(rot) S(sx, sy), glyph space -> canvas;
    # Pillow wants canvas(big) -> mask: q = g * M^-1 (P / k ... ) + offset
    c, s = math.cos(math.radians(rot_deg)), math.sin(math.radians(rot_deg))
    # M^-1 = S^-1 R^-1
    m00, m01 = c / sx, s / sx
    m10, m11 = -s / sy, c / sy
    # glyph point p = M^-1 (P/k - t); its mask point q = q0 + k g (p - (0, cap/2))
    kg = k * g
    a, b = g * m00, g * m01
    d, e = g * m10, g * m11
    cx_ = q0[0] - kg * (m00 * ox + m01 * oy)
    cy_ = q0[1] - kg * (m10 * ox + m11 * oy) - kg * cap / 2
    # only the part of the canvas the letter can reach
    reach = (size * max(sx, sy) * 1.6 + 4) * k
    box = (max(0, int(ox * k - reach)), max(0, int(oy * k - reach)), min(big.width, int(ox * k + reach)), min(big.height, int(oy * k + reach)))
    if box[2] <= box[0] or box[3] <= box[1]:
        return
    bw, bh = box[2] - box[0], box[3] - box[1]
    part = mask.transform((bw, bh), Image.AFFINE, (a, b, a * box[0] + b * box[1] + cx_, d, e, d * box[0] + e * box[1] + cy_), resample=Image.BILINEAR)
    layer = Image.new('RGBA', (bw, bh), (*_hex(color), 0))
    layer.putalpha(part.point(lambda v: round(v * alpha)))
    region = big.crop(box)
    big.paste(Image.alpha_composite(region, layer), box)


def shade(hex_color: str) -> str:
    """A fifth of the way to black, in linear light (three.js Color.multiplyScalar(0.8))."""
    def to_lin(c):
        return c * 0.0773993808 if c < 0.04045 else (c * 0.9478672986 + 0.0521327014) ** 2.4

    def to_srgb(c):
        return c * 12.92 if c < 0.0031308 else 1.055 * c ** 0.41666 - 0.055
    rgb = [to_srgb(to_lin(v / 255) * 0.8) for v in _hex(hex_color)]
    return '#' + ''.join(f'{round(min(max(v * 255, 0), 255)):02x}' for v in rgb)


# the layouts the site gives its letters (signLayout.ts, nameCloud.ts)
BAND_PX = 320          # a sign word's band, on its canvas
PAD_PX = 70            # room round it for its light
CELL_W, CELL_H, CLOUD_PAD = 640, 360, 56
SPLAT_AT = 5 / 24      # just landed: the site's still


def sign_word(word: str, colors: list[str], face: Face | None = None, seconds: float = SPLAT_AT, hold: float = 3600) -> Image.Image:
    """A word as the rainbow sign splats it (signLayout.ts signWords)."""
    face = face or Face()
    room = sum(face.advance(ch, 100) for ch in word) * 1.25
    w = math.ceil(room + PAD_PX * 2)
    h = BAND_PX + PAD_PX * 2
    return splat_letters([Line(word, (w / 2, h / 2), (room, BAND_PX * 1.4))], w, h, colors, seconds, hold, scale=1, face=face)


def cloud_name(lines: list[str], colors: list[str], face: Face | None = None, seconds: float = SPLAT_AT, hold: float = 3600) -> Image.Image:
    """A name as the brand cloud splats it (nameCloud.ts cutName), before its cut."""
    sw, sh = CELL_W + CLOUD_PAD * 2, CELL_H + CLOUD_PAD * 2
    two = len(lines) > 1
    laid = [Line(word, (sw / 2, CLOUD_PAD + (CELL_H * (0.31 if k == 0 else 0.69) if two else CELL_H / 2)),
                 (CELL_W * 0.78, CELL_H * (0.4 if two else 0.7))) for k, word in enumerate(lines)]
    return splat_letters(laid, sw, sh, colors, seconds, hold, scale=1, face=face)


# ----------------------------------------------------------------------------
# 2. The tube: cookbook/shaders/tube.frag, on the CPU
# ----------------------------------------------------------------------------

@dataclass
class Look:
    """Strengths, 1 the site's (tube.frag's u* uniforms)."""
    jitter: float = 1.0   # each row pushed sideways a film px
    fringe: float = 1.0   # red 2.5 film px one way at 20%, cyan the other at 22%
    glow: float = 1.0     # their light, close in (0.14) and further out (0.05)
    scan: float = 1.0     # a band every 6 film px, 68% left
    grain: float = 1.0    # the film's grain, 6%
    see: float = 1.0      # the page through the letters, 86% opaque
    neon: float = 1.0     # the tube's light (the site flickers it 0.86..1)


@dataclass
class Light:
    on: bool = False
    x: float = 0.0        # CSS px from the middle of the output, y up
    y: float = 0.0
    reach: float = 148.5  # the sign's: its band (135) x 1.1
    color: str = '#ffb200'


class Texture:
    """A canvas as WebGL holds it: premultiplied as it's uploaded
    (UNPACK_PREMULTIPLY_ALPHA), flipped (row 0 its bottom), every mip level
    8-bit, sampled bilinearly, clamped to its edge, trilinearly between levels."""

    def __init__(self, image: Image.Image):
        a = np.asarray(image.convert('RGBA'), dtype=np.float64)
        alpha = a[..., 3:4] / 255
        pm = np.concatenate([np.round(a[..., :3] * alpha), a[..., 3:4]], axis=-1)
        self.levels = [np.flipud(pm) / 255]
        while self.levels[-1].shape[0] > 1 or self.levels[-1].shape[1] > 1:
            prev = self.levels[-1]
            h, w = prev.shape[:2]
            nw, nh = max(1, w // 2), max(1, h // 2)
            # generateMipmap: each texel of the next level the previous one
            # sampled bilinearly at its middle (half the size, rounded down;
            # odd sizes too), kept 8-bit. This is what the GPU the plugin was
            # checked on does: a plain 2x2 box drifts on odd sizes.
            ys = (np.arange(nh) + 0.5) / nh * h - 0.5
            xs = (np.arange(nw) + 0.5) / nw * w - 0.5
            y0 = np.floor(ys).astype(int)
            x0 = np.floor(xs).astype(int)
            fy = (ys - y0)[:, None, None]
            fx = (xs - x0)[None, :, None]
            y1, x1 = np.clip(y0 + 1, 0, h - 1), np.clip(x0 + 1, 0, w - 1)
            y0, x0 = np.clip(y0, 0, h - 1), np.clip(x0, 0, w - 1)
            top = prev[y0][:, x0] * (1 - fx) + prev[y0][:, x1] * fx
            bottom = prev[y1][:, x0] * (1 - fx) + prev[y1][:, x1] * fx
            self.levels.append(np.round((top * (1 - fy) + bottom * fy) * 255) / 255)
        self.width = self.levels[0].shape[1]
        self.height = self.levels[0].shape[0]

    def _bilinear(self, level: int, u: np.ndarray, v: np.ndarray) -> np.ndarray:
        t = self.levels[level]
        h, w = t.shape[:2]
        x = u * w - 0.5
        y = v * h - 0.5
        x0 = np.floor(x)
        y0 = np.floor(y)
        fx = (x - x0)[..., None]
        fy = (y - y0)[..., None]
        x0 = x0.astype(int)
        y0 = y0.astype(int)
        x1 = np.clip(x0 + 1, 0, w - 1)
        y1 = np.clip(y0 + 1, 0, h - 1)
        x0 = np.clip(x0, 0, w - 1)
        y0 = np.clip(y0, 0, h - 1)
        top = t[y0, x0] * (1 - fx) + t[y0, x1] * fx
        bottom = t[y1, x0] * (1 - fx) + t[y1, x1] * fx
        return top * (1 - fy) + bottom * fy

    def lod(self, u: np.ndarray, v: np.ndarray, lod: float) -> np.ndarray:
        """textureLod: trilinear between the two levels round `lod`."""
        top = len(self.levels) - 1
        lod = min(max(lod, 0.0), top)
        l0 = int(math.floor(lod))
        frac = lod - l0
        a = self._bilinear(l0, u, v)
        if frac <= 0 or l0 >= top:
            return a
        return a * (1 - frac) + self._bilinear(l0 + 1, u, v) * frac

    def sample(self, u, v, texels_per_pixel: float) -> np.ndarray:
        """texture(): the level the screen's derivatives pick (square on)."""
        return self.lod(u, v, max(math.log2(max(texels_per_pixel, 1e-9)), 0.0))


def _gl_hash(px: np.ndarray, py: np.ndarray) -> np.ndarray:
    """fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453) in float32. GPUs'
    sin differs for big arguments, so this noise is the same kind, not the
    same values: any decent hash will do."""
    d = (px.astype(np.float32) * np.float32(12.9898) + py.astype(np.float32) * np.float32(78.233)).astype(np.float32)
    v = np.sin(d).astype(np.float32) * np.float32(43758.5453)
    return (v - np.floor(v)).astype(np.float64)


def _value_noise(x: np.ndarray, seed: float) -> np.ndarray:
    i = np.floor(x)
    f = x - i
    a = _gl_hash(i, np.full_like(i, seed))
    b = _gl_hash(i + 1, np.full_like(i, seed))
    return a + (b - a) * (f * f * (3 - 2 * f))


def _smoothstep(e0, e1, x):
    t = np.clip((x - e0) / (e1 - e0), 0, 1)
    return t * t * (3 - 2 * t)


def tube(letters: Image.Image, texels_per_film: float, scale: float = 2, look: Look | None = None,
         tick: int = 0, light: Light | None = None, edge_pad: float | None = None) -> Image.Image:
    """The letters (or any straight-alpha art, with room round it for its
    light) through the tube, square on: `texels_per_film` of its pixels a
    film (CSS) px, drawn `scale` output px a CSS px. Returns straight-alpha
    RGBA, as the plugin's canvas reads back. `edge_pad` (texels): the cloud's
    and art's light thinning out before the edge of their room."""
    look = look or Look()
    light = light or Light()
    tex = Texture(letters)
    tpf = texels_per_film
    size = np.array([tex.width, tex.height], dtype=np.float64)
    quad_w, quad_h = tex.width / tpf, tex.height / tpf
    css_w, css_h = math.ceil(quad_w), math.ceil(quad_h)
    out_w, out_h = max(8, round(css_w * scale)), max(8, round(css_h * scale))
    # each output pixel's middle, in CSS px from the middle, y up (GL rows from the bottom)
    ii, jj = np.meshgrid(np.arange(out_w), np.arange(out_h))
    wx = (ii + 0.5) / scale - out_w / (2 * scale)
    wy = (jj + 0.5) / scale - out_h / (2 * scale)
    u = (wx + quad_w / 2) / quad_w
    v = (wy + quad_h / 2) / quad_h
    inside = (u >= 0) & (u <= 1) & (v >= 0) & (v <= 1)

    film_px = tpf / size                       # a film px, in UVs
    far = tex.lod(u, v, math.log2(30 * tpf)) * 0.05
    keep = inside & (far[..., 3] >= 0.0001)    # where there's no light at all, nothing
    far = far * look.glow
    # the light, and no ripples on a still
    if light.on:
        d = np.hypot(wx - light.x, wy - light.y) / light.reach
        lit = np.clip(np.exp(-d * d * 2.2), 0, 1)
    else:
        lit = np.zeros_like(u)
    film_y = v * size[1] / tpf
    # the fuzz: each row pushed sideways, smooth down the rows, new every frame
    rows = _value_noise(film_y * 0.3, tick * 7.0 + 1.0)
    u2 = u + look.jitter * (rows - 0.5) * film_px[0]
    per_pixel = tpf / scale                    # texels an output px
    sx = 1.2 * film_px[0]
    soft = tex.sample(u2, v, per_pixel) * 0.5 + tex.sample(u2 + sx, v, per_pixel) * 0.25 + tex.sample(u2 - sx, v, per_pixel) * 0.25
    # the fringe under them: red one way, cyan the other, red on top (premultiplied)
    off = 2.5 * film_px[0]
    fl = math.log2(1.6 * tpf)
    red = np.array([1.0, 40 / 255, 90 / 255, 1.0]) * (tex.lod(u2 + off, v, fl)[..., 3:4] * 0.2 * look.fringe)
    cyan = np.array([0.0, 190 / 255, 1.0, 1.0]) * (tex.lod(u2 - off, v, fl)[..., 3:4] * 0.22 * look.fringe)
    red = np.minimum(red, 1)
    cyan = np.minimum(cyan, 1)
    soft = soft + (red + cyan * (1 - red[..., 3:4])) * (1 - soft[..., 3:4])
    # the grain
    film_x = u * size[0] / tpf
    g = _gl_hash(np.floor(film_x * 0.85) + tick * 3.1, np.floor(film_y * 0.85) + tick * 3.1)
    t = soft * (1 - 0.03 * look.grain + 0.06 * look.grain * g)[..., None]
    t[..., 3] = np.clip(t[..., 3], 0, 1)
    t[..., :3] = np.minimum(t[..., :3], t[..., 3:4])
    # the scan lines: every 6 film px a band cut in, see-through, not dark
    p = film_y / 6
    w = 1 / (6 * scale)                        # fwidth(p), square on
    fr = p - np.floor(p)
    dark = _smoothstep(0.6 - w, 0.6 + w, fr) - _smoothstep(1 - w, 1 + w, fr)
    t = t * (1 + (1 - 0.32 * look.scan - 1) * np.clip(dark, 0, 1))[..., None]
    t = t * (1 - 0.14 * look.see)
    t = t * (0.85 + 0.15 * look.neon)
    lit_rgb = np.array(_hex(light.color)) / 255
    t[..., :3] = t[..., :3] + (lit_rgb * t[..., 3:4] - t[..., :3]) * lit[..., None]
    t = np.minimum(t * (1 + 0.18 * lit)[..., None], 1)
    t[..., :3] = np.minimum(t[..., :3], t[..., 3:4])
    # their light, close in and further out
    near = tex.lod(u2, v, math.log2(11 * tpf)) * 0.14 * look.glow
    glow = (near + far * (1 - near[..., 3:4])) * look.neon * look.neon
    if light.on:
        halo = tex.lod(u2, v, math.log2(16 * tpf))[..., 3:4] * 0.5 * lit[..., None]
        glow = np.where(lit[..., None] > 0.002, np.concatenate([lit_rgb * np.ones_like(halo), np.ones_like(halo)], -1) * halo + glow * (1 - halo), glow)
    if edge_pad is not None:
        room = np.minimum(np.minimum(u, 1 - u) * size[0], np.minimum(v, 1 - v) * size[1])
        glow = glow * _smoothstep(0, edge_pad * 0.85, room)[..., None]
    out = t + glow * (1 - t[..., 3:4])
    out[~keep] = 0
    # premultiplied, 8-bit, as the GPU writes it; read back straight, top row first
    pm = np.round(np.clip(out, 0, 1) * 255)
    a = pm[..., 3:4]
    straight = np.where(a > 0, np.round(np.minimum(pm[..., :3] * 255 / np.maximum(a, 1), 255)), 0)
    rgba = np.concatenate([straight, a], -1).astype(np.uint8)
    return Image.fromarray(np.flipud(rgba), 'RGBA')


def pad_art(art: Image.Image, texels_per_film: float, film_pad: float = 30) -> tuple[Image.Image, float]:
    """Any art with room round it for its light (the plugin's art look): 30
    film px, about what the sign gives its words. Returns it and the pad (texels)."""
    pad = math.ceil(film_pad * texels_per_film)
    out = Image.new('RGBA', (art.width + pad * 2, art.height + pad * 2), (0, 0, 0, 0))
    out.paste(art.convert('RGBA'), (pad, pad))
    return out, pad


# ----------------------------------------------------------------------------
# 3. The lab's chunky pixels: cookbook/shaders/pixel.frag (optional)
# ----------------------------------------------------------------------------

def pixelate(image: Image.Image, scale: float, size: float = 2, steps: int = 48, dither: float = 0.22,
             vignette: float = 1, scanlines: float = 1) -> Image.Image:
    a = np.flipud(np.asarray(image.convert('RGBA'), dtype=np.float64) / 255)
    h, w = a.shape[:2]
    cell = max(size * scale, 1)
    bw, bh = max(1, round(w / cell)), max(1, round(h / cell))
    jj, ii = np.meshgrid(np.arange(h), np.arange(w), indexing='ij')
    cx = np.floor((ii + 0.5) / w * bw)
    cy = np.floor((jj + 0.5) / h * bh)
    uv_x = (cx + 0.5) / bw
    uv_y = (cy + 0.5) / bh
    src = a[np.clip((uv_y * h).astype(int), 0, h - 1), np.clip((uv_x * w).astype(int), 0, w - 1)]

    def eotf(c):
        return np.where(c <= 0.04045, c * 0.0773993808, (c * 0.9478672986 + 0.0521327014) ** 2.4)

    def oetf(c):
        return np.where(c <= 0.0031308, c * 12.92, np.power(np.maximum(c, 0), 0.41666) * 1.055 - 0.055)
    c = eotf(src[..., :3])
    d = np.mod(cx + np.mod(cy, 2) * 2, 4) / 4 - 0.375
    q = np.stack([uv_x - 0.5, uv_y - 0.5], -1)
    vig = 1 - _smoothstep(0.22, 0.72, np.hypot(q[..., 0] * 0.93, q[..., 1]))
    c = c * (1 + ((1 + (0.56 - 1) * vignette) - 1) * (1 - vig))[..., None]
    o = oetf(c)
    o = np.floor(np.maximum(o, 0) * steps + (d * dither)[..., None]) / steps
    line = (np.mod((jj + 0.5) / scale, 3) >= 2).astype(np.float64)
    o = o + (np.array([0.043, 0.063, 0.094]) - o) * (line * 0.08 * scanlines)[..., None]
    out = np.concatenate([np.clip(o, 0, 1), src[..., 3:4]], -1)
    return Image.fromarray(np.flipud(np.round(out * 255)).astype(np.uint8), 'RGBA')


# ----------------------------------------------------------------------------

def _main():
    ap = argparse.ArgumentParser(description='LOTL Splat in Python: a word, or any art, on the neon tube.')
    sub = ap.add_subparsers(dest='cmd', required=True)
    w = sub.add_parser('word', help='a word as the rainbow sign splats it')
    w.add_argument('word')
    w.add_argument('out')
    w.add_argument('--color', default='#be7342', help='its colour (every other letter a fifth darker)')
    w.add_argument('--height', type=float, default=135, help='letter height, CSS px (the site: 135)')
    a = sub.add_parser('art', help='any image (a logo, an icon) on the tube')
    a.add_argument('image')
    a.add_argument('out')
    a.add_argument('--height', type=float, default=None, help='CSS px tall (default: the image at 2.4 px a CSS px)')
    for p in (w, a):
        p.add_argument('--scale', type=float, default=2, help='output px a CSS px')
        p.add_argument('--font', default=SF_PRO)
        p.add_argument('--pixelate', action='store_true', help="the lab's chunky pixels on top")
    args = ap.parse_args()
    if args.cmd == 'word':
        face = Face(args.font)
        letters = sign_word(args.word, [args.color, shade(args.color)], face)
        img = tube(letters, BAND_PX / args.height, args.scale, light=Light(reach=args.height * 1.1))
    else:
        art = Image.open(args.image).convert('RGBA')
        tpf = 2.4 if args.height is None else art.height / args.height
        padded, pad = pad_art(art, tpf)
        img = tube(padded, tpf, args.scale, edge_pad=pad, light=Light(reach=min(art.height / tpf, 140) * 0.45 * 1.1))
    if args.pixelate:
        img = pixelate(img, args.scale)
    img.save(args.out)
    print(args.out, img.size)


if __name__ == '__main__':
    _main()
