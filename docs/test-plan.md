# Test Plan

## 1. Strategy

| Layer | What | How | When |
|---|---|---|---|
| Unit (automated) | Pure core: API mapping/caching, layout, collision, movement, zoom math, sanitizing | `npm test` → `node --test` (auto-discovers `*.test.js`) (Node ≥ 20, zero installs, `fetch` mocked) | Every change, before every merge (part of the loop in `CLAUDE.md`) |
| Architecture check (automated) | `core/` stays free of DOM/Three imports | `tests/purity.test.js` greps source files | Every change |
| Manual (scripted) | Rendering, controls, feel, performance, fallbacks | Checklist below, results recorded with date + browser | End of each spec + final pass on deployed URL |
| Review | Spec compliance, security rules, Three.js misuse | GPT Sol 6.2 using `docs/ai-workflow.md` §5 | Every PR |

**Why no E2E browser automation:** see ADR-004 in `architecture.md`.

**Environments:** Chrome (latest) primary; Firefox + Safari/Edge for MT-14. Local: `npx serve .` or VS Code Live Server. Deployed: GitHub Pages URL.

## 2. Manual test cases

| ID | Steps | Expected | Req |
|---|---|---|---|
| MT-01 | Open `index.html` with DevTools Network tab open; check landing; complete hold-to-enter | Landing looks/behaves like v1; no `three` request until entering; gallery start card appears | FR-1, FR-13, NFR-12 |
| MT-02 | Click canvas; use WASD and arrows; move mouse | Smooth movement relative to view; diagonal not faster | FR-5 |
| MT-03 | Walk into each wall head-on and at an angle; walk through each doorway | Stop at walls, slide along them, pass doorways | FR-6 |
| MT-04 | In each room, open a painting's info and compare date with era range | Dates fall in the room's era | FR-3 |
| MT-05 | Look at all walls in a room | Correct aspect, framed, no overlaps, none across doorways, eye level | FR-4 |
| MT-06 | Walk from room 1 to 5 | Wall label + HUD chip match the room | FR-2, FR-7 |
| MT-07 | Aim at a painting, click | Highlight on hover; camera zooms; panel shows title/artist/date/medium/credit | FR-8 |
| MT-08 | Press Esc; repeat with Back button | Panel closes, camera returns to exact previous spot | FR-9 |
| MT-09 | Throttle network to "Slow 3G", reload | Loading chip; paintings appear progressively; broken image → placeholder | FR-10 |
| MT-10 | DevTools → block `api.artic.edu`; enter a new room; unblock; Retry | Error + Retry; other rooms unaffected; retry succeeds | FR-11 |
| MT-11 | DevTools device emulation (touch phone) → open `index.html` → hold-to-enter | Desktop-only card with Back button; Three.js not requested | FR-12 |
| MT-12 | Zoom a painting; use only Tab/Enter/Esc; check with screen reader (VoiceOver/NVDA) | Back button focused; panel text read aloud; Esc closes | NFR-9 |
| MT-13 | Open `index.html?debug`, enter; stand in fully loaded room; walk 30 s | stats.js ≥ 50 fps average | NFR-1 |
| MT-14 | Open deployed Pages URL in Chrome, Firefox, Safari/Edge; full walkthrough | Works everywhere; first room walkable < 3 s; no console errors | NFR-2, NFR-8, NFR-10 |
| MT-15 | DevTools → Local Overrides: change an artwork's `title` in the API response to `<img src=x onerror=alert(1)>`; zoom it | Title shows as literal text; no alert | NFR-5 |
| MT-16 | In gallery click "← Exit"; on landing hold-to-enter again | Landing shows; re-entering resumes same spot, no new API requests | FR-14 |

## 3. Results log

| Date | Build / commit | Browser | MT IDs | Result | Notes / bug link |
|---|---|---|---|---|---|
| | | | | | |

## 4. Bug log

| ID | Found in | Description | Cause | Introduced by (AI/human) | Fixed in | Notes |
|---|---|---|---|---|---|---|
| BUG-01 | v1 code review | `artist.description` inserted as raw HTML (XSS risk) | Left unescaped because field contains HTML | Human (v1) | SPEC-04a (removed with artist view) | Found by Claude during planning |
| BUG-02 | v1 code review | Era labels don't match queried ranges (Renaissance "1400 – 1600" vs 1400–1499; Rococo "1700 – 1780" vs 1700–1799) | v1 data | Human (v1) | Fixed (fix/era-labels) | Labels now equal `startYear`–`endYear` in `scripts/gallery/core/eras.js`; asserted in `tests/eras.test.js`. Queries unchanged |
