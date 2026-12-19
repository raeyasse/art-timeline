# 02 — Requirements

IDs are referenced by specs (`docs/specs/`) and tests (`docs/test-plan.md`).

## 1. Functional requirements

| ID | Requirement | Priority |
|---|---|---|
| FR-1 | Completing the landing page's existing hold-to-enter control takes the visitor into the 3D gallery. The landing page is otherwise unchanged. | Must |
| FR-2 | The gallery has 6 rooms, one per era (Early Renaissance, High Renaissance, Baroque, Rococo, Romanticism, Impressionism), connected in chronological order by doorways. *(v2; was 5 rooms)* | Must |
| FR-3 | Each room displays up to 12 artworks from its era, fetched with v1's existing era query (20 results). Artworks without an `image_id` are skipped. | Must |
| FR-4 | Each painting is displayed at its real aspect ratio (from the loaded image), fitted inside a fixed wall slot with a frame, slots spaced evenly along the walls. | Must |
| FR-5 | The visitor moves with W/A/S/D or arrow keys and looks around with the mouse (pointer lock). | Must |
| FR-6 | The visitor cannot walk through walls; they can pass through doorways. | Must |
| FR-7 | Each room shows its era name and date range so the visitor knows where they are. | Must |
| FR-8 | Clicking a painting (crosshair on it) zooms the camera to face it and opens an info panel with title, artist, date, medium and place of origin (v1's artwork detail request). | Must |
| FR-9 | Esc or a "Back" button closes the info panel and returns the camera to where the visitor stood. | Must |
| FR-10 | A loading indicator shows while a room's artworks load; a painting that fails to load shows a placeholder frame. | Must |
| FR-11 | If the API fails for a room, the visitor sees an error message with a retry option; other rooms keep working. | Should |
| FR-12 | If WebGL is unavailable or the device is touch-only, the visitor sees a clear "desktop browser required" notice instead of a broken scene. | Should |
| FR-13 | An on-screen hint explains controls ("Click to look around · WASD to move · Click a painting to inspect · Esc to release"). | Must |
| FR-14 | A way back to the landing page is always available from the gallery. | Should |
| FR-15 | Rooms load progressively: the current room first, then its neighbours, then the rest in the background, so no room is empty when it first comes into view. *(v2; was lazy loading of nearby rooms only, see ADR-010)* | Should |
| FR-16 | The floor plan is the owner-approved six-room symmetric loop (sizes, doorways and the intentional gap in SPEC-05a). | Must |
| FR-17 | Walls have visible thickness; paintings hang slightly off the wall with no flicker or bleed-through from the other side. | Must |
| FR-18 | The eras cover 1400–1900 without gaps, and each has a one-line description. | Must |
| FR-19 | A corner map (top-left) shows the floor plan, the current room, and the visitor's position and facing direction. | Must |
| FR-20 | Pressing M shows a bird's-eye view of the whole gallery with each room's era, years and description; M or Esc returns. | Must |
| FR-21 | In the bird's-eye view, clicking a room moves the visitor into that room. | Should |
| FR-22 | Rooms have classic gallery millwork: baseboard, wainscot with panels, chair rail, picture rail, crown molding, door casings and stone thresholds, with parquet floors (FR-31). | Should |
| FR-23 | Each room is lit softly by a neutral laylight; each painting has a brass picture light whose warm light falls downward onto it; no harsh hotspots. | Should |
| FR-24 | Paintings hang in molded gilt frames styled per era; works on paper get a cream mat. | Should |
| FR-25 | Each era room has its own wall colour. | Should |
| FR-26 | The three largest rooms have a bench on a rug in the room's era colours; visitors can't walk through the bench; furniture hides in the map view. | Could |
| FR-27 | Walls show depth: readable wainscot panels, an architrave below the frieze, and soft contact shadows where mouldings meet. | Should |
| FR-28 | Paintings fill their slot without stretching, hang clear of the wainscot, and have a soft shadow behind each frame. (Real artwork sizes were tried and reverted, ADR-013.) | Should |
| FR-29 | Every painting has a small museum wall label (unreadable at rest) to the right of its frame, bottom-aligned. | Should |
| FR-30 | In zoom, the painting is composed left of centre and its details appear in a card lifted from its wall label, never covering the painting. | Must |
| FR-31 | Every room has Versailles parquet, without glare. (Planks in the small rooms were tried and dropped by the owner.) | Could |
| FR-33 | The gallery opens with no start card and the visitor can walk at once; mouse-look starts on the first click (or automatically where the browser allows). The controls show as a one-line glass bar at top centre that fades after the first move, return with H, and never overlap other HUD elements. | Should |
| FR-34 | Rooms show only flat, public-domain works: paintings first, then drawings and watercolours; AIC's highlighted works first. | Should |
| FR-35 | The reading card shows the artwork's short description when AIC has one. | Could |
| FR-36 | The reading card is grouped like a museum label: artist and nationality, title with date, medium; the description; credit and a quiet Back with an Esc hint. | Should |
| FR-37 | R rehangs the current room with the next set from AIC's ranked list (highlights first), live, remembered per era. | Could |
| FR-38 | ~~Low-poly visitors (2–3 per room) wander, admire paintings and sit, never blocking the visitor's painting or path, at 60 fps on the reference device.~~ Dropped by the owner (2026-12-19): the quiet, empty gallery fits better. | Won't |
| FR-39 | A waist-level camera mode takes square photos onto a 10-exposure roll kept in the browser, with download and delete. | Could |
| FR-40 | ~~The orb holds up to 5 paintings the visitor collects; clicking one returns to it.~~ Dropped by the owner (2026-12-18). | Won't |
| FR-32 | Each doorway names the room it leads to in gilt lettering inscribed in the frieze (no plaque) and has an overdoor cornice. | Should |

## 2. Non-functional requirements

| ID | Category | Requirement (measurable) |
|---|---|---|
| NFR-1 | Performance | ≥ 50 fps average on a mid-range laptop (integrated GPU) while walking a fully loaded room, measured with stats.js (reference device: the owner's M1 MacBook, target ≥ 55 fps after SPEC-14). |
| NFR-2 | Performance | First room is walkable (geometry visible) within 3 s on broadband; paintings stream in afterward. |
| NFR-3 | Efficiency | ≤ 16 textures per room at ≤ 400 px wide on walls (room capacity from SPEC-05a, 82 total); zoom loads one 843 px image. *(v2; was ≤ 12)* |
| NFR-4 | API etiquette | ≤ 1 API search request per room per session (cached); never more than 10 requests/min in normal use. |
| NFR-5 | Security | No API string is inserted into the DOM as HTML without escaping or sanitizing (see `security.md`). |
| NFR-6 | Maintainability | All pure logic (API mapping, layout, collision, movement) lives in DOM-free / Three-free ES modules with unit tests. |
| NFR-7 | Testability | `node --test` runs with zero installs and passes before any merge. |
| NFR-8 | Compatibility | Works on current desktop Chrome, Edge, Firefox and Safari. |
| NFR-9 | Accessibility | Info panel is real HTML (screen-reader readable), keyboard-closable, readable contrast (WCAG AA). Controls are keyboard-only (no mouse-only actions other than look). |
| NFR-10 | Deployability | Runs as static files from GitHub Pages with no build step. |
| NFR-12 | Performance | The landing page doesn't download Three.js; it is loaded only after hold-to-enter completes. |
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
- AC1: Completing hold-to-enter hides the landing page and starts the gallery. *(FR-1)*
- AC2: The controls hint is shown before the first click. *(FR-13)*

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
- AC2: Panel shows title, artist, date, medium, place of origin. *(FR-8)*
- AC3: Esc/Back returns me to where I was standing. *(FR-9)*

**US-5 (Daniel) — Things go wrong gracefully**
As a visitor, I want clear feedback when something is loading or broken so that I don't think the site is dead.
- AC1: Loading indicator while artworks load. *(FR-10)*
- AC2: Broken image → placeholder frame, rest of room fine. *(FR-10)*
- AC3: API failure → message + retry; a way back to the landing page is always visible. *(FR-11, FR-14)*

**US-6 (Prof. Okafor) — Works first try**
As an evaluator, I want the deployed site to load quickly and run smoothly so that I can assess it without setup.
- AC1: First room walkable within 3 s. *(NFR-2)*
- AC2: ≥ 50 fps while walking. *(NFR-1)*
- AC3: No console errors on a normal walkthrough.

**US-7 (Daniel) — Unsupported device**
As a phone user, I want to be told the 3D gallery is desktop-only so that I don't get stuck on a broken screen.
- AC1: Touch-only / no-WebGL devices see a clear notice after the landing page; no 3D scene is started. *(FR-12)*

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
| FR-1, FR-12, FR-13, FR-14 | MT-01, MT-11, MT-12, MT-16 |
| NFR-1, NFR-2 | MT-13 (stats.js measurement) |
| NFR-5 | `tests/sanitize.test.js` + code review checklist |
| NFR-6, NFR-7 | `tests/purity.test.js` + `npm test` before every merge |
| NFR-8, NFR-10 | MT-14 on deployed URL |
| NFR-12 | MT-01 (Network tab: no `three` request before entering) |
| FR-16, FR-17, FR-18 | `floor-plan.test.js`, `eras.test.js` + MT-02, MT-03, MT-05 (SPEC-05a/b/c) |
| FR-15 | `load-queue.test.js` + Network tab check (SPEC-05c AC4) |
| FR-19 | `map-projection.test.js` + SPEC-06 AC2 |
| FR-20, FR-21 | `map-view-math.test.js` + SPEC-07 AC2–AC4 |
| FR-22, FR-25 | `era-style.test.js`, `millwork.test.js` + SPEC-08a AC2–AC4 |
| FR-23 | SPEC-08b AC2–AC4 |
| FR-24 | `frame-profiles.test.js` + SPEC-08c AC2–AC4 |
| FR-23 (rev.), FR-27 | `picture-lights.test.js`, `millwork.test.js` + SPEC-09b AC2–AC5 |
| FR-26 | `furniture.test.js` + SPEC-09a AC2–AC4 |
| FR-28 | `layout.test.js`, `frame-profiles.test.js` + SPEC-09c AC2–AC4 |
| FR-29, FR-30 | `wall-labels.test.js`, `zoom-math.test.js` + SPEC-10 AC2–AC5 |
| FR-31 | `floors.test.js` + SPEC-11 AC2–AC4 |
| FR-33 | `hud-layout.test.js` + SPEC-12 AC2–AC6 |
| FR-34, FR-35 | `eras.test.js`, `artwork-selection.test.js`, `aic-api.test.js` + SPEC-13 AC2–AC4 |
| FR-32 | `millwork.test.js`, `floors.test.js` (inscription rects) + SPEC-11 AC5–AC6 |
| NFR-9 | MT-12 |

(MT-xx = manual test cases in `docs/test-plan.md`.)
