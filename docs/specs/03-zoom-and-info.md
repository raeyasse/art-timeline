# SPEC-03 — Zoom into a painting + info panel

- **Branch:** `feature/gallery-zoom` · **Lane:** E · **Wave:** 3 · **Model:** Opus
- **Requirements:** FR-8, FR-9, NFR-5, NFR-9
- **Depends on:** SPEC-02
- **Approval:** required
- **Status:** done (as built: panel in `shell/info-panel.js` + `styles/info-panel.css` instead of hud.js/gallery.css; pick distance 12 m, see X7)

## Goal
Clicking a painting zooms the camera to it and shows its details (fetched with v1's detail request via `fetchArtworkDetail`); Esc/Back returns the visitor where they were.

## Interfaces
```js
// core/zoom-math.js (pure, tested)
export function zoomTarget(slot, distance = 1.2): { position:{x,y,z}, lookAt:{x,y,z} }
export function lerpPose(from, to, t): { position, lookAt }   // t in [0,1], eased
```

## Behavior
1. Center-screen crosshair. Each frame (when locked) a `Raycaster` from screen center against painting meshes only, max distance 12 m (originally 6 m; changed after owner testing, X7). Hovered painting's frame lightens.
2. Click while hovering → save current camera pose → unlock pointer → tween to `zoomTarget` over 600 ms using `lerpPose` → open info panel.
3. Info panel (HTML, right side): shows title/artist/date immediately from the room data, then medium and place of origin from `fetchArtworkDetail(id)` ("Loading…" until it arrives; "Details unavailable" on error), plus an "Art Institute of Chicago" credit and a Back button. All text set with `textContent`. Focus moves to the Back button.
4. While zoomed, the plane's texture swaps to the 843 px image; swapped back and disposed on exit.
5. Esc or Back → close panel → tween back to the saved pose → show "Click to continue" card.
6. Movement keys are ignored while zoomed or tweening.

## Acceptance criteria
- AC1 — `zoom-math.test.js`: target is `distance` in front of the painting along its normal at painting height; `lerpPose` returns endpoints at t=0 and t=1 and is monotonic.
- AC2 — MT-07: click painting → zoom + panel with correct data, including medium and origin.
- AC3 — MT-08: Esc and Back both return to the exact prior spot.
- AC4 — Panel is keyboard-operable and readable by a screen reader (MT-12).
- AC5 — No `innerHTML` with artwork data (review check).

## Files touched
New: `scripts/gallery/core/zoom-math.js`, `tests/zoom-math.test.js`, `scripts/gallery/shell/zoom.js`. Modified: `hud.js`, `paintings.js`, `main.js`, `styles/gallery.css`.

## Out of scope
Artist biography (v1 had it; possible later iteration — would need BUG-01's sanitizing), pan/zoom inside the image.
