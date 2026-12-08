# SPEC-04 — Integration, fallbacks and security fix

- **Branch:** `feature/gallery-polish`
- **Requirements:** FR-1, FR-11, FR-12, FR-14, NFR-5, NFR-8, NFR-10
- **Depends on:** SPEC-02 (SPEC-03 optional)
- **Approval:** required
- **Status:** draft

## Goal
The gallery is reachable from the landing page, fails gracefully, and the v1 XSS issue is fixed.

## Behavior
1. Landing page: add a "Walk the gallery" button next to the existing hold-to-enter control, styled with existing CSS variables; links to `gallery.html`. Existing hold-to-enter behavior unchanged.
2. `gallery.html` start: if `!WebGL2` or `matchMedia('(pointer: coarse)')` with no fine pointer → show card "The 3D gallery needs a desktop browser" + button to the 2D timeline. Do not initialize Three.js.
3. API error for a room → HUD error with "Retry" (calls fetch again, bypassing the failed cache entry) and "Open 2D timeline" link. Other rooms unaffected.
4. Persistent small "← Timeline" link in the HUD corner.
5. **Security fix** in `scripts/artTimeline.js`: `artist.description` rendered via `escapeHTML(htmlToPlainText(...))` (copy the two small functions into the classic script; it is not a module). No other changes to that file.
6. CSP `<meta>` from `security.md` §3 on `gallery.html`; verify nothing breaks.

## Acceptance criteria
- AC1 — MT-01: landing → gallery works; landing → timeline still works.
- AC2 — MT-10: with network blocked for `api.artic.edu` (DevTools), error + retry appear; retry works after unblocking.
- AC3 — MT-11: with device emulation (touch) the fallback card appears and Three.js is not loaded.
- AC4 — MT-15: artist view with injected payload shows text, does not execute.
- AC5 — No CSP violations in console.

## Files touched
Modified: `index.html`, `styles/default.css`, `scripts/artTimeline.js` (description only), `gallery.html`, `shell/main.js`, `shell/hud.js`.

## Out of scope
Mobile 3D controls.
