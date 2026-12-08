# SPEC-01 — Gallery core modules (pure logic + tests)

- **Branch:** `feature/gallery-core`
- **Requirements:** FR-2, FR-3, FR-4, FR-5, FR-6, FR-15, NFR-3, NFR-4, NFR-5, NFR-6, NFR-7
- **Depends on:** SPEC-00 result (texture approach), not on any rendering
- **Approval:** required (plan before code)
- **Status:** draft

## Goal
All gallery logic exists as pure, tested ES modules so the rendering shell only has to draw what they return.

## Interfaces

```js
// core/eras.js
export const ERAS = [
  { id: "renaissance",   label: "Renaissance",   dates: "1400 – 1499", startYear: 1400, endYear: 1499 },
  { id: "baroque",       label: "Baroque",       dates: "1600 – 1699", startYear: 1600, endYear: 1699 },
  { id: "rococo",        label: "Rococo",        dates: "1700 – 1799", startYear: 1700, endYear: 1799 },
  { id: "romanticism",   label: "Romanticism",   dates: "1800 – 1849", startYear: 1800, endYear: 1849 },
  { id: "impressionism", label: "Impressionism", dates: "1860 – 1900", startYear: 1860, endYear: 1900 },
];

// core/aic-api.js
/** @typedef {{id:number,title:string,artist:string,date:string,medium:string,imageId:string,aspect:number}} Artwork */
export function buildSearchUrl(era, limit = 20): string
export function iiifUrl(imageId, width = 400): string
export function normalizeArtwork(raw): Artwork | null   // null if no image_id
export async function fetchEraArtworks(era, { fetchFn = fetch, cache = new Map(), max = 12 } = {}): Promise<Artwork[]>
// throws Error("AIC request failed: <status>") on non-2xx

// core/layout.js
/** @typedef {{x:number,z:number,w:number,d:number}} Box  // center x/z, width (x), depth (z) */
/** @typedef {{start:{x,z}, end:{x,z}, normal:{x,z}}} Wall */
export const ROOM = { width: 12, depth: 12, height: 4.5, doorWidth: 2.4 };
export function roomLayout(eraCount): { rooms: Box[], walls: Wall[], doorways: Box[] }
export function hangingWalls(roomIndex, eraCount): Wall[]          // walls of a room minus doorway segments
export function hangPaintings(artworks, walls, opts?): Placement[]
/** Placement = { artworkId, x, y, z, rotationY, width, height } */

// core/collision.js
export function resolveMovement(from, to, walls, radius = 0.35): {x:number,z:number}

// core/movement.js
export function velocityFromKeys(keys, yaw, speed = 3): {x:number,z:number}   // keys = Set of codes
export function stepPosition(pos, velocity, dt): {x:number,z:number}

// core/sanitize.js
export function escapeHTML(value): string
export function htmlToPlainText(html): string   // strips tags without executing anything
```

## Behavior
1. `buildSearchUrl` uses `query[range][date_start][gte|lte]` from the era and requests only fields: `id,title,date_display,artist_title,image_id,medium_display,thumbnail`.
2. `normalizeArtwork`: missing `image_id` → `null`; missing artist → `"Unknown artist"`; missing thumbnail size → aspect `0.75`; aspect clamped to `[0.3, 3]`.
3. `fetchEraArtworks`: one request per era id; second call returns the cached array **without** calling `fetchFn`; drops nulls; returns at most `max`.
4. `roomLayout`: rooms laid out along −Z, room *i* centered at `z = -(i * depth) - depth/2`; one doorway centered in each shared wall; outer walls closed.
5. `hangPaintings`: painting height 1.4 m max and width 2.0 m max (scaled from aspect), center y = 1.6 m, ≥ 0.8 m gap between paintings, ≥ 0.6 m from corners/doorways, 0.02 m off the wall along its normal, facing into the room; if more artworks than slots, extra ones are dropped (not overlapped).
6. `resolveMovement`: visitor (circle of `radius`) never ends closer than `radius` to a wall segment; movement along a wall (sliding) is preserved; doorway gaps are passable.
7. `velocityFromKeys`: W/↑ forward, S/↓ back, A/← left, D/→ right relative to yaw; diagonal speed normalized (not √2 faster); no keys → zero.

## Acceptance criteria (all automated, `node --test`)
- AC1 — `aic-api.test.js`: URL contains correct range + fields; normalize handles missing image/artist/thumbnail; cache prevents a second fetch; non-2xx throws; result length ≤ max.
- AC2 — `layout.test.js`: 5 rooms → 4 doorways; no placements overlap; all placements inside their room; aspect preserved within 1%; overflow artworks dropped.
- AC3 — `collision.test.js`: walking straight into a wall stops at `radius`; diagonal into wall slides; passing through doorway center succeeds; corner case doesn't tunnel at high dt.
- AC4 — `movement.test.js`: each key direction for yaw 0 and yaw π/2; diagonal magnitude equals speed; empty set → 0.
- AC5 — `sanitize.test.js`: `<img src=x onerror=alert(1)>` and `<script>` payloads come out inert; `&<>"'` escaped.
- AC6 — `purity.test.js`: no file under `core/` imports `three` or references `document`/`window`.

## Files touched
New: `scripts/gallery/core/{eras,aic-api,layout,collision,movement,sanitize}.js`, `tests/{aic-api,layout,collision,movement,sanitize,purity}.test.js`, `package.json` (only `{"type":"module","scripts":{"test":"node --test tests/"}}`, no dependencies).

## Out of scope
Any Three.js or DOM code. Changes to `artTimeline.js`.
