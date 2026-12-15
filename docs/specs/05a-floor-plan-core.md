# SPEC-05a — Floor plan core (six-room symmetric loop)

- **Branch:** `feature/floor-plan-core` · **Lane:** G · **Wave:** 1 · **Model:** Opus
- **Requirements:** FR-2, FR-4, FR-6, FR-16, FR-17, NFR-6
- **Depends on:** nothing
- **Approval:** required (plan before code)
- **Status:** draft

## Goal
All room geometry for the new floor plan exists as pure, tested core logic: six rooms of different sizes in a mirror-symmetric loop, walls with thickness, centered doorways, hanging slots, and "which room am I in" for any position.

## The floor plan (owner-approved, see ADR-009)

Plan coordinates, in meters, measured to **wall centerlines**. Origin at the top-left corner of the plan; +x east, +z south (north is up on the map). The whole plan is 44 × 30 m.

| Room | Era (from SPEC-05b) | x range | z range | Size |
|---|---|---|---|---|
| 0 | Early Renaissance | 0 – 13 | 0 – 14 | 13 × 14 |
| 1 | High Renaissance | 13 – 31 | 0 – 14 | 18 × 14 |
| 2 | Baroque | 31 – 44 | 0 – 14 | 13 × 14 |
| 3 | Rococo | 29 – 44 | 14 – 30 | 15 × 16 |
| 4 | Romanticism | 15 – 29 | 18 – 30 | 14 × 12 |
| 5 | Impressionism | 0 – 15 | 14 – 30 | 15 × 16 |

