# 02 — Requirements

IDs are referenced by specs (`docs/specs/`) and tests (`docs/test-plan.md`).

## 1. Functional requirements

| ID | Requirement | Priority |
|---|---|---|
| FR-1 | The landing page offers a way to enter the 3D gallery in addition to the existing timeline. | Must |
| FR-2 | The gallery has 5 rooms, one per era (Renaissance, Baroque, Rococo, Romanticism, Impressionism), connected in chronological order by doorways. | Must |
| FR-3 | Each room displays up to 12 artworks from its era, fetched from the AIC API. Artworks without an `image_id` are skipped. | Must |
| FR-4 | Each painting is displayed at its real aspect ratio inside a frame, spaced evenly along the walls. | Must |
| FR-5 | The visitor moves with W/A/S/D or arrow keys and looks around with the mouse (pointer lock). | Must |
| FR-6 | The visitor cannot walk through walls; they can pass through doorways. | Must |
| FR-7 | Each room shows its era name and date range so the visitor knows where they are. | Must |
| FR-8 | Clicking a painting (crosshair on it) zooms the camera to face it and opens an info panel with title, artist, date and medium. | Must |
| FR-9 | Esc or a "Back" button closes the info panel and returns the camera to where the visitor stood. | Must |
| FR-10 | A loading indicator shows while a room's artworks load; a painting that fails to load shows a placeholder frame. | Must |
| FR-11 | If the API fails, the visitor sees an error message with a retry option and a link to the 2D timeline. | Should |
| FR-12 | If WebGL is unavailable or the device is touch-only, the visitor is offered the 2D timeline instead. | Should |
| FR-13 | An on-screen hint explains controls ("Click to look around · WASD to move · Click a painting to inspect · Esc to release"). | Must |
| FR-14 | A link from the gallery back to the 2D timeline is always available. | Should |
| FR-15 | Rooms load their artworks lazily (when the visitor approaches) rather than all at once. | Should |

## 2. Non-functional requirements

| ID | Category | Requirement (measurable) |
|---|---|---|
| NFR-1 | Performance | ≥ 50 fps average on a mid-range laptop (integrated GPU) while walking a fully loaded room, measured with stats.js. |
| NFR-2 | Performance | First room is walkable (geometry visible) within 3 s on broadband; paintings stream in afterward. |
| NFR-3 | Efficiency | ≤ 12 textures per room at ≤ 400 px wide on walls; zoom loads one 843 px image. |
| NFR-4 | API etiquette | ≤ 1 API search request per room per session (cached); never more than 10 requests/min in normal use. |
| NFR-5 | Security | No API string is inserted into the DOM as HTML without escaping or sanitizing (see `security.md`). |
| NFR-6 | Maintainability | All pure logic (API mapping, layout, collision, movement) lives in DOM-free / Three-free ES modules with unit tests. |
| NFR-7 | Testability | `node --test` runs with zero installs and passes before any merge. |
| NFR-8 | Compatibility | Works on current desktop Chrome, Edge, Firefox and Safari. |
| NFR-9 | Accessibility | Info panel is real HTML (screen-reader readable), keyboard-closable, readable contrast (WCAG AA). Controls are keyboard-only (no mouse-only actions other than look). |
| NFR-10 | Deployability | Runs as static files from GitHub Pages with no build step. |
| NFR-11 | Licensing | Artwork credits displayed; project assets' origins documented in README. |

## 3. Personas

### Maya — the art student (primary)
20, studying art history. Uses the site on her laptop to revise eras before exams. Wants to *see* how style changes from room to room and quickly check who painted what. Frustrated by tiny thumbnails and endless scrolling.
**Needs:** clear era labels, readable artwork details, paintings large enough to study.

### Daniel — the casual explorer
34, likes museums but rarely has time to visit. Found the site from a link. Not a gamer; WASD controls are not second nature.
**Needs:** obvious instructions, forgiving movement (no getting stuck), a quick way back out.

