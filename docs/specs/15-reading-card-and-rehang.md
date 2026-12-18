# SPEC-15 — Reading card layout and the rehang control

- **Branch:** `feature/card-and-rehang` · **Lane:** X · **Round:** 8 · **Wave:** 1 · **Model:** Sonnet
- **Requirements:** FR-36, FR-37
- **Approval:** required · **Status:** draft

## Goal
Two owner requests that both touch the artwork data: (1) the reading card follows museum-label conventions and Gestalt grouping instead of evenly spaced lines; (2) visitors can rehang a room with the next set from AIC's ranked list (highlights first), staying live. ADR-016.

## Part 1 — reading card (`shell/info-panel.js`, `styles/info-panel.css`)
1. **Three groups, bigger gaps between than within** (spacing scale about 4 / 14 / 26 px):
   - *Who and what:* artist (Jost 500, 15px — no longer bold-and-large), then a muted line with nationality and life dates, then the **title in italic Cormorant with the date on the same line** (", 1822" in Jost), then the medium.
   - *Story:* the short description, **darker** than the metadata (about #463f38) at 15px, line-height 1.65.
   - *Footer:* a gold hairline, then the credit ("Art Institute of Chicago") on the left and **Back** on the right as a quiet text link with a small "Esc" key hint. Remove the heavy double-outlined BACK button.
2. **Nationality line:** add `artist_display` to the search fields; use its second line (e.g. "American, 1774–1825") when present, else fall back to `place_of_origin`, else omit the line. textContent only.
3. Keep: lift animation, focus handling, `role="dialog"`, Esc, AA contrast, long text scrolls inside the card.

## Part 2 — rehang (`core/eras.js`, `core/aic-api.js`, `core/artwork-selection.js`, `shell/app.js`, `shell/paintings.js`, `shell/hud.js`)
4. Each room keeps a **page** into its era's ranked list (the existing query, sorted highlights first). Page 1 is today's hang.
5. **R rehangs the room you are in** with the next page (one live search with AIC `page`/`limit` paging), wrapping to page 1 past the end (use the response's pagination total). The page per era is remembered in localStorage (try/catch; unavailable → session only).
6. Rehang is graceful: the room's paintings and labels fade out, swap, fade back in. Picture lights and shadows follow the new sizes. A failed fetch keeps the current hang and shows the existing error chip.
7. Add **R rehang** to the controls list (H). Ignore R while zoomed or in the map view, and during a rehang already running.

## Acceptance criteria
- AC1 — npm test green. Tests first: nationality-line parsing (two-line, one-line, empty); title/date formatting; page URL building and wrap-around; stored page parsing (missing, corrupt, out of range).
- AC2 — 👤 Card reads as three groups; date on the title line; Back is quiet with Esc.
- AC3 — 👤 R in a room hangs a new set with a smooth fade; returning later remembers the page.
- AC4 — 👤 Same request count on entry as today (one search per room).

## Files (Lane X owns)
`shell/info-panel.js`, `styles/info-panel.css`, `core/eras.js` + test, `core/aic-api.js` + test, `core/artwork-selection.js` + test, new `core/rehang.js` + test, `shell/paintings.js`, `shell/hud.js` (R key and list item only), `shell/app.js` (rehang wiring only).
