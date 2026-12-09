"""
Checks the Python reference (lotl_splat.py) against what the plugin draws:
each fixture in fixtures/ was made by the plugin's own code with the
settings in fixtures/fixtures.json. Run it after porting, too: point
--render at your port's outputs (same names) to see how close yours is.

    python3 check.py                 # the Python reference against the plugin
    python3 check.py --render DIR    # PNGs you rendered (same names) against the plugin

Writes the reference's renders and x4 difference pictures to ./out/.
"""
import argparse
import json
import math
import pathlib

import numpy as np
from PIL import Image

import lotl_splat as ls

HERE = pathlib.Path(__file__).parent
FIX = HERE / 'fixtures'


def on_white(img: Image.Image) -> np.ndarray:
    a = np.asarray(img.convert('RGBA'), dtype=np.float64)
    alpha = a[..., 3:4] / 255
    return a[..., :3] * alpha + 255 * (1 - alpha)


def compare(mine: Image.Image, theirs: Image.Image) -> dict:
    if mine.size != theirs.size:
        return {'size': f'{mine.size} vs {theirs.size}'}
    a, b = on_white(mine), on_white(theirs)
    err = np.abs(a - b).max(-1)
    ink = (a.min(-1) < 251) | (b.min(-1) < 251)
    e = err[ink]
    ma = np.asarray(mine.convert('RGBA'))[..., 3] > 128
    mb = np.asarray(theirs.convert('RGBA'))[..., 3] > 128
    iou = (ma & mb).sum() / max((ma | mb).sum(), 1)
    return {
        'mean on ink': round(float(e.mean()), 2) if e.size else 0,
        'p99': int(np.percentile(e, 99)) if e.size else 0,
        'over 8': f'{(e > 8).mean() * 100:.2f}%' if e.size else '0%',
        'over 32': f'{(e > 32).mean() * 100:.2f}%' if e.size else '0%',
        'letters overlap (IoU)': round(float(iou), 4),
    }


def diff_picture(mine: Image.Image, theirs: Image.Image) -> Image.Image:
    d = np.abs(on_white(mine) - on_white(theirs)) * 4
    return Image.fromarray(np.clip(255 - d, 0, 255).astype(np.uint8), 'RGB')


def render(name: str, spec: dict, face: ls.Face) -> Image.Image:
    if spec['kind'] == 'letters':
        lines = [ls.Line(l['word'], tuple(l['center']), tuple(l['room'])) for l in spec['lines']]
        return ls.splat_letters(lines, spec['width'], spec['height'], spec['colors'], spec['frame'] / 24, spec['hold'], spec['scale'], face)
    if spec['kind'] == 'pixel':
        p = spec['pixel']
        return ls.pixelate(Image.open(FIX / f"{spec['input']}.png"), spec['scale'], p['size'], p['steps'], p['dither'], p['vignette'], p['scanlines'])
    letters = Image.open(FIX / f"{spec['input']}.png")
    tpf = spec['texelsPerFilm']
    look = ls.Look(**{k: spec['look'][k] for k in ('jitter', 'fringe', 'glow', 'scan', 'grain', 'see', 'neon')})
    lt = spec['light']
    w = letters.width / tpf
    light = ls.Light(on=lt['on'], x=-w / 2 + w * lt['at'], y=lt['rise'] * spec['reach'] / 1.1, reach=spec['reach'], color=lt['color'])
    return ls.tube(letters, tpf, spec['scale'], look, spec['tick'], light, spec['pad'] if spec['edge'] else None)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--render', help='a folder of your own renders, named as the fixtures')
    ap.add_argument('--font', default=ls.SF_PRO)
    args = ap.parse_args()
    specs = json.loads((FIX / 'fixtures.json').read_text())
    out = HERE / 'out'
    out.mkdir(exist_ok=True)
    face = ls.Face(args.font)
    for name, spec in specs.items():
        theirs = Image.open(FIX / f'{name}.png')
        if args.render:
            mine = Image.open(pathlib.Path(args.render) / f'{name}.png')
        else:
            mine = render(name, spec, face)
            mine.save(out / f'{name}.png')
        result = compare(mine, theirs)
        if 'size' not in result:
            diff_picture(mine, theirs).save(out / f'{name}-diff.png')
        print(f'{name:24s} {result}')


if __name__ == '__main__':
    main()
