# Harwinder Singh, 3D portfolio

One cable connects five machines, and each machine is one project. On a computer you scroll along the cable in real 3D. On phones
and tablets the same scene is shown as finished, sharp pictures, and no 3D files are downloaded.

## Start it

```
npm install
npm run dev        # http://localhost:4316
npm run build      # finished site in dist/
npm run preview    # finished site on http://localhost:4317
npm test           # quick tests
```

The site is online at https://harwindersingh2482.github.io/. Every push to `main` runs the tests, builds the site and puts it online
(`.github/workflows/deploy.yml`). `dist/` is a plain static site, so any other static host works too. If the address changes, change
`SITE` in `tools/html.mjs` and run `node tools/html.mjs`, because link previews need the complete address.

## Change something

| What | Where | Then run |
| --- | --- | --- |
| Words, links, jobs, courses | `tools/html.mjs` | `node tools/html.mjs` |
| Colours, spacing | `src/styles/main.css` | nothing |
| Which logos exist | `MARKS` in `tools/logos.mjs` | `node tools/logos.mjs`, `node tools/assets.mjs`, `node tools/html.mjs` |
| Which logo is on which 3D key | `logo_keys(...)` in `blender/build.py` | everything below |
| How the machines move | `src/scene/motion.ts` (times and curves), `src/scene/rig.ts` (parts, mouse) | `npm test` |
| Camera for each chapter | `src/poses.json` | wide stills, `node tools/poster.mjs` |
| The 3D models | `blender/build.py` | everything below |

Full rebuild of the 3D part (Blender 5.3):

```
node tools/logos.mjs                                  # logo sheets for the scene and the page
blender -b --factory-startup -P blender/build.py      # models -> portfolio.blend
blender -b blender/portfolio.blend -P blender/bake.py # light
node tools/assets.mjs                                 # small web files
blender -b blender/portfolio.blend -P blender/stills.py -- tall   # pictures for phones
blender -b blender/portfolio.blend -P blender/stills.py -- wide   # pictures for landscape tablets
blender -b --factory-startup -P blender/caps.py       # empty key caps for the skills section
node tools/stills.mjs
node tools/poster.mjs                                 # opening picture, needs `npm run dev`
```

## Who sees what

The rule is in `src/policy.ts`. Live 3D needs a window of at least 1100 x 560 that is clearly wider than tall (5:4), a mouse, a working graphics card, and neither
"reduce motion" nor "save data" switched on. Everyone else gets the pictures. If the 3D fails while loading, or the graphics card
fails twice, the page switches to the pictures and keeps the reader's place.

## Logos

The logos are shown unchanged, only to name tools Harwinder works with. They belong to their owners, and nothing here claims a partnership.

| Source | Licence of the collection | Used for |
| --- | --- | --- |
| `@iconify-json/logos` (gilbarbara/logos) | CC0 | most tools |
| `@iconify-json/simple-icons` | CC0 | GitHub, Google Sheets, HubSpot and others |
| `@iconify-json/devicon` | MIT | some developer tools |
| `@lobehub/icons-static-svg` | MIT | AI companies and models |
| svgl.app, files in `blender/logos/` | MIT | Remotion, Microsoft Excel |
| Harwinder's own projects, files in `blender/logos/` | own | Syllorbit, Harvionyx, Vyntravio |
| Copied from the Harvionyx website, files in `blender/logos/` | logos of those companies | Apollo.io, Recruitly |

The licences cover the drawings, not the trademarks. Names without a logo in any of these collections stay plain text: FAISS,
faster-whisper, CTranslate2, McKinsey, CloudDevOpsHub, Outskill, Guru Nanak Dev University, Auto Workforces, The Knowledge Academy.

The typeface is Mona Sans (SIL Open Font License, `licences/mona-sans-OFL.txt`).

## Checks

With `npm run build` and `npm run preview` running:

- `node tools/qa-live.mjs`: fast jumps, clicks on keys and reels, lost graphics card, missing files, reduced motion, which device downloads what
- `node tools/qa-sizes.mjs`: layout on 25 screen sizes
- `node tools/qa-poster.mjs`: the opening picture against the first 3D frame
- `node tools/qa-access.mjs`: accessibility rules and keyboard use
- `node tools/qa-speed.mjs desktop` / `mobile`: Lighthouse, three runs
