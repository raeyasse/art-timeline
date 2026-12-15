# SPEC-05c — Build the new gallery (thick walls, six rooms, progressive loading)

- **Branch:** `feature/new-gallery` · **Lane:** I · **Wave:** 2 · **Model:** Opus
- **Requirements:** FR-2, FR-4, FR-6, FR-7, FR-15 (revised), FR-16, FR-17, FR-18, NFR-1, NFR-3
- **Depends on:** SPEC-05a and SPEC-05b merged
- **Approval:** required
- **Status:** draft

## Goal
Visitors walk the new six-room symmetric loop with solid walls, paintings that hang just off the wall (no flicker, no bleed-through), more art in bigger rooms, and every room filled before it can be seen.

## Behavior
1. **Rooms** (`shell/rooms.js`): build from `ROOMS`, `wallFaces`, `DOORWAYS`.
   - Walls are boxes `WALL_THICKNESS` thick along every centerline segment, with doorway gaps; a lintel box above each doorway from `DOOR_HEIGHT` to `CEILING_HEIGHT`.
   - One floor and one ceiling per room (not one long strip); nothing is built for the gap.
   - Era wall labels: one above each doorway on the *entry* side of the next room (as today), using `ERAS[i].label` and `dates`.
2. **Paintings** (`shell/paintings.js`): slots from `floor-plan.hangingSlots(i, count)`; `count = min(slotCapacity(i), artworks.length)`. Everything else (texture sizes, placeholder, aspect fitting, zoom swap) unchanged.
3. **Lights** (`shell/scene.js`): one light per room at its center, from `ROOMS`; ambient unchanged.
4. **Collision** (`shell/controls.js`): `collisionWalls()` and visitor radius `0.35 + COLLISION_PADDING`.
5. **Start position:** camera at `spawnPoint()` at eye height.
6. **Room tracking** (`shell/app.js`): `roomIndexAt(x, z)` each frame; keep the last room when it returns null; the HUD chip shows "Room n of 6 — Era".
7. **Progressive loading** (`shell/app.js`): on start, compute `loadOrder(current, 6, neighbours)` and fetch rooms in that order, at most 2 at a time, each with `max = slotCapacity(i)`. Keep the existing era cache, error chip and Retry. When the visitor changes room, re-order the *remaining* queue from the new room. Expose `requestRoomFirst(index)` (uses `prioritize`) for SPEC-07.
8. Remove all uses of the old `ROOM`, `roomLayout`, `roomIndexAt(z)` and `roomsInRange`.

## Acceptance criteria
- AC1 — `npm test` green.
- AC2 — 👤 MT-02/03 on the live site: walk the full loop 1→6→1; walls stop you; all 6 doorways pass; the gap is never reachable.
- AC3 — 👤 MT-05: no black bars and no flicker behind paintings (owner checks the paintings that showed it before); bigger rooms show more paintings.
- AC4 — 👤 Network tab: exactly 6 era search requests per visit, current room first; no room is empty when you first see into it.
- AC5 — 👤 MT-13: ≥ 50 fps with all rooms loaded (`?debug`).
- AC6 — No console errors; zoom (SPEC-03) and Exit/Retry (SPEC-04b) still work.

## Files touched
Modified: `scripts/gallery/shell/{app,rooms,paintings,scene,controls}.js`. Nothing in `core/` (if core changes are needed, stop and report).

## Out of scope
Corner map (SPEC-06), M map view (SPEC-07), per-room ceiling heights and lighting design.
