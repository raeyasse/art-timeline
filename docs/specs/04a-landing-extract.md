# SPEC-04a — Extract the landing page, remove the 2D timeline

- **Branch:** `feature/landing-extract` · **Lane:** C · **Wave:** 1 · **Model:** Sonnet
- **Requirements:** FR-1, NFR-12; resolves BUG-01 (by removal)
- **Depends on:** nothing (runs in parallel with SPEC-00 and SPEC-01)
- **Approval:** required (plan before code)
- **Status:** approved for planning

## Goal
The landing page works exactly as in v1, its code lives in its own file, and all 2D timeline code is gone. Completing hold-to-enter hides the landing page and fires a `landing:enter` event, which a placeholder gallery page answers until SPEC-02 replaces it.

## Behavior
1. **Before changing anything:** serve the site (`npx --yes serve@14 -l 5175 .`), open it in Chrome, and save screenshots of the landing page (closed state, About panel open, mid-hold on the enter button) to `screenshots/04-implementation/04a-before-*.png`.
2. Create `scripts/landing.js` (classic script, not a module) containing **only** the landing code from `scripts/artTimeline.js`: the `landing*` element lookups, `escapeHTML` (used by the About word animation), About panel open/close/word animation, hold-to-enter (all `HOLD_*` / clip-path logic), and the landing audio/mute logic (including the document-level "play on first click" listener, unchanged). Copy the code, don't rewrite it.
   **Not landing code, delete with the timeline:** `CENTURIES`, `IIIF`, `COPYRIGHT_HTML`, `artworksCache`, `lastDetailId`, `hide`/`show`, `returnToGallery`, `buildTimeline` and its init call, `openGallery`/`closeGallery`, `showDetail`, `showArtist`, and the blob SVG animation (`blobSVG`, `blobPoint`, `catmullRom`, `animate`), which is appended to `#gallery-overlay`, not the landing page. (`CENTURIES` and `IIIF` are recreated in `scripts/gallery/core/` by SPEC-01.)
3. Rename `enterTimeline()` to `enterGallery()`. It does exactly what `enterTimeline()` did (hide the landing page, remove `landing-active` from `body`) and then calls `document.dispatchEvent(new CustomEvent("landing:enter"))`.
4. Delete `scripts/artTimeline.js`. In `index.html`, replace its `<script>` tag with `<script src="scripts/landing.js"></script>` followed by `<script type="module" src="scripts/gallery/main.js"></script>`.
5. In `index.html`, delete the timeline markup: `#timeline-view`, `#artwork-container`, `#gallery-overlay` (and children), `#detail-view`, `#artist-view`. Keep `header`, `main`, `footer` and the landing markup. Add inside `main`:
   ```html
   <div id="gallery-root" hidden>
     <p class="gallery-placeholder">The 3D gallery is being built.</p>
   </div>
   ```
6. Create the placeholder `scripts/gallery/main.js` (ES module, about 10 lines): on `landing:enter`, remove `hidden` from `#gallery-root`. Nothing else. SPEC-02 replaces this file.
7. In `styles/default.css`, delete every rule that only styles removed elements: `#timeline-view…`, the timeline/century/era rules between the landing section and `#gallery-overlay`, `#gallery-overlay…`, `.gallery-*`, `.detail-*`, `#detail-view`, `#artist-view`, `.artist-*`, `.view-footer`, and keyframes used only by them (`gallerySpin`, `galleryCounterSpin`, …). Keep all `:root` variables, base styles, `body.landing-active…`, `#landing-*`, `.landing-*`, fonts and keyframes used by the landing page. When unsure whether a rule is used by the landing page, keep it and list it in the report.
8. Add one rule for the placeholder: `#gallery-root .gallery-placeholder` centered, using existing CSS variables.
9. **After:** reload in Chrome, repeat the three screenshots as `04a-after-*.png`, compare them with the "before" ones, complete hold-to-enter, and confirm the placeholder appears. Check the console (no errors) and the Network tab (no request for `artTimeline.js`, no request for `three`).

## Acceptance criteria
- AC1 — Before/after screenshots of the landing page look the same (Chrome check, MT-01).
- AC2 — Hold-to-enter hides the landing page and shows the placeholder; About panel, word animation and audio toggle still work.
- AC3 — `grep -rn "timeline-view\|detail-view\|artist-view\|gallery-overlay\|artTimeline" index.html scripts styles` returns nothing.
- AC4 — No console errors; no `three` request (NFR-12).
- AC5 — `npm test` still green.

## Files touched
Modified: `index.html`, `styles/default.css`. New: `scripts/landing.js`, `scripts/gallery/main.js` (placeholder), `screenshots/04-implementation/04a-*.png`. Deleted: `scripts/artTimeline.js`.

## Notes
- The ambient audio starts on the first click anywhere and keeps playing after entering. That's v1 behavior and stays unchanged; whether audio continues inside the gallery is a later design decision.

## Out of scope
Any change to how the landing page looks or behaves. Anything 3D. The import map (already added in setup).
