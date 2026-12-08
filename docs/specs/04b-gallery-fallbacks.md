# SPEC-04b — Desktop check, API error retry, exit to landing, CSP

- **Branch:** `feature/gallery-polish` · **Lane:** F · **Wave:** 3 · **Model:** Sonnet
- **Requirements:** FR-11, FR-12, FR-14, NFR-5, NFR-8, NFR-10
- **Depends on:** SPEC-02 merged
- **Approval:** required
- **Status:** done (as built: CSP also allows Google Fonts origins)

## Goal
The gallery fails gracefully and the visitor can always get back to the landing page.

## Behavior
1. **Desktop-only check** in `scripts/gallery/main.js`, before importing anything from Three.js: if WebGL2 is unavailable, or `matchMedia("(pointer: coarse)")` matches and `matchMedia("(pointer: fine)")` doesn't → show a card in `#gallery-root`: "The 3D gallery needs a desktop browser with WebGL", with a "Back" button that returns to the landing page. Don't import Three.js.
2. **API error** for a room → HUD message "Couldn't load <Era> paintings" with a "Retry" button (calls `fetchEraArtworks` again; failures aren't cached per SPEC-01). Other rooms are unaffected.
3. **Exit:** a small "← Exit" control in the HUD corner. It releases pointer lock, pauses the render loop, hides `#gallery-root`, and shows the landing page again (re-add `landing-active` to `body`, remove `is-hidden` from `#landing-page`). Completing hold-to-enter again resumes the same gallery at the same position, without reloading or refetching.
4. To support (3), `scripts/landing.js` must allow re-entering: hold-to-enter resets after the landing page is shown again. Keep all other landing behavior unchanged.
5. **CSP** `<meta>` from `security.md` §3 added to `index.html`. Verify the landing video/audio/font, the import map, and the gallery all still work. If the inline import map is blocked, add its SHA-256 hash to `script-src` and record that in `security.md`.

## Acceptance criteria
- AC1 — MT-10: with `api.artic.edu` blocked in DevTools, entering a new room shows the error + Retry; Retry works after unblocking.
- AC2 — MT-11: with touch device emulation, the desktop-only card appears and Three.js isn't requested.
- AC3 — MT-16: Exit → landing → enter again resumes at the same spot, no new API requests.
- AC4 — No CSP violations in the console during MT-01, MT-02, MT-07.
- AC5 — `npm test` green.

## Files touched
Modified: `index.html` (CSP only), `scripts/landing.js` (re-entry only), `scripts/gallery/main.js`, `scripts/gallery/shell/hud.js`, `scripts/gallery/shell/app.js`, `styles/gallery.css`, `docs/security.md` (if a hash is needed).

## Out of scope
Mobile 3D controls. Landing page design. API query changes.
