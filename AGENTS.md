# For coding agents

This repo is a Figma plugin and a recipe for one look: labofthelost.com's stretched-word splat on its neon tube, scan lines built in.

## If you were sent here to put the look in another project

Read [COOKBOOK.md](COOKBOOK.md). It covers:

- the look's units and every constant, step by step
- the shader that is the reference ([`cookbook/shaders/tube.frag`](cookbook/shaders/tube.frag))
- a CPU reference in Python ([`cookbook/reference/lotl_splat.py`](cookbook/reference/lotl_splat.py))
- an SVG-filter version for plain web pages ([`cookbook/web/svg-filter.html`](cookbook/web/svg-filter.html))
- porting notes for Metal, Android, Unity, Godot and the rest

When your port renders, check it against the fixtures:

```bash
python3 cookbook/reference/check.py --render path/to/your/renders
```

## If you're working on the plugin itself

- Build it with `npm install && npm run build` (into `dist/`). Check types with `npm run typecheck`.
- `npm run dev` serves `dev/harness.html`, the plugin against a mock of Figma's API, on port 5199.
- `src/site/` holds copies of the site's own splat code. Don't edit them here; refresh them with `npm run sync-site -- <path to a lotl-web checkout>`.
- The shaders live in `cookbook/shaders/` and the plugin imports them as text, so the cookbook and the plugin never drift apart.
- If you change the tube, the letters or the pixel pass:
  1. Regenerate the fixtures with `npm run compare -- <lotl-web checkout>`, then open `/dev/compare.html?fixtures` on the dev server.
  2. Copy them from `dev/out/` into `cookbook/reference/fixtures/`.
  3. Re-run `python3 cookbook/reference/check.py`, and update the reference if it moves.
