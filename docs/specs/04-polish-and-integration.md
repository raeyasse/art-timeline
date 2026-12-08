# SPEC-04 — Landing → gallery integration, remove the timeline, fallbacks

- **Branch:** `feature/gallery-polish`
- **Requirements:** FR-1, FR-11, FR-12, FR-14, NFR-5, NFR-8, NFR-10, NFR-12
- **Depends on:** SPEC-02 (SPEC-03 optional)
- **Approval:** required
- **Status:** draft

## Goal
Hold-to-enter on the landing page opens the 3D gallery, the old timeline code is gone, and the gallery fails gracefully.

## Behavior
1. **Extract the landing code:** move the landing parts of `scripts/artTimeline.js` (landing elements, about panel, hold-to-enter, blob animation, audio) into `scripts/landing.js`, unchanged in behavior. Delete `artTimeline.js`.
2. **Wire entering:** v1's `enterTimeline()` becomes `enterGallery()`: hides the landing page exactly as before, then `document.dispatchEvent(new CustomEvent("landing:enter"))`. Remove the temporary `?gallery` flag from SPEC-02 (keep `?debug`).
3. **Remove the timeline:** delete `#timeline-view`, `#gallery-overlay`, `#detail-view`, `#artist-view` markup and their CSS rules from `styles/default.css`. Keep everything the landing page uses. (The v1 XSS issue, BUG-01, is removed with the artist view.)
4. **Desktop-only check** in `gallery/main.js` before importing Three.js: if no WebGL2, or `matchMedia("(pointer: coarse)")` matches and `matchMedia("(pointer: fine)")` doesn't → show a card "The 3D gallery needs a desktop browser with WebGL" with a "Back" button to the landing page. Don't import Three.js.
5. **API error** for a room → HUD message with "Retry" (calls fetch again; failed requests aren't cached per SPEC-01). Other rooms unaffected.
6. **Back to landing:** a small "← Exit" control in the HUD corner (and on the desktop-only card): releases pointer lock, pauses the render loop, shows the landing page again. Entering again resumes the same gallery (no reload, no refetch).
7. **CSP** `<meta>` from `security.md` §3 added to `index.html`; verify the landing video/audio/font and the gallery still work.

## Acceptance criteria
- AC1 — MT-01: hold-to-enter opens the gallery; the landing page looks and behaves as in v1; no `three` request before entering.
- AC2 — MT-10: with `api.artic.edu` blocked in DevTools, entering a new room shows the error + Retry; Retry works after unblocking.
- AC3 — MT-11: with touch device emulation, the desktop-only card appears and Three.js isn't loaded.
- AC4 — MT-16: Exit → landing → enter again returns to the same gallery without refetching.
- AC5 — No references to removed elements remain (search for `timeline-view`, `detail-view`, `artist-view`, `gallery-overlay`); no CSP violations in the console.

## Files touched
Modified: `index.html`, `styles/default.css`, `scripts/gallery/main.js`, `scripts/gallery/shell/hud.js`, `scripts/gallery/shell/app.js`. New: `scripts/landing.js`. Deleted: `scripts/artTimeline.js`.

## Out of scope
Mobile 3D controls. Changing landing page design. Changing API queries.
