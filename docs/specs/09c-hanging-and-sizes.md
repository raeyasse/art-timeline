# SPEC-09c — Hanging height, real sizes, frame shadows

- **Branch:** `feature/hanging` · **Lane:** Q · **Round:** 4 · **Wave:** 1 · **Model:** Sonnet
- **Requirements:** FR-28
- **Depends on:** round 3 merged (it is); runs in parallel with SPEC-09a and SPEC-09b
- **Approval:** required
- **Status:** draft

## Goal
Give the paintings breathing room and variety: hang them clear of the wainscot, size them from the real artwork's dimensions so a small panel looks small and an altarpiece looks large, and ground each frame on the wall with a soft shadow. Also closes reviewer finding **F7** (extreme images are stretched).

## Behavior
1. **Hanging band:** raise the minimum frame bottom from 0.82 m to about **1.0 m** (`MIN_OUTER_BOTTOM` in `core/frame-profiles.js`); keep the frame top ≤ 3.45 m so the brass fixture stays below the architrave (3.55 m). Keep the eye-level centre (≈ 1.6 m) when the painting fits; `hangCenterY` raises it only when needed.
2. **Real sizes:**
   - First, **verify the data** with one `curl` to the AIC API (curl works; only browsers on localhost get 403): check that `dimensions_detail` exists on artworks and what it holds (height/width in cm, and how often it's empty across one era's 20 results). Put the finding in your plan. Don't build on the field until it's confirmed.
   - If it's there: add it to the search fields in `core/eras.js`; pure function in `core/layout.js` turns centimetres into metres at **1:1 scale**, then clamps: longest picture side ≥ 0.45 m (small works stay readable), width ≤ 2.0 m, height ≤ the hanging band minus the frame.
   - If it's missing or empty for a work: deterministic variation, 75–100% of the slot-fit size, seeded by the artwork id (same size on every visit).
3. **Shape from the image, scale from the data:** the picture's aspect ratio always comes from the image itself; dimensions only set the scale. Never stretch: replace the `[0.3, 3]` aspect clamp in `fitInSlot` with a fit that scales both sides together (F7).
4. **Frame drop shadow:** a soft shadow on the wall behind each frame, slightly larger than the frame and offset ~2–3 cm downward (light comes from the fixture above). One shared gradient texture, one `InstancedMesh`, about 25% peak darkness, placed between the wall face and the SPEC-09b wall glow (shadow at ~0.01 m, glow stays at 0.015 m). Sized from each painting's final outer rect. It must not catch raycasts.
5. Hover outline, zoom, picking, mats and the picture lights (which follow `onSized`) keep working with the new sizes.

## Acceptance criteria
- AC1 — `npm test` green. Tests first for: hanging band limits (bottom ≥ 1.0, top ≤ 3.45) for very tall, very wide and tiny works; cm → m conversion and clamps; deterministic fallback (same id → same size, range 75–100%); aspect is never altered, including 0.1 and 10 (F7); the eras.js field list.
- AC2 — 👤 No frame bottom near the chair rail; walls show clear variety in sizes and nothing overlaps.
- AC3 — 👤 Known small and large works look plausibly sized next to each other (report two examples from the data with their cm values).
- AC4 — 👤 Every frame has a soft shadow below it; no dark edges or flicker.
- AC5 — 👤 ≥ 50 fps with `?debug`.

## Files touched (Lane Q owns)
`scripts/gallery/core/frame-profiles.js` + test, `scripts/gallery/core/layout.js` + test, `scripts/gallery/core/eras.js` + test (search fields only), `scripts/gallery/core/aic-api.js` + test (normalising the new field only), `scripts/gallery/shell/paintings.js`, `scripts/gallery/shell/frames.js` (or a new `shell/frame-shadows.js`). If you need `app.js`, wait until Lane O is merged and rebase. Stop and report if you need any other file.

## Out of scope
Wall glow and picture-light look (SPEC-09b), furniture (SPEC-09a), changing slot counts or spacing in `floor-plan.js`.
