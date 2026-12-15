# SPEC-06 — Corner map (HUD floor plan)

- **Branch:** `feature/corner-map` · **Lane:** J · **Wave:** 3 · **Model:** Sonnet
- **Requirements:** FR-19, NFR-9
- **Depends on:** SPEC-05c merged
- **Approval:** required
- **Status:** draft

## Goal
A small floor plan in the top-left corner always shows where the visitor is in the gallery.

## Interfaces
```js
// core/map-projection.js (pure, tested)
export function planBounds(rooms): { minX, maxX, minZ, maxZ }
export function toMap(point, bounds, size, padding): { x, y }   // world (x, z) → map pixels, north (−z) up
export function headingDegrees(yaw): number                     // yaw (0 faces −z) → degrees clockwise from north
```

## Behavior
1. `shell/corner-map.js` renders an inline SVG in the HUD, top-left, about 180 px wide (height from the plan's aspect ratio), drawn from `ROOMS` and `DOORWAYS` via `toMap`. North is up; the map never rotates.
2. Rooms are outlined; the **current room is highlighted**; doorways are small gaps or marks; the gap between the two middle rooms shows as empty space (intentional).
3. A **dot** for the visitor and a small **arrow** showing facing direction (`headingDegrees`), updated every frame by changing SVG attributes only (no re-render of the map, no DOM creation per frame).
4. Hidden while zoomed into a painting (same rule as the crosshair) and on the desktop-only notice.
5. Style matches the existing HUD chips (scoped under `#gallery-root`); semi-transparent so it never hides much of the view. `aria-hidden="true"` (the room chip already announces the room).
6. Move the `?debug` stats panel from the top-left to the bottom-right so it doesn't overlap.

## Acceptance criteria
- AC1 — `map-projection.test.js`: corners of the plan map to the padded corners; north maps up; `headingDegrees` for yaw 0, −π/2, π, π/2 is 0, 90, 180, 270.
- AC2 — 👤 Walking the loop, the dot follows you, the arrow turns with you, and the highlighted room matches the room chip.
- AC3 — 👤 No frame-rate drop with the map visible (MT-13).
- AC4 — `npm test` green; no `innerHTML` with any data.

## Files touched
New: `scripts/gallery/core/map-projection.js`, `tests/map-projection.test.js`, `scripts/gallery/shell/corner-map.js`. Modified: `scripts/gallery/shell/app.js` (create + update the map, ~5 lines), `styles/gallery.css`.

## Out of scope
The M map view and click-to-fly (SPEC-07).
