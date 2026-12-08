# SPEC-00 — Spike: AIC images as Three.js textures

- **Branch:** `spike/texture-cors` (throwaway — findings are kept, code may not be)
- **Requirements:** risk R1, assumption A3, ADR-001
- **Approval:** not required
- **Status:** approved

## Goal
Prove (or disprove) that an AIC IIIF image can be used as a WebGL texture from GitHub Pages / localhost, and that `thumbnail.width/height` gives the right aspect ratio.

## Behavior
1. `spike.html` with an import map pinning Three.js; one plane, one camera, OrbitControls.
2. Fetch one known artwork (e.g. id 27992, *A Sunday on La Grande Jatte*) with `fields=id,title,image_id,thumbnail`.
3. Load `https://www.artic.edu/iiif/2/{image_id}/full/400,/0/default.jpg` with `TextureLoader` and `crossOrigin = "anonymous"`.
4. Size the plane from `thumbnail.width / thumbnail.height`.
5. Log success / error to the console; show it on the page.

## Acceptance criteria
- AC1 — Texture renders on the plane with no CORS / "tainted" error (manual, Chrome + Firefox).
- AC2 — Plane aspect ratio visually matches the painting.
- AC3 — Response headers recorded in the AI log (`Access-Control-Allow-Origin` present or not).
- AC4 — Decision written: proceed with textures **or** fall back (CSS3DRenderer with `<img>`).

## Files touched
`spike/spike.html` (deleted or kept under `spike/` after the decision).

## Out of scope
Controls, rooms, layout, tests.
