# SPEC-02 — Walkable rooms with paintings

- **Branch:** `feature/gallery-room` (one room) → `feature/gallery-rooms` (all five)
- **Requirements:** FR-2, FR-3, FR-4, FR-5, FR-6, FR-7, FR-10, FR-13, FR-15, NFR-1, NFR-2, NFR-3
- **Depends on:** SPEC-00, SPEC-01
- **Approval:** required
- **Status:** draft

## Goal
A visitor opens `gallery.html`, clicks to start, walks through five era rooms in order, and sees that era's paintings hung on the walls.

## Behavior
1. `gallery.html`: full-window canvas, HUD container, import map with pinned `three` + `three/addons/`, `stats.js` loaded only when URL has `?debug`.
2. `shell/scene.js`: `WebGLRenderer` (antialias, `setPixelRatio(min(devicePixelRatio, 2))`), `PerspectiveCamera(70)`, ambient + one directional light per room; resize handler.
3. `shell/rooms.js`: builds floor, ceiling and wall meshes from `roomLayout()`; shares one material per surface type; era label (`CanvasTexture`) above each doorway and on the entry wall.
4. `shell/paintings.js`: for each `Placement`, a thin dark frame (box) and a plane with the texture from `iiifUrl(imageId, 400)`; while loading, plane shows a neutral color; on error, a placeholder "Image unavailable" texture.
5. Lazy loading: room *i*'s artworks are fetched when the visitor is in room *i − 1*, *i* or *i + 1*. Room 0 loads at start.
6. `shell/controls.js`: `PointerLockControls`; key state as a `Set`; each frame: `velocityFromKeys` → `stepPosition` → `resolveMovement` → set camera x/z. Eye height 1.6 m. Movement paused when pointer is not locked.
7. HUD: start card with control instructions (FR-13); loading chip while any room in range is loading; "Room n of 5 — <Era>" chip updating as the visitor crosses rooms.

## Acceptance criteria
- AC1 — `node --test` still green (no core changes without tests).
- AC2 — MT-02/MT-03: walk all rooms, can't pass walls, can pass doorways.
- AC3 — MT-05: paintings at correct aspect, none overlapping, none on doorways.
- AC4 — MT-06: each room's label + HUD chip correct.
- AC5 — MT-13: ≥ 50 fps with a fully loaded room (`?debug`).
- AC6 — Network tab: at most one API request per room per session.
- AC7 — No console errors during MT-02…MT-06.

## Files touched
New: `gallery.html`, `styles/gallery.css`, `scripts/gallery/shell/{main,scene,rooms,paintings,controls,hud}.js`.

## Out of scope
Zoom/info panel (SPEC-03), landing page link, no-WebGL fallback (SPEC-04).
