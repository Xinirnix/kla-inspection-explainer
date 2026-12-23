# KLA inspection explainers

**[Open the live site](https://xinirnix.github.io/kla-inspection-explainer/)**

Interactive 3D walkthroughs of how KLA (formerly KLA-Tencor) inspection systems find defects, from a bare wafer to a packaged chip. Each page is a cinematic, step-by-step scene in the style of an operator walkthrough, and every control drives a live optics, metrology or throughput model, never a baked video. Facts come from KLA's own product descriptions; any value KLA does not state is marked **[assumed]** on the page and in the code.

```
npm install
npm run dev      # http://localhost:5173 (landing page), /surfscan/, /icos/ ...
npm run build    # static multi-page site in dist/
```

Every push to `main` builds and deploys the site to GitHub Pages (`.github/workflows/pages.yml`).

## Layout

```
index.html                 landing page (cards are generated from src/*/meta.js)
src/hub/                   landing page script and style
src/shared/base.css        colour tokens, fonts, buttons, .hub-link
src/shared/story.css       the walkthrough HUD: chapter + step title, step tracker, prompt, control bar
src/shared/viewer.js       renderer, lights, GLB loader, JS material rules, camera fly-to, step controller
<slug>/index.html          one explainer page per top-level folder
src/<slug>/                that explainer's code: main.js, model.js, scene.js, meta.js, <slug>.glb
tools/blender/             headless Blender scripts (pip install bpy) that build each GLB
vite.config.js             auto-registers every <slug>/index.html as a build input
```

## 3D models

Parts are modelled with scripted Blender, headless (`pip install bpy`, Python 3.13), and exported to GLB:

```
python3 tools/blender/surfscan.py src/surfscan/surfscan.glb
python3 tools/blender/icos.py     src/icos/icos.glb
```

Every part is parented to a `G_<group>` empty; the page animates those empties. Only geometry and a baked ambient-occlusion map come from the GLB. Colours, metalness, roughness and glow are set in JS (the `MATERIALS` rules in each `scene.js`), so they can be tuned without re-running Blender.

## Shared viewer

`src/shared/viewer.js` gives every walkthrough the clean-room floor, backdrop, lights and glow, centres the subject in the part of the screen the panels leave free, and keeps labels off the panels and off each other (mark an extra floating panel with `data-hud`). Colours made with `glow(hex, k)` shine through the bloom pass; surfaces are capped at light grey. Bloom and then resolution are dropped when frames get slow; `?q=high` or `?q=low` pins the quality. `#step-3` in the address opens that step.

## Adding an explainer

Same as crossfixx-explainer: create `<slug>/index.html` (script `/src/<slug>/main.js`, a `← All` hub link), put the code in `src/<slug>/`, add `src/<slug>/meta.js` with `title`, `summary`, `tags`, `group` (`start`, `wafer`, `metro`, `pack` or `ref`: the section on the landing page), `order` (also the order the "Next tool" button follows) and an optional `thumb`. No shared file needs editing. Use relative links between pages (`../`), because the site is served under `/kla-inspection-explainer/`.

## Search engines and link previews

`vite.config.js` adds, per page, a meta description, canonical URL, Open Graph / Twitter preview
(`public/og/<slug>.jpg`, 1200×630), JSON-LD structured data and a `<noscript>` text block, all from
`src/<slug>/meta.js`. The build also writes `sitemap.xml` and `robots.txt`. To verify the site in
Google Search Console with the HTML-tag method, paste the tag's `content` value into
`GOOGLE_SITE_VERIFICATION` in `vite.config.js` and push.

## KLA's own videos and product pages

Each explainer has a "The real tool" button (`src/shared/kla-media.js`). It opens KLA's official product video in KLA's own player (SproutVideo, the same embed kla.com uses) and links to KLA's product pages. No KLA images or video files are stored in this repo. To add a video, copy the `embedUrl` from the video page on kla.com/videos into `VIDEOS` and list it under the page's slug in `MEDIA`.
