# SPEC-01 — Gallery core modules (pure logic + tests)

- **Branch:** `feature/gallery-core` · **Lane:** B · **Wave:** 1 · **Model:** Opus
- **Requirements:** FR-2, FR-3, FR-4, FR-5, FR-6, FR-15, NFR-3, NFR-4, NFR-5, NFR-6, NFR-7
- **Depends on:** SPEC-00 result (texture approach), not on any rendering
- **Approval:** required (plan before code)
- **Status:** draft

## Goal
All gallery logic exists as pure, tested ES modules so the rendering shell only has to draw what they return. API behavior is **v1's, unchanged** (ADR-007), just moved into a testable module.

## Interfaces

```js
// core/eras.js — v1's CENTURIES copied as-is, plus an `id`
export const ERAS = [ { id: "renaissance", label, dates, startYear, endYear, url }, ... ]  // 5 entries, same values as v1

// core/aic-api.js
/** @typedef {{id:number,title:string,artist:string,date:string,imageId:string}} Artwork */
/** @typedef {{title:string,artist:string,date:string,medium:string,origin:string}} ArtworkDetail */
export function iiifUrl(imageId, size = "400,"): string        // identical output to v1's IIIF()
export function detailUrl(id): string                          // v1's detail URL and fields
export function normalizeArtwork(raw): Artwork | null          // null if no image_id
export async function fetchEraArtworks(era, { fetchFn = fetch, cache = new Map(), max = 12 } = {}): Promise<Artwork[]>
export async function fetchArtworkDetail(id, { fetchFn = fetch, cache = new Map() } = {}): Promise<ArtworkDetail>
// both throw Error("AIC request failed: <status>") on non-2xx; failures are NOT cached

// core/layout.js
/** @typedef {{start:{x:number,z:number}, end:{x:number,z:number}, normal:{x:number,z:number}}} Wall */
/** @typedef {{x:number,y:number,z:number,rotationY:number,maxWidth:number,maxHeight:number}} Slot */
export const ROOM = { width: 12, depth: 12, height: 4.5, doorWidth: 2.4 };
export function roomLayout(roomCount): { rooms: {x,z,w,d}[], walls: Wall[], doorways: {x,z,w,d}[] }
export function hangingSlots(roomIndex, roomCount, count = 12): Slot[]
export function fitInSlot(aspect, slot): { width:number, height:number }   // aspect = w/h

// core/collision.js
export function resolveMovement(from, to, walls, radius = 0.35): { x:number, z:number }

// core/movement.js
export function velocityFromKeys(keys, yaw, speed = 3): { x:number, z:number }   // keys = Set of KeyboardEvent.code
export function stepPosition(pos, velocity, dt): { x:number, z:number }

// core/sanitize.js
export function escapeHTML(value): string   // same behavior as v1's escapeHTML
```

## Behavior
1. `ERAS` values (labels, dates, URLs) match v1 exactly, including v1's label/date mismatches (known issue, ADR-007).
2. `normalizeArtwork`: missing `image_id` → `null`; missing `artist_title` → `"Unknown artist"`; missing `title` → `"Untitled"`; `date` = `String(date_start)` or `"Date unknown"`.
3. `fetchEraArtworks`: uses `era.url`; one request per era id; a second call returns the cached array **without** calling `fetchFn`; drops nulls; returns at most `max`.
4. `fetchArtworkDetail`: uses `detailUrl(id)`; maps `medium_display` → `medium`, `place_of_origin` → `origin`, with `"Unknown"` defaults; cached by id.
5. `roomLayout`: rooms along −Z, room *i* centered at `z = -(i * depth) - depth/2`, `x = 0`; one doorway centered in each shared wall; outer walls closed.
6. `hangingSlots`: slots on the two side walls and the end walls, never across a doorway; slot max 2.0 m wide × 1.4 m high; center y = 1.6 m; ≥ 0.8 m between slots; ≥ 0.6 m from corners and doorway edges; 0.02 m off the wall along its normal; `rotationY` faces into the room; returns at most `count` slots, spread evenly across walls.
7. `fitInSlot`: aspect clamped to `[0.3, 3]`; result fits within `maxWidth × maxHeight` and preserves aspect.
8. `resolveMovement`: the visitor (circle of `radius`) never ends closer than `radius` to a wall; sliding along a wall is preserved; doorway gaps are passable; large steps don't tunnel through walls.
9. `velocityFromKeys`: `KeyW`/`ArrowUp` forward, `KeyS`/`ArrowDown` back, `KeyA`/`ArrowLeft` left, `KeyD`/`ArrowRight` right, relative to yaw; diagonals normalized (not √2 faster); no keys → zero.

## Acceptance criteria (all automated, `npm test`)
- AC1 — `aic-api.test.js`: `iiifUrl` and `detailUrl` match v1's output strings; normalize handles missing image/artist/title/date; cache prevents a second fetch; non-2xx throws and is not cached; result length ≤ max.
- AC2 — `layout.test.js`: 5 rooms → 4 doorways; 12 slots per room with no overlaps; every slot inside its room and not on a doorway; `fitInSlot` preserves aspect within 1% and never exceeds slot size.
- AC3 — `collision.test.js`: walking straight into a wall stops at `radius`; diagonal into a wall slides; walking through a doorway's center succeeds; a 2 m step toward a wall doesn't pass through it.
- AC4 — `movement.test.js`: each direction at yaw 0 and yaw π/2; diagonal magnitude equals speed; empty set → zero.
- AC5 — `sanitize.test.js`: `&<>"'` escaped; `<img src=x onerror=alert(1)>` comes out as inert text.
- AC6 — `purity.test.js`: no file under `core/` imports `three` or references `document` / `window`.

## Files touched
New: `scripts/gallery/core/{eras,aic-api,layout,collision,movement,sanitize}.js`, `tests/{aic-api,layout,collision,movement,sanitize,purity}.test.js`, `package.json` (only `{"type":"module","scripts":{"test":"node --test"}}`, no dependencies).

## Out of scope
Any Three.js or DOM code. Changes to `index.html` or v1 scripts. Changing the API queries.
