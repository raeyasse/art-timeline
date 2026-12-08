# SPEC-02 — Walkable rooms with paintings

- **Branch:** `feature/gallery-room` (one room) → `feature/gallery-rooms` (all five)
- **Requirements:** FR-2, FR-3, FR-4, FR-5, FR-6, FR-7, FR-10, FR-13, FR-15, NFR-1, NFR-2, NFR-3, NFR-12
- **Depends on:** SPEC-00, SPEC-01
- **Approval:** required
- **Status:** draft

## Goal
After the landing page, the visitor clicks to start, walks through five era rooms in order, and sees that era's paintings hung on the walls.

## Behavior
1. `index.html`: add an import map (pinned `three` + `three/addons/`) before any module script; add `<div id="gallery-root">` (canvas + HUD) hidden by default; add `<script type="module" src="scripts/gallery/main.js">`. Landing markup unchanged.
2. `gallery/main.js`: waits for the `landing:enter` event (for this spec, a temporary `?gallery` URL flag also starts it, so the gallery can be developed before SPEC-04 wires the landing). On start: shows `#gallery-root`, then `await import("./shell/app.js")`. Three.js must not be requested before this.
3. `shell/scene.js`: `WebGLRenderer` (antialias, `setPixelRatio(Math.min(devicePixelRatio, 2))`), `PerspectiveCamera(70)`, ambient light + one light per room; resize handler.
4. `shell/rooms.js`: floor, ceiling and wall meshes from `roomLayout()`; one shared material per surface type; era label (`CanvasTexture`, text from `ERAS[i].label` + `dates`) above each doorway and on the entry wall.
5. `shell/paintings.js`: for each slot from `hangingSlots()`, a frame (thin box) and a plane. Texture from `iiifUrl(imageId, "400,")` with `crossOrigin = "anonymous"`. While loading: neutral-colored plane at slot size. On load: resize plane + frame with `fitInSlot(img.width / img.height, slot)`. On error: placeholder "Image unavailable" texture.
6. Lazy loading: room *i*'s artworks are fetched when the visitor is in room *i − 1*, *i* or *i + 1*. Room 0 loads at start.
7. `shell/controls.js`: `PointerLockControls`; key state as a `Set` of codes; each frame `velocityFromKeys` → `stepPosition` → `resolveMovement` → set camera x/z. Eye height 1.6 m. Movement only while pointer is locked.
8. HUD (`shell/hud.js`, HTML): start card with control instructions (FR-13); loading chip while a room in range is loading; "Room n of 5 — <Era>" chip updating as the visitor crosses rooms.
9. `shell/app.js`: render loop; stats.js panel only with `?debug`.

## Acceptance criteria
- AC1 — `npm test` still green (no core changes without tests).
- AC2 — MT-02/MT-03: walk all rooms; can't pass walls; can pass doorways.
- AC3 — MT-05: paintings at correct aspect, framed, none overlapping, none on doorways.
- AC4 — MT-06: each room's wall label and HUD chip are correct.
- AC5 — MT-13: ≥ 50 fps in a fully loaded room (`?debug`).
- AC6 — Network tab: at most one API search request per room per session; no `three` request before the gallery starts.
- AC7 — No console errors during MT-02…MT-06.

## Files touched
Modified: `index.html` (import map, gallery root, module script only). New: `styles/gallery.css`, `scripts/gallery/main.js`, `scripts/gallery/shell/{app,scene,rooms,paintings,controls,hud}.js`.

## Out of scope
Zoom/info panel (SPEC-03); wiring hold-to-enter and removing the timeline (SPEC-04); desktop-only notice (SPEC-04).
