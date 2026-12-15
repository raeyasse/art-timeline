# SPEC-05b — Six eras and progressive loading order

- **Branch:** `feature/eras-loading` · **Lane:** H · **Wave:** 1 · **Model:** Sonnet
- **Requirements:** FR-3, FR-15 (revised), FR-18, NFR-4
- **Depends on:** nothing (runs in parallel with SPEC-05a)
- **Approval:** required
- **Status:** draft

## Goal
Six continuous eras from 1400 to 1900, each with a one-line description, and a pure function that decides the order rooms load in (progressive loading, ADR-010).

## Eras (owner-approved)

| Index | id | label | dates | startYear | endYear |
|---|---|---|---|---|---|
| 0 | `early-renaissance` | Early Renaissance | 1400 - 1499 | 1400 | 1499 |
| 1 | `high-renaissance` | High Renaissance | 1500 - 1599 | 1500 | 1599 |
| 2 | `baroque` | Baroque | 1600 - 1699 | 1600 | 1699 |
| 3 | `rococo` | Rococo | 1700 - 1799 | 1700 | 1799 |
| 4 | `romanticism` | Romanticism | 1800 - 1859 | 1800 | 1859 |
| 5 | `impressionism` | Impressionism | 1860 - 1900 | 1860 | 1900 |

`description` (one line each, shown on the map in SPEC-07):
- Early Renaissance: "Artists rediscover perspective and the human figure, mostly in religious works."
- High Renaissance: "The age of Leonardo, Raphael and Titian, followed by Mannerism's elongated, expressive figures."
- Baroque: "Dramatic contrasts of light and shadow, movement and emotion."
- Rococo: "Light, playful and ornate, with soft pastels and scenes of leisure."
- Romanticism: "Emotion, nature and the sublime, moving toward Realism by the 1850s."
- Impressionism: "Painting light and everyday modern life in quick, visible brushstrokes."

## Interfaces

```js
// core/eras.js
export function eraSearchUrl(startYear, endYear): string   // same query shape, fields and limit=20 as today
export const ERAS;   // 6 frozen entries: { id, label, dates, startYear, endYear, description, url }

// core/load-queue.js
export function loadOrder(currentIndex, roomCount, neighbours): number[]
//   neighbours: (index) => number[]   (injected; the shell passes floor-plan.neighbours)
//   returns every room index exactly once: current first, then its neighbours (ascending),
//   then the rest by shortest doorway distance from current, ties ascending
export function prioritize(order, index): number[]   // moves index to the front (used by click-to-fly)
```

## Behavior
1. `eraSearchUrl` builds the URL exactly as the existing URLs are built (same `params` JSON shape, `fields=id,title,date_start,artist_title,image_id`, `limit=20`); the existing four era URLs for unchanged ranges must come out byte-identical.
2. `ERAS[i].url === eraSearchUrl(startYear, endYear)`; every label's dates match its years (BUG-02 stays fixed).
3. `loadOrder` uses breadth-first search over `neighbours`; with the floor plan's loop and current room 0 it returns `[0, 1, 5, 2, 4, 3]`.
4. `prioritize` never duplicates or drops an index.
5. `fetchEraArtworks`' default `max` changes from 12 to 20 (the shell will pass each room's `slotCapacity`).

## Acceptance criteria (automated)
- AC1 — `eras.test.js`: 6 eras, continuous from 1400 to 1900 (each `startYear` = previous `endYear` + 1), labels match years, URLs equal `eraSearchUrl(...)` and encode their own range, descriptions non-empty and under 120 characters.
- AC2 — `load-queue.test.js`: loop example above; a line of rooms; a single room; `prioritize` cases; output is always a permutation of all indices.
- AC3 — `aic-api.test.js` updated for the new default max; `purity.test.js` green.

## Files touched
Modified: `scripts/gallery/core/eras.js`, `scripts/gallery/core/aic-api.js` (default max only), `tests/eras.test.js`, `tests/aic-api.test.js`. New: `scripts/gallery/core/load-queue.js`, `tests/load-queue.test.js`.

## Out of scope
Floor plan geometry (SPEC-05a). Any shell change. Filtering to paintings only (parked).
