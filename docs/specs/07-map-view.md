# SPEC-07 — Map view (M) with era labels and click-to-fly

- **Branch:** `feature/map-view` · **Lane:** K · **Wave:** 3 · **Model:** Opus
- **Requirements:** FR-20, FR-21, NFR-9
- **Depends on:** SPEC-05c merged; can run in parallel with SPEC-06 (wiring rule below)
- **Approval:** required
- **Status:** draft

## Goal
Pressing M lifts the camera above the gallery for a bird's-eye view of all six rooms, each labelled with its era, years and description. Clicking a room flies the visitor into it.

## Interfaces
```js
// core/map-view-math.js (pure, tested)
export function overviewPose(rooms, fovDegrees, aspect): { position:{x,y,z}, lookAt:{x,y,z} }
//   camera above the plan center, looking straight down, high enough that the whole plan fits the view
export function roomEntryPose(roomIndex, fromRoomIndex): { position:{x,y,z}, yaw:number }
//   just inside the doorway the visitor would naturally enter by (from the previous room in the loop),
//   at eye height, facing into the room; uses floor-plan DOORWAYS
// lerpPose from core/zoom-math.js is reused for all camera moves
```

## Behavior
1. **Open (M):** only when walking (not zoomed, not mid-tween). Save the current pose, release pointer lock, fade out every ceiling, tween to `overviewPose` over about 1.2 s. Movement keys are ignored while in map view.
2. **Labels (as built, after owner feedback):** "floor inlay" labels with no box: era name (Cormorant Garamond, 82% cream) and years (Jost, 75%, meets AA), centered on each room's **visible** floor (walls hide part of the floor in perspective) and capped at 70% of its width and height; long names wrap to two lines in smaller windows. A small "You are here" mark under the current room's years. The one-line `description` moved to a single **caption bar** at the bottom ("Era · years · description") for the hovered or keyboard-focused room; hovering anywhere in a room counts. The overview leaves ~96 px below the plan for the caption bar and the hint. Text via `textContent` only.
3. **Click a room** (its label or its floor area): call `requestRoomFirst(index)` (SPEC-05c), tween to `roomEntryPose(index, previous room in the loop)` over about 1.2 s, fade ceilings back in, then show the small "Click to continue" hint (same as after zoom). The saved pose is discarded.
4. **Close (M again or Esc):** tween back to the saved pose, fade ceilings in, show the resume hint.
5. The corner map (SPEC-06) hides while in map view.
6. An on-screen hint while in map view: "Click a room to go there · M to return" (this is the one piece of UI text; keep it small and quiet).

## Wiring rule (parallel with Lane J)
Build everything in your own files first. Add the few lines in `shell/app.js` and `shell/hud.js` only after Lane J (SPEC-06) is merged, then rebase on `origin/main` and wire on top of its version.

## Acceptance criteria
- AC1 — `map-view-math.test.js`: the overview contains every room corner in the view; entry poses are inside the right room, at eye height, facing away from the doorway's wall.
- AC2 — 👤 M opens the overview smoothly, ceilings fade, all 6 labels are readable and correct, "You are here" is right.
- AC3 — 👤 Clicking each room lands you inside it, facing in; its paintings are loaded or load first.
- AC4 — 👤 M/Esc returns you exactly to where you were.
- AC5 — 👤 M does nothing while zoomed into a painting; no console errors; ≥ 50 fps in map view.
- AC6 — `npm test` green.

## Files touched
New: `scripts/gallery/core/map-view-math.js`, `tests/map-view-math.test.js`, `scripts/gallery/shell/map-view.js`, `styles/map-view.css` (linked from `index.html`, one line). Modified (wiring only, after Lane J merges): `scripts/gallery/shell/app.js`, `scripts/gallery/shell/hud.js`, `scripts/gallery/shell/rooms.js` (expose ceiling meshes for fading).

## Out of scope
Collecting artworks / personal gallery (parked). Mobile or touch controls.