### Prof. Okafor — the evaluator
Course instructor grading the project on a desktop browser. Opens the live link, walks through quickly, then reads the repo.
**Needs:** it works first try, loads fast, and nothing is broken or blank.

## 4. User stories with acceptance criteria

**US-1 (Maya) — Enter the gallery**
As a student, I want to enter a 3D gallery from the landing page so that I can explore art spatially.
- AC1: Landing page shows a "Walk the gallery" option alongside the existing enter control. *(FR-1)*
- AC2: Choosing it loads `gallery.html` and shows the controls hint. *(FR-13)*

**US-2 (Daniel) — Walk around**
As a casual visitor, I want simple controls so that I can walk around without frustration.
- AC1: WASD/arrows move, mouse looks after clicking the canvas. *(FR-5)*
- AC2: Walking into a wall stops me but sliding along it still works. *(FR-6)*
- AC3: Esc releases the mouse. *(FR-13)*

**US-3 (Maya) — Travel through eras**
As a student, I want each era in its own room so that I can compare styles across time.
- AC1: Five rooms in chronological order connected by doorways. *(FR-2)*
- AC2: Each room shows its era name and dates. *(FR-7)*
- AC3: Paintings in a room come from that era's date range. *(FR-3)*

**US-4 (Maya) — Inspect a painting**
As a student, I want to zoom into a painting and read its details so that I can study it.
- AC1: Clicking a painting moves the camera to face it, filling most of the view. *(FR-8)*
- AC2: Panel shows title, artist, date, medium. *(FR-8)*
- AC3: Esc/Back returns me to where I was standing. *(FR-9)*

**US-5 (Daniel) — Things go wrong gracefully**
As a visitor, I want clear feedback when something is loading or broken so that I don't think the site is dead.
- AC1: Loading indicator while artworks load. *(FR-10)*
- AC2: Broken image → placeholder frame, rest of room fine. *(FR-10)*
- AC3: API failure → message + retry + link to 2D timeline. *(FR-11, FR-14)*

**US-6 (Prof. Okafor) — Works first try**
As an evaluator, I want the deployed site to load quickly and run smoothly so that I can assess it without setup.
- AC1: First room walkable within 3 s. *(NFR-2)*
- AC2: ≥ 50 fps while walking. *(NFR-1)*
- AC3: No console errors on a normal walkthrough.

**US-7 (Daniel) — Unsupported device**
As a phone user, I want to be told the 3D gallery is desktop-only and be offered the timeline so that I still get a working experience.
- AC1: Touch-only / no-WebGL devices see a notice and a link to the 2D timeline. *(FR-12)*

## 5. Traceability (requirement → verification)

| Requirement | Verified by |
|---|---|
| FR-3, NFR-4 | `tests/aic-api.test.js` (filtering, URL building, caching) + MT-04 |
| FR-4, NFR-3 | `tests/layout.test.js` (aspect ratio, spacing, max per wall) + MT-05 |
| FR-5 | `tests/movement.test.js` + MT-02 |
| FR-6 | `tests/collision.test.js` + MT-03 |
| FR-2, FR-7 | `tests/layout.test.js` (rooms + doorways) + MT-06 |
| FR-8, FR-9 | MT-07, MT-08 |
| FR-10, FR-11 | `tests/aic-api.test.js` (error paths) + MT-09, MT-10 |
| FR-1, FR-12, FR-13, FR-14 | MT-01, MT-11, MT-12 |
| NFR-1, NFR-2 | MT-13 (stats.js measurement) |
| NFR-5 | `tests/sanitize.test.js` + code review checklist |
| NFR-6, NFR-7 | `tests/purity.test.js` + `npm test` before every merge |
| NFR-8, NFR-10 | MT-14 on deployed URL |
| NFR-9 | MT-12 |

(MT-xx = manual test cases in `docs/test-plan.md`.)
