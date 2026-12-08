# SPEC-00 — Spike: AIC images as Three.js textures

- **Branch:** `spike/texture-cors` (throwaway — findings are kept, code may not be) · **Lane:** A · **Wave:** 1 · **Model:** Sonnet
- **Requirements:** risk R1, assumption A3, ADR-001, ADR-007
- **Approval:** not required
- **Status:** approved

## Goal
Prove (or disprove) that an AIC IIIF image, requested exactly the way v1 does, can be used as a WebGL texture from localhost / GitHub Pages, and that the loaded image's size gives the correct aspect ratio.

## Behavior
1. `spike/spike.html` with an import map pinning Three.js; one plane, one camera, OrbitControls.
2. Call v1's Renaissance URL (copied from `CENTURIES[0].url`) and take the first result with an `image_id`.
3. Load v1's `IIIF(image_id, "400,")` URL with `TextureLoader` and `crossOrigin = "anonymous"`.
4. When loaded, size the plane from `texture.image.width / texture.image.height`.
5. Log success / error to the console and on the page.

## Acceptance criteria
- AC1 — Texture renders on the plane with no CORS / "tainted" error (manual, Chrome + Firefox).
- AC2 — Plane aspect ratio visually matches the painting.
- AC3 — Response headers recorded in the AI log (`Access-Control-Allow-Origin` present or not).
- AC4 — Decision written: proceed with textures **or** fall back (CSS3DRenderer with `<img>`).

## Files touched
`spike/spike.html`, `docs/spikes/00-findings.md` (findings, headers, decision, screenshot paths), `screenshots/04-implementation/00-spike-*.png`.

## Out of scope
Controls, rooms, layout, tests.
