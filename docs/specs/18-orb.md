# SPEC-18 — The orb (your collection)

- **Branch:** `feature/orb` · **Lane:** O · **Round:** 8 · **Wave:** 2 (after Lane Z merges) · **Model:** Sonnet
- **Requirements:** FR-40
- **Approval:** required · **Status:** draft

## Goal
Bring back v1's orbiting artworks as **the orb**: your personal collection of up to **5 paintings**, from any room. No blob (v1's blob broke clicks). ADR-016.

## Behaviour
1. **Add:** the reading card footer gets "Add to orb" → "In your orb ✓" (click again removes) → "Orb full" when 5 are saved. Stored in localStorage `reverie-orb` (id, title, artist, image id, era id); try/catch.
2. **Open:** an orb button in the bottom-right cluster (a small softly glowing gold ring) or **O**. Opening releases the mouse and pauses walking (like the map).
3. **Orb view:** a dim veil and **5 slots slowly orbiting** on a tilted ring (v1's orbit math, CSS 3D). Empty slots are faint frames; when all are empty one quiet line reads "Zoom in on a painting and add it to your orb." Filled slots show the painting (IIIF 400) with title and artist on hover or focus, and a small remove control.
4. **Click a filled slot:** close the orb and **zoom into that painting** if it currently hangs in the gallery (open zoom on it); otherwise show its reading card on its own.
5. O or Esc closes. Reduced motion: no orbiting. Keyboard reachable; textContent only. Controls list gains **O orb**.

## Acceptance criteria
- AC1 — npm test green. Tests first: add/remove/full rules, storage parsing (missing, corrupt, over 5), slot positions on the ring.
- AC2 — 👤 Empty orb reads as 5 slots waiting, not an empty screen.
- AC3 — 👤 Adding from the card, opening, removing and jumping to a hung painting all work.

## Files (Lane O owns)
New `core/orb.js` + test, `shell/orb.js`, `styles/orb.css`; `shell/info-panel.js` (footer button only), `shell/hud.js` (orb button, O key, list item), `shell/zoom.js` (an `openOn(painting)` entry only), `shell/app.js` (wiring), `index.html` (stylesheet link only).
