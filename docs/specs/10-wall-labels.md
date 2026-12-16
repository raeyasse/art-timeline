# SPEC-10 — Wall labels and the lifting card (replaces the black info panel)

- **Branch:** `feature/wall-labels` · **Lane:** R · **Round:** 5 · **Model:** Opus
- **Requirements:** FR-29, FR-30, NFR-5, NFR-9
- **Depends on:** round 4 merged (it is); runs in parallel with SPEC-11
- **Approval:** required
- **Status:** draft

## Goal
Owner feedback: the dark info panel covers the painting, depending on frame and window size. Replace it with a small museum wall label beside every painting that, on click, lifts off the wall into a reading card placed in free space next to the painting. Decisions in ADR-013.

## Behavior
1. **Wall label (every painting):** a small ivory card, **15 × 10 cm**, 5 mm thick, placed **10 cm right of the frame's outer edge**, its **bottom aligned with the frame's bottom**. Faint soft shadow under it (reuse the frame-shadow texture). Placement is pure core from each painting's final outer rect (`getPlacement`/`onSized`).
2. **Scribbled text at rest:** every label shows the same unreadable "text": a few grey lines of varied width (a darker short line, a longer darker line, lighter lines below, a tiny gold rule). One shared procedural texture and **one `InstancedMesh` for all labels**. No real text, no per-painting textures.
3. **Composed zoom:** the zoom framing places the painting **left of centre** and keeps a free area on the right for the card. Portrait and square works keep today's on-screen height; only wide works shrink to fit the left part. On narrow windows (pure rule in core, e.g. too little free width at the current aspect), the card goes **below** the painting and the camera steps back to make room. Painting's screen rect and card's screen rect never overlap.
4. **Lifting card (HTML):** on click, an HTML card starts exactly over the wall label's projected screen rect and glides **up and out** into the free area, growing as it moves; it settles **vertically centred** (slightly above middle) close to the painting's edge. Then the real text fades in. Same timing as the camera glide. `prefers-reduced-motion`: fade only.
   - Look: ivory card (`#f6f1e6`), artist and place in Jost, title in italic Cormorant Garamond, date, medium, a thin gold rule, credit "Art Institute of Chicago". Same data the panel uses today: title, artist, date from the search result; medium and place from the existing detail request (loading and "Details unavailable" states kept).
   - Keeps the panel's accessibility: `role="dialog"`, labelled by the title, Back button and Esc, focus handling, `textContent` only.
5. **Exit:** the card glides back down into the wall label. That label keeps the **real text** (drawn into one reusable canvas texture on a single overlay mesh) until another painting is clicked; then it returns to scribbles. At most one live label texture exists.
6. Remove the old black panel and its styles once the card covers everything it did (nothing unused left).

## Acceptance criteria
- AC1 — `npm test` green. Core tests first: label rect (size, 10 cm gap, bottom-aligned) for small, tall and wide frames; label never reaches the neighbouring slot or the wall end; composed framing keeps painting and card rects apart for painting aspects 0.3–3 and window aspects 1.0–2.4; the narrow-window rule switches to "below"; reduced-motion path.
- AC2 — 👤 From mid-room, labels look like real museum labels: small, unreadable, never competing with the painting.
- AC3 — 👤 Clicking any painting: the card lifts from its label into free space; nothing covers the painting at any window size.
- AC4 — 👤 Esc/Back: the card returns to the wall and that label stays readable until another painting is clicked.
- AC5 — 👤 Keyboard and screen reader still work as with the old panel.
- AC6 — 👤 ≥ 50 fps with `?debug`; report added draw calls (target ≤ 3).

## Files touched (Lane R owns)
New: `scripts/gallery/core/wall-labels.js` + test, `scripts/gallery/shell/wall-labels.js`. Modified: `scripts/gallery/core/zoom-math.js` + test, `scripts/gallery/shell/zoom.js`, `scripts/gallery/shell/info-panel.js` and `styles/info-panel.css` (become the lifting card), `scripts/gallery/shell/app.js` (wiring only). Stop and report if you need any other file.

## Out of scope
Floors (SPEC-11), new API fields, wall labels showing real text without a click.
