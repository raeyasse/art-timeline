# SPEC-13 — Better artwork selection and a short description on the card

- **Branch:** `feature/artwork-selection` · **Lane:** U · **Round:** 6 · **Model:** Sonnet
- **Requirements:** FR-34, FR-35, NFR-11
- **Depends on:** round 5 merged (it is)
- **Approval:** required
- **Status:** draft

## Goal
Owner feedback: rooms show sculptures, bowls and other 3D objects next to paintings, and the selection isn't curated. Owner decisions (ADR-014): flat works only, paintings first; AIC's highlighted works first; a short description on the reading card. Public-domain filter added because AIC asks API users to show only public-domain images unless permission is confirmed.

## Behavior
1. **Verify before building (curl, report in the plan):**
   - The exact AIC artwork type titles/ids for paintings and for drawings and watercolours (`/artwork-types`).
   - That a `bool` query with the date range, `is_public_domain: true` and a type filter works with our GET `params` form, and how many works with an `image_id` each era returns (`limit=0` gives the total). If any era has fewer than its slot capacity (12–16), stop and report the counts.
   - Whether `short_description` is plain text or contains HTML, and how often it's filled per era.
2. **Query (core/eras.js):** per era, keep the `date_start` range and add `is_public_domain: true` and a type filter allowing only **Painting** and **Drawing and Watercolor** (names as verified). No 3D objects (sculpture, vessels, armour, furniture, textiles) and no prints, books or photographs. Request up to 40 results (limit ≤ 100). Add fields `is_boosted`, `short_description`; keep the existing ones.
3. **Selection (new pure core function, tested):** from the results, keep records with an image, then order: boosted paintings, other paintings, boosted drawings/watercolours, other drawings/watercolours; keep AIC's order within each group; take the room's capacity. Paintings always fill a room before any work on paper.
4. **Short description (reading card):** if the artwork has a `short_description`, show it as a short paragraph under the medium line, in the card's body style. Strip any markup and set it with `textContent` only. If it's missing, the line isn't shown. The card already scrolls for long text.
5. Cache keys and progressive room loading (ADR-010) stay as they are; still one search per room.
6. Small clean-up: remove the dead `.gallery-start` selectors from `styles/info-panel.css` and `styles/map-view.css`.

## Acceptance criteria
- AC1 — `npm test` green. Tests first: query JSON contains the range, public-domain and type filters and the new fields, with limit 40; selection order and capacity (paintings before works on paper, boosted first within each type, missing images dropped); description stripping (tags removed, entities decoded safely, empty → hidden).
- AC2 — 👤 No sculptures, bowls, armour, textiles or prints on any wall; each room full.
- AC3 — 👤 Rooms open with well-known works.
- AC4 — 👤 Clicking a painting that has a description shows it on the card; one without shows no empty line.
- AC5 — 👤 No new console errors; same number of requests as before.

## Files touched (Lane U owns)
New: `scripts/gallery/core/artwork-selection.js` + test. Modified: `scripts/gallery/core/eras.js` + test, `scripts/gallery/core/aic-api.js` + test, `scripts/gallery/shell/info-panel.js`, `styles/info-panel.css`, `styles/map-view.css` (clean-up only). Stop and report if you need any other file.

## Out of scope
`/msearch` batching (rejected: saves 5 small requests, not worth the risk), blurred previews (`thumbnail.lqip`, later), a "hidden gems" mode, audio guides, tours.
