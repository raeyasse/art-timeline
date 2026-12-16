# SPEC-09a — Bench and era rug in the three largest rooms

- **Branch:** `feature/furniture` · **Lane:** O · **Round:** 4 · **Wave:** 1 · **Model:** Sonnet
- **Requirements:** FR-26
- **Depends on:** round 3 merged (it is); runs in parallel with SPEC-09b and SPEC-09c
- **Approval:** required
- **Status:** draft

## Goal
Anchor the three largest rooms with a tufted leather bench on a low-pile rug in the room's era colours, as real picture galleries do. Smaller rooms stay open.

## Behavior
1. **Rooms:** only room indices **1, 3, 5** (High Renaissance 18×14 m, Rococo 15×16 m, Impressionism 15×16 m). This keeps the symmetry: the centre top room and the two mirrored bottom corners.
2. **Placement (pure, in core):** centred on the room's floor, long axis along the room's longer side (room 1: along x; rooms 3 and 5: along z). Rug about 5.5 × 3.5 m in room 1 and 3.5 × 5 m in rooms 3 and 5 (tune in the plan); bench centred on the rug.
3. **Bench:** tufted leather seat (deep cognac, the same in all three rooms) on a dark wood base with short tapered legs. About 2.0 × 0.6 m, seat at 0.45 m. Tufting as small instanced buttons or a procedural canvas normal/bump, your choice in the plan. One merged geometry plus at most one instanced mesh for all three benches.
4. **Rug (per era):** a flat plane just above the parquet (`polygonOffset`, no z-fighting). Procedural `CanvasTexture`, one per rug: the field is a deep shade of that room's `wallColor` from `core/era-style.js`, with an ivory border and a thin gold line inside it, and a subtle, low-contrast pattern. Matte (`roughness` ~0.95). Derive the colours in core from `ERA_STYLES` (read only, don't edit era-style.js).
5. **Collision:** each bench footprint becomes 4 wall segments (same shape as `collisionWalls()` entries) so the visitor slides around it. Rugs don't collide. Benches don't block painting picks.
6. **Map view:** benches and rugs fade out together with the ceilings (they'd sit under the floor-inlay labels), and fade back in when leaving the view.
7. **Wiring (app.js only):** add the furniture group to the scene, concatenate the bench segments to the walls passed to `createControls`, and wrap `setCeilingOpacity` so it fades the furniture too.

## Acceptance criteria
- AC1 — `npm test` green. Core tests: only rooms 1, 3, 5 get furniture; each footprint lies inside its room with ≥ 2 m clearance to every wall; no footprint overlaps a doorway or the map view's fly-in entry points (`map-view-math.js`); bench segments form a closed rectangle; rug colours derive from each era's wall colour.
- AC2 — 👤 Bench and rug look grounded: no flicker between rug and parquet, no floating legs.
- AC3 — 👤 The visitor can't walk through a bench and slides along it smoothly; in room 1 the straight walk between the two side doorways still works by sliding past the bench.
- AC4 — 👤 Pressing M: furniture fades with the ceilings; labels stay readable; it returns when leaving.
- AC5 — 👤 ≥ 50 fps with `?debug`; report the added draw calls (target ≤ 6).

## Files touched (Lane O owns)
New: `scripts/gallery/core/furniture.js` + `tests/furniture.test.js`, `scripts/gallery/shell/furniture.js`. Modified: `scripts/gallery/shell/app.js` (wiring only).

## Out of scope
Furniture in rooms 0, 2, 4; sitting down; showing benches on the corner map; lighting changes (SPEC-09b).