(Room indices are 0-based in code; the owner's drawings number them 1–6.)

- **The gap** x 15–29, z 14–18 between rooms 1 and 4 is intentional (design choice). It is enclosed by walls and never walkable.
- **Doorways** (width 2.4 m, height 3.0 m), each centered on the wall the two rooms share:

| Between | Wall | Center |
|---|---|---|
| 0 ↔ 1 | x = 13 | z = 7 |
| 1 ↔ 2 | x = 31 | z = 7 |
| 2 ↔ 3 | z = 14 | x = 37.5 |
| 3 ↔ 4 | x = 29 | z = 24 |
| 4 ↔ 5 | x = 15 | z = 24 |
| 5 ↔ 0 | z = 14 | x = 6.5 |

- **No doorway** between rooms 1 and 4, or anywhere else. The walk is a single clockwise loop 0 → 1 → 2 → 3 → 4 → 5 → 0.
- **World coordinates:** the shell places the plan with its center at the world origin: `worldX = planX − 22`, `worldZ = planZ − 15`. Core functions work in **world** coordinates.
- **Wall thickness:** `WALL_THICKNESS = 0.3`. Walls are centered on the centerlines.
- **Ceiling height:** 4.5 m for every room (per-room heights are a later design decision).

## Interfaces

```js
// core/floor-plan.js
export const WALL_THICKNESS = 0.3;
export const DOOR_WIDTH = 2.4;
export const DOOR_HEIGHT = 3.0;
export const CEILING_HEIGHT = 4.5;

/** @typedef {{index:number, minX:number, maxX:number, minZ:number, maxZ:number, center:{x:number,z:number}}} Room */
/** @typedef {{start:{x,z}, end:{x,z}, normal:{x,z}, roomIndex:number}} WallFace   // one face, normal points into roomIndex */
/** @typedef {{rooms:[number,number], center:{x,z}, axis:"x"|"z", width:number}} Doorway */

export const ROOMS;            // Room[6], frozen, world coordinates
export const DOORWAYS;         // Doorway[6], frozen

export function wallFaces(roomIndex): WallFace[]      // inner faces of that room, doorway gaps removed,
                                                       // offset WALL_THICKNESS/2 into the room from the centerline
export function collisionWalls(): {start,end}[]       // all wall centerline segments (doorway gaps removed), deduplicated
export const COLLISION_PADDING = WALL_THICKNESS / 2;  // add to the visitor radius when calling resolveMovement

export function hangingSlots(roomIndex, count?): Slot[]   // replaces layout.hangingSlots; Slot shape unchanged
export function slotCapacity(roomIndex): number

export function roomIndexAt(x, z): number | null      // null when inside a doorway gap or outside every room
export function neighbours(roomIndex): number[]       // rooms joined by a doorway, sorted ascending
export function spawnPoint(): { x, z, yaw }           // inside room 0, facing the doorway to room 1
```

## Behavior
1. `ROOMS` and `DOORWAYS` reproduce the tables above exactly (converted to world coordinates).
2. `wallFaces(i)`: every side of room *i*, split at doorways and at the corners where it meets other rooms, as inner faces offset by `WALL_THICKNESS / 2`. Faces next to the gap and outer walls are included (paintings can hang there).
3. `hangingSlots(i, count)`: same slot rules as the current `layout.hangingSlots` (max 2.0 × 1.4 m, center y 1.6 m, ≥ 0.8 m gap, ≥ 0.6 m from corners and doorway edges), using `wallFaces(i)`. **New:** slot offset from the wall *face* is `SLOT_WALL_OFFSET = 0.05` (was 0.02 from a zero-thickness wall), so the 0.04 m frame's back sits 0.03 m in front of the face (fixes the frame flicker).
4. `slotCapacity(i)`: the number of slots that fit in room *i* by these rules. Bigger rooms hold more.
5. `roomIndexAt(x, z)`: the room whose rectangle contains the point, treating the wall thickness as part of neither room; `null` in doorway gaps (the caller keeps the last known room).
6. `neighbours(i)`: from `DOORWAYS`; for room 0 that's `[1, 5]`.
7. `spawnPoint()`: room 0, 2 m in from its west wall, centered in z, yaw facing east (toward room 1's doorway). Yaw uses the existing convention (yaw 0 faces −z).
8. `layout.js`: keep `fitInSlot` (move it to `floor-plan.js` or re-export it); remove `ROOM`, `roomLayout` and the old `hangingSlots`. `rooms-state.js`: keep `clampDt`; remove the old `roomIndexAt(z)` and `roomsInRange`.

## Acceptance criteria (automated, `npm test`)
- AC1 — `floor-plan.test.js`: rooms and doorways match the tables; the plan is mirror-symmetric (room 0 mirrors 2, 5 mirrors 3, 1 and 4 are centered on x = 0 in world space).
- AC2 — Every doorway lies on a wall both its rooms share; the walk 0→1→2→3→4→5→0 is connected; rooms 1 and 4 are **not** neighbours.
- AC3 — No room overlaps another; the gap rectangle is in no room (`roomIndexAt` returns null there).
- AC4 — For every room: slots don't overlap, stay ≥ 0.6 m from corners and doorway edges, sit 0.05 m off the wall face and face into the room; `slotCapacity(1) > slotCapacity(0)`.
- AC5 — Collision: using `collisionWalls()` and radius `0.35 + COLLISION_PADDING`, a walk through each doorway's center succeeds, and walking into any wall stops ≥ 0.5 m from its centerline (existing `resolveMovement` unchanged).
- AC6 — `spawnPoint()` is inside room 0 and facing room 1's doorway.
- AC7 — `purity.test.js` stays green; old tests for removed functions are deleted or rewritten; `npm test` green.

## Files touched
New: `scripts/gallery/core/floor-plan.js`, `tests/floor-plan.test.js`. Modified: `scripts/gallery/core/layout.js`, `scripts/gallery/core/rooms-state.js`, `tests/layout.test.js`, `tests/rooms-state.test.js`, `tests/collision.test.js` (new walls only).

## Out of scope
Any shell/Three.js change (SPEC-05c). Eras and loading order (SPEC-05b). Ceiling heights per room.
