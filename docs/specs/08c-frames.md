# SPEC-08c — Gilded frames by era, mats for works on paper

- **Branch:** `feature/frames` · **Lane:** N · **Round:** 3 · **Wave:** 2 · **Model:** Sonnet
- **Requirements:** FR-24, NFR-1
- **Depends on:** SPEC-08a merged (era styles, environment reflections); runs in parallel with SPEC-08b
- **Approval:** required
- **Status:** draft

## Goal
Plain box frames become real molded frames in gold leaf, styled per era, and works on paper get a cream mat, as in museums.

## Frame styles (from `core/era-style.js`)

| Style | Used for | Profile (cross-section) | Face width |
|---|---|---|---|
| `gilt-ornate` | Baroque, Rococo | deep cove + raised bead + outer lip | ~0.14 m |
| `gilt-classic` | Early/High Renaissance, Romanticism | stepped flat with a bead | ~0.09 m |
| `slim` | Impressionism | narrow rounded gilt or dark wood | ~0.05 m |

Frame width also scales slightly with painting size (bigger painting, wider frame, within ±30%).

## Behavior
1. **Profiles** are pure point lists in `core/frame-profiles.js` with tests (closed shapes, widths per style, scaling rule).
2. **Frame geometry** (`shell/frames.js`): the profile swept around the picture rectangle as four mitered pieces (45° corners), or an equivalent approach that gives clean mitered corners. Built when the painting's final size is known (after the texture loads), replacing the current box. One geometry per painting is fine (82 total); reuse when sizes match.
3. **Gilt material:** `MeshStandardMaterial`, metalness ~1, roughness ~0.3–0.4, warm gold colour, reflecting the environment from SPEC-08a. `slim` may use a dark-wood option if it looks better; report the choice.
4. **Mats:** works on paper get a cream mat (`#f1ead8`, ~0.06–0.10 m border) between frame and picture. Add `artwork_type_title` to the search fields in `core/eras.js` and treat "Print", "Drawing and Watercolor", "Photograph" and "Book" as works on paper (`core` function `needsMat(artworkTypeTitle)` with tests). Update `eras.test.js` accordingly: the v1 byte-identical URL test is retired by this owner-approved change; keep tests that each URL encodes its own range and the field list.
5. **Final size exposure:** each painting exposes its final outer rect (picture + mat + frame) for SPEC-08b's picture lights (e.g. an `onSized` callback or a `getPlacement(painting)` function); document it in JSDoc.
6. Keep: slot positions, `fitInSlot` fitting, placeholder, 400/843 px swap on zoom, hover gold outline (it must follow the new frame's outer edge), picking, and the 0.03 m clearance from the wall face (deeper frames: adjust so the back still clears the wall).

## Acceptance criteria
- AC1 — `frame-profiles.test.js`, `needsMat` tests, updated `eras.test.js`; `npm test` green.
- AC2 — 👤 Baroque and Rococo frames look ornate, Renaissance and Romanticism classic, Impressionism slim; corners are cleanly mitered.
- AC3 — 👤 Prints/drawings show a cream mat; paintings don't.
- AC4 — 👤 Gold reflects softly (not flat yellow); hover outline matches the frame; zoom still works.
- AC5 — 👤 No flicker against the wall; ≥ 50 fps with `?debug`.

## Files touched
New: `scripts/gallery/core/frame-profiles.js`, `tests/frame-profiles.test.js`, `scripts/gallery/shell/frames.js`. Modified: `scripts/gallery/shell/paintings.js`, `scripts/gallery/shell/zoom.js` (hover outline size only), `scripts/gallery/core/eras.js` (fields), `scripts/gallery/core/aic-api.js` (`normalizeArtwork` keeps `artworkType`), `tests/eras.test.js`, `tests/aic-api.test.js`.

## Out of scope
Lights (SPEC-08b), architecture (SPEC-08a), carved 3D ornament (relief via profile only).
