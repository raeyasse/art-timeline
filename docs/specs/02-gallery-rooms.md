# SPEC-02 — Walkable rooms with paintings

- **Branch:** `feature/gallery-rooms` · **Lane:** D · **Wave:** 2 · **Model:** Opus for controls/collision wiring, Sonnet for the rest
- **Requirements:** FR-2, FR-3, FR-4, FR-5, FR-6, FR-7, FR-10, FR-13, FR-15, NFR-1, NFR-2, NFR-3, NFR-12
- **Depends on:** SPEC-00 findings, SPEC-01 merged, SPEC-04a merged
- **Approval:** required
- **Status:** done (as built: also added `core/rooms-state.js`; see X6)

## Goal
After hold-to-enter, the visitor clicks to start, walks through five era rooms in order, and sees that era's paintings on the walls.

## Behavior
1. Replace the placeholder `scripts/gallery/main.js` from SPEC-04a. On `landing:enter`: show `#gallery-root`, then `await import("./shell/app.js")` and start it. Three.js must not be requested before this. For development, `?enter` in the URL fires the same start without the hold (remove nothing else from the landing).
2. Replace the placeholder content of `#gallery-root` with: a container for the canvas, a HUD container, and a crosshair element. All new CSS goes in `styles/gallery.css`, every selector scoped under `#gallery-root` (the old `.gallery-*` names from v1 must not be reused unscoped).
3. `shell/scene.js`: `WebGLRenderer` (antialias, `setPixelRatio(Math.min(devicePixelRatio, 2))`), `PerspectiveCamera(70)`, ambient light plus one light per room; resize handler.
4. `shell/rooms.js`: floor, ceiling and wall meshes from `roomLayout()`; one shared material per surface type; era label (`CanvasTexture`, text from `ERAS[i].label` + `dates`) above each doorway and on the entry wall.
5. `shell/paintings.js`: for each slot from `hangingSlots()`, a frame (thin box) and a plane. Texture from `iiifUrl(imageId, "400,")` with `crossOrigin = "anonymous"` (or the fallback chosen in SPEC-00). While loading: neutral-colored plane at slot size. On load: resize plane + frame with `fitInSlot(img.width / img.height, slot)`. On error: placeholder "Image unavailable" texture.
6. Lazy loading: room *i*'s artworks are fetched when the visitor is in room *i − 1*, *i* or *i + 1*. Room 0 loads at start.
7. `shell/controls.js`: `PointerLockControls` from `three/addons/controls/PointerLockControls.js`; key state as a `Set` of `KeyboardEvent.code`; each frame `velocityFromKeys` → `stepPosition` → `resolveMovement` → set camera x/z. Eye height 1.6 m. Movement only while the pointer is locked.
8. `shell/hud.js` (HTML): start card with control instructions (FR-13); loading chip while a room in range is loading; "Room n of 5 — <Era>" chip updating as the visitor crosses rooms. Text via `textContent` only.
9. `shell/app.js`: render loop; stats panel from `three/addons/libs/stats.module.js` only with `?debug`.

## Acceptance criteria
- AC1 — `npm test` still green (no core changes without tests).
- AC2 — MT-02/MT-03: walk all rooms; can't pass walls; can pass doorways (owner, manual).
- AC3 — MT-05: paintings at correct aspect, framed, none overlapping, none on doorways (Chrome screenshot per room + owner).
- AC4 — MT-06: each room's wall label and HUD chip are correct.
- AC5 — MT-13: ≥ 50 fps in a fully loaded room with `?debug` (owner, manual).
- AC6 — Network tab: at most one API search request per room per session; no `three` request before entering.
- AC7 — No console errors during MT-02…MT-06.

## Files touched
Modified: `index.html` (`#gallery-root` content and `gallery.css` link only), `scripts/gallery/main.js`. New: `styles/gallery.css`, `scripts/gallery/shell/{app,scene,rooms,paintings,controls,hud}.js`.

## Out of scope
Zoom/info panel (SPEC-03); desktop-only card, error retry, exit (SPEC-04b).
