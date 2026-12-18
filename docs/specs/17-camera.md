# SPEC-17 — Camera mode and film roll

- **Branch:** `feature/camera` · **Lane:** Z · **Round:** 8 · **Wave:** 2 · **Model:** Opus
- **Requirements:** FR-39
- **Approval:** required · **Status:** draft

## Goal
Visitors take photos with a **waist-level medium-format camera**: look down into a chrome hood, compose in a square, shoot onto a 10-exposure roll kept in the browser, download any shot. ADR-016.

## Behaviour
1. **C raises the camera; C or Esc lowers it.** A camera button joins the bottom-right cluster (left of the sound button, same size and style) and does the same.
2. **Viewfinder overlay (HTML/CSS/SVG, no images):** a drawn camera top — brushed chrome hood with soft bevels, dark leatherette body — framing a **large square window** (about 70% of viewport height) through which the live gallery shows, unmirrored. Faint rule-of-thirds guides and the exposure counter ("7 / 10") in the viewfinder only. **No brand names or logos.** The HUD hides while the camera is up.
3. **Scroll zooms** (field of view about 30°–70°, eased); lowering the camera restores the normal FOV.
4. **Click (or Space) shoots:** render one fresh frame and capture **exactly the square window** (scale to at least 1600 px per side; re-render at a higher pixel ratio for the capture if needed). Quick white flash, procedural shutter click via Web Audio (silent when sound is off). No `preserveDrawingBuffer`.
5. **Roll:** IndexedDB database `reverie-film-roll` (versioned), JPEG ~0.9, **max 10**. When full the camera says **"Roll full"** and won't shoot. Private mode or blocked storage → the camera still works but warns photos won't be kept.
6. **Contact sheet:** the counter in the viewfinder is a button that opens it (releases the mouse): a grid of up to 10 thumbnails with **Download** and **Delete** each (Delete asks for an in-UI confirm, no browser dialogs). Download names: `Reverie-<Era>-<YYYY-MM-DD>-<n>.jpg`. Deleting frees an exposure.
7. While the camera is up: no painting zoom, no map; walking still works. Controls list gains **C camera**.

## Acceptance criteria
- AC1 — npm test green. Tests first: square crop rect for any viewport and pixel ratio; roll rules (count, full, delete frees); file naming; FOV clamping.
- AC2 — 👤 Viewfinder looks like a real waist-level camera, not a game overlay.
- AC3 — 👤 Photos match the square exactly, include no HUD, and survive a reload; 10th shot → "Roll full".
- AC4 — 👤 Download and delete work; fps unchanged when the camera is down.

## Files (Lane Z owns)
New `core/camera-roll.js` + test, `core/viewfinder.js` + test, `shell/camera.js`, `styles/camera.css`; `shell/hud.js` (camera button, C key, list item), `shell/app.js` (wiring), `shell/scene.js` (FOV change and capture render only), `index.html` (stylesheet link; keep the CSP hash unchanged).
