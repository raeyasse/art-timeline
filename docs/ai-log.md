# AI Interaction Log

One entry per meaningful interaction. Screenshots live in `/screenshots/<phase>/` and are linked by filename.
**Decision** column: accepted · rejected (why) · modified (how).

## Screenshot naming
`screenshots/<NN-phase>/<NN>-<tool>-<short-topic>.png`
Phases: `00-v1-2d`, `01-planning`, `02-requirements`, `03-design`, `04-implementation`, `05-testing`, `06-docs`, `final-app`.

---

## Phase 00 — v1 (2D timeline, pre-project)
The 2D timeline existed before this project; it was built while learning REST APIs. Any surviving prompts are in `screenshots/00-v1-2d/`. Baseline is tagged `v1.0-2d-timeline`.

## Phase 01 — Planning (Claude Opus 5.5, 2026-12-08)

| # | Prompt (summary) | AI output | Decision / what I did | Screenshot |
|---|---|---|---|---|
| P1 | Attached assignment PDF; asked for a high-level breakdown and for Claude to collect context before building | Section-by-section breakdown; flagged deadline; 9 context questions | Accepted as roadmap | `01-planning/01-claude-assignment-breakdown.png` |
| P2 | Shared repo; asked for WebGL vs Three.js tradeoffs and candidate technologies | Claude cloned the repo, found vanilla JS / no build; compared raw WebGL, Three.js, Babylon, A-Frame, R3F; flagged CORS, rate limit, mobile risks | Accepted Three.js | `01-planning/02-claude-webgl-vs-threejs.png` |
| P3 | Asked to explain Playwright | Explained E2E testing, mocking, canvas limitation | **Rejected Playwright** — canvas is opaque to DOM testing; cost too high for scope (became ADR-004) | `01-planning/03-claude-playwright.png` |
| P4 | Chose Three.js + Vite + Vitest + stats.js; asked what's missing | Gap list incl. testable architecture; Claude found unescaped `artist.description` (XSS) in v1 code | Accepted core/shell split; XSS logged as BUG-01 | `01-planning/04-claude-gaps.png` |
| P5 | Asked how to keep 2D and add 3D using branches | Recommended tag + one app with short-lived feature branches over long-lived parallel branches | Accepted (ADR-002) | `01-planning/05-claude-branching.png` |
| P6 | Asked about "agent orchestration" and parallel branches | Clarified the rubric says *AI* orchestration; explained roles, file handoffs, git worktrees | Accepted role model | `01-planning/06-claude-orchestration.png` |
| P7 | Asked how to add a second AI | Role-first approach; builder/reviewer pattern; reviewer prompt template | Chose GPT Sol 6.2 (medium) as reviewer | `01-planning/07-claude-second-ai.png` |
| P8 | Asked what else is missing for the assignment | Checklist: open decisions, spec + loop engineering, SDLC artifacts, evidence | Accepted | `01-planning/08-claude-missing.png` |
| P9 | Gave decisions (desktop only, room per era, zoom, keep landing, Pages); asked whether Vite/Vitest are needed | Claude reversed its earlier Vite recommendation: no build + `node --test` is enough; drafted all planning docs | Accepted; **note:** earlier Claude had said Vite "makes testing much easier" — when challenged, it agreed a zero-install runner covers our needs. Example of questioning an AI recommendation (ADR-003) | `01-planning/09-claude-decisions-and-docs.png` |
| P10 | Asked how to preserve the 2D version | Claude repeated its plan: tag + keep 2D live in the app as the mobile fallback; asked whether to fix v1's era labels | Tag accepted; asked for release text | `01-planning/10-claude-preserve-2d.png` |
| P11 | Asked for release title + description | Release notes incl. known issues (XSS, label mismatch) | Accepted; published `v1.0-2d-timeline` release | `01-planning/11-claude-release-notes.png` |
| P12 | Owner decision: replace the timeline with the gallery, keep landing, reuse v1's API calls as-is | Claude updated plan, requirements, architecture (ADR-002 superseded → ADR-007), specs 00–04, test plan, CLAUDE.md, security.md | **Owner overrode Claude's recommendation** (keep 2D live as fallback). Reason: the tag/release already preserves v1, so live 2D = duplicate code to maintain. Trade-off accepted: phones get a notice instead of a working fallback | `01-planning/12-claude-replace-timeline.png` |

## Phase 02 — Setup (Claude Opus 5.5)

| # | Prompt (summary) | AI output | Decision / what I did | Screenshot |
|---|---|---|---|---|
| S1 | "Let's focus on setup" | `chore/setup` branch: folder structure, `package.json` (test/start scripts, no dependencies), `.gitignore`, `.editorconfig`, `.nojekyll`, Three.js 0.187.0 import map, first architecture test; verified CDN paths and ran tests, which caught X3 and X4 | | `02-setup/01-claude-setup.png` |

## Phase 03 — Orchestration setup (Claude Opus 5.5)

| # | Prompt (summary) | AI output | Decision / what I did | Screenshot |
|---|---|---|---|---|
| O1 | Asked about Claude.ai vs Claude Code, model choice, and how ChatGPT fits | Role split: claude.ai = coordinator, Claude Code = implementer (Opus for math lanes, Sonnet for routine), GPT = reviewer | Accepted | `03-orchestration/01-claude-tools-split.png` |
| O2 | Asked about the ChatGPT handoff, whether GPT Sol 6.2 medium is enough, giving GPT the repo link, Claude in Chrome, worktree orchestration, terminal vs VS Code | Proposed reviewer brief + calibration test, repo-link caveats, Chrome smoke checks, 6 lanes in 3 waves with file ownership | **Chose terminal over the VS Code extension** (I read diffs in VS Code myself). Asked Claude to make the Chrome checks do exactly what we want | `03-orchestration/02-claude-orchestration-plan.png` |
| O3 | "Provide the handoff" | `docs/orchestration.md`, 11-step loop in `CLAUDE.md` with Chrome check and git/PR rules, `docs/handoff/reviewer-brief.md`, calibration diff + separate answer key, Wave 1 kickoff prompts; split SPEC-04 into 04a/04b | Accepted; Claude caught its own error in SPEC-04a (X5) and a CSS class-name collision (old `.gallery-*`), now prevented by scoping under `#gallery-root` | `03-orchestration/03-claude-handoff.png` |

## Reviewer calibration (GPT Sol 6.2)

| Setting | High-severity caught (P1, P2) | Total caught (of 7) | Decoys flagged (of 5) | Invented issues | Conclusion |
|---|---|---|---|---|---|
| medium | | | | | |
| high | | | | | |

## Phase 01b — Review of planning docs (GPT Sol 6.2)

| # | Prompt | Findings | Decision per finding | Screenshot |
|---|---|---|---|---|
| R1 | GPT Sol 6.2 (high), diff review of feature/gallery-core via repo link | 7 findings: cache defaults (F1, F2), collision edge cases (F3, F4), hanging test (F5), purity-guard gap (F6), aspect clamping (F7) | Deferred all to after submission: none is reachable in the live app (it passes long-lived caches, uses default max, fixed 0.35 m radius). F7 (clamping distorts extreme images) is a real coordinator spec mistake, logged for follow-up. | `05-testing/01-gpt-review.png` |

## Phase 04 — Implementation (Claude Code, terminal, one worktree per lane)

| # | Lane / spec | Model | What happened | Owner decision | Screenshot |
|---|---|---|---|---|---|
| I1 | A · SPEC-00 spike | Sonnet + Chrome | Texture never rendered in the automated browser; curl showed `Access-Control-Allow-Origin: *`. Agent refused to force the yes/no AC and reported "inconclusive" | Proceed with WebGL textures; logged as open risk | `04-implementation/01-lane-a-report.png` |
| I2 | B · SPEC-01 core | Opus | Plan raised 12 questions incl. architecture.md signature drift (X10) and in-flight request caching; 71 tests written first; 1 fix attempt (float drift); corrected one of its own wrong tests | Approved with 8 answers; merged | `04-implementation/02-lane-b-plan.png` |
| I3 | C · SPEC-04a landing | Sonnet + Chrome | Found the Escape listener mixed landing and timeline code (not in spec); before/after screenshots pixel-compared | Approved; asked for aria-label fix; merged | `04-implementation/03-lane-c-report.png` |
| I4 | D · SPEC-02 rooms | Sonnet + Chrome | First run **stopped** because B and C weren't merged (Orient step). Plan found spec 02 missing core functions (X6) | Lane D allowed to add `core/rooms-state.js` test-first; owner took room screenshots manually to save tokens | `04-implementation/04-lane-d-plan.png` |
| I5 | F · SPEC-04b fallbacks | Sonnet | Found the planned CSP would block Google Fonts; proposed hashing a one-line import map so CRLF/LF doesn't change the hash | Approved; merged first (owns hud.js) | `04-implementation/05-lane-f-plan.png` |
| I6 | E · SPEC-03 zoom | Sonnet | Built everything except 6 wiring lines in F's `app.js`, waited for F to merge, then rebased and wired | Approved; merged | `04-implementation/06-lane-e-report.png` |
| I7 | E · owner feedback | Sonnet | Owner testing: paintings not clickable from mid-room (X7) and full instructions card reappearing after every zoom | Pick distance 6 → 12 m; Back re-locks the pointer; Esc shows a small hint | `04-implementation/07-owner-feedback.png` |

## Phase 05 — Round 2 design (Claude Opus 5.5, claude.ai)

| # | Prompt (summary) | AI output | Decision / what I did |
|---|---|---|---|
| D1 | Asked to walk through the endpoints and the artwork selection logic | Explained the 3 AIC endpoints, filtering, lazy loading and caching from the merged code | Found the era labels still mismatched (BUG-02); fixed in PR #13 |
| D2 | Why can't art load locally? Checked AIC's official API docs | Docs say CORS is open and browser use is intended; the 403 from localhost is undocumented | Kept live API; local proxy parked |
| D3 | Reported black bars and flicker around paintings | Diagnosed z-fighting (frame back on the wall plane) and bleed-through from back-to-back paintings on zero-thickness walls | Frame offset + thicker walls (FR-17) |
| D4 | Asked for more interesting floor plans | 4 layouts, then 3 sightline-blocking variants, then room sizes | **Rejected** the coordinator's entrance lobby, return hall and "atmosphere" ideas as generic or unnecessary; asked for six rooms |
| D5 | Chose layout A, then required symmetry: rooms 4 and 6 equal, then 1 and 3 equal; questioned the doorway placement | Coordinator admitted the first doorway placement had no design reason; re-drew them centered | Final plan: ADR-009 |
| D6 | Asked for a design audit | Audit suggested closing the gap between the middle rooms | **Kept the gap on purpose** (distinctive shape for the map) |
| D7 | Sixth era: forward or fill the gap? | Found the 16th century was entirely missing; recommended filling it, and Romanticism to 1859 | Six continuous eras, 1400–1900 (FR-18) |
| D8 | Proposed a corner map plus an M bird's-eye view with era descriptions and click-to-fly | Designed both; flagged the stats panel conflict | FR-19–21; specs 06 and 07 |
| D9 | Asked whether lazy loading still works | No: the map view and click-to-fly expose unloaded rooms | Progressive loading (ADR-010) |
| D10 | Asked about agent swarms | Explained lead-agent swarms vs. manual lanes; noted usage cost and less visibility | **Kept manual orchestration with worktrees** for control |

## Phase 06 — Round 2 implementation (Claude Code)

| # | Lane | What happened | Owner decision |
|---|---|---|---|
| R2-1 | G | Plan flagged that removing old core functions would break the live gallery until 05c | Accepted a temporary broken gallery instead of an integration branch |
| R2-2 | I | Smoke test found paintings could be clicked through walls (344 of 6,250 sampled views) | Fixed: walls block picking |
| R2-3 | J | Coordinator told the lane to read the camera heading; coordinator then caught that `rotation.y` is wrong when looking up/down | Uses `getYaw()` from the quaternion |
| R2-4 | K | Corrected two coordinator instructions: labels were already at the floor center (the visible floor was the issue), and 55% opacity failed AA contrast | Visible-floor anchor, 75% opacity |
| R2-5 | Owner | Live testing: API outage/rate limit during testing; brown hover looked bad; wanted a Google Maps-style view cone; cone passed through walls | Gold outline + ring crosshair; cone icon; ray-cast cone that stops at walls |

## Phase 07 — Round 3 design (Claude Opus 5.5, claude.ai)

| # | Prompt (summary) | Decision |
|---|---|---|
| D11 | "Colors and rooms look bad; I want elegant, high-class: trim, millwork, molding, better lights and frames" | Coordinator proposed classic picture-gallery design; owner took the defaults: wall colour per era, classic and rich, frames per era (ADR-011) |
| D12 | Asked to tag the current state first; asked whether a release is needed | Tag `v2.1-six-room-gallery`, no release |

## Phase 08 — Round 4 design (Claude Opus 5.5, claude.ai)

| # | Prompt (summary) | Decision |
|---|---|---|
| D13 | Proposed a centre bench and rug, contact shadows and warmer picture light, more varied hanging | Coordinator flagged that furniture would sit under the map view's floor labels; owner limited it to the three largest rooms (symmetric), fading out in map view |
| D14 | Screenshot: light harsh and bunched in one spot; wainscot a flat white block | Coordinator traced it in the code: round additive glow centred on the frame top, wall-tinted; exposure 1.5 clipping the trim; trim and panel nearly the same colour |
| D15 | Suggested a moulding strip under the frieze for a classical entablature | Coordinator found a picture rail already there but too small and blown out; upgrade it to a 12 cm architrave instead of adding a second strip |
| D16 | Questioned warming the main light: "main light is usually cooler" | **Owner corrected the coordinator's plan**: room light stays neutral; warmth from picture lights and materials (ADR-012) |
| D17 | Live check: works shrank at 1:1 real scale; then at ×1.6, uneven gaps and tall frames near the ceiling | **Owner reverted real sizes**; kept the no-stretch fix, hanging band, frame shadows and zoom step-back |

## Phase 09 — Round 5 design (Claude Opus 5.5, claude.ai)

| # | Prompt (summary) | Decision |
|---|---|---|
| D18 | Asked for a museum label next to each painting; then proposed scribbled text that only becomes real on click, reusing fetched data | Owner's idea adopted: one shared scribble texture, one live label |
| D19 | The black info panel hides paintings; asked how the white card could replace it | Coordinator compared three options and calculated that a readable 3D label fails at zoom distance; owner chose a composed zoom plus a card lifting off the wall |
| D20 | Pointed out labels sit bottom-right; then that reading bottom-right in zoom is awkward; asked for a small card | Wall: 15 × 10 cm, bottom-right; zoom: card glides to a vertically centred reading position (ADR-013) |
| D21 | Picked Versailles parquet and plain oak planks from image search | Option B: Versailles in the three large rooms, planks in the small ones (symmetric) |
| D22 | The black room plaque looks out of place; wanted a crown moulding above the doors | Coordinator sketched gilt lettering in the frieze plus an overdoor cornice; owner approved (FR-32) |
| D23 | The start card breaks immersion; wanted the controls out of sight and as icons (WASD keycaps), strip at the top, spawn unchanged | Coordinator noted browsers need one click for mouse-look; card removed, faint hint, top-centre icon strip that tucks away and avoids the map and room chip (FR-33) |
| D24 | Liked the Versailles floor so much: "do the other floor for all" | Versailles in all six rooms; planks removed |
| D25 | Grey bars swapping to text during the lift looked jarring | Real text from the start of the lift, coming into focus; tiny nonsense text on wall labels |
| D26 | Wanted no click-to-start on arrival or after the map, no permanent keyboard icon, and a box like a reference image | Coordinator explained the browser rule for mouse lock; walking works without a click, lock attempted where allowed |
| D27 | Rejected the ivory controls box ("not elegant"), then the italic phrase | Owner chose option A: glass bar with gold key letters, same pattern for every item |
| D28 | Asked about current API calls, filtering and other endpoints | Coordinator listed the 3 request types and AIC fields/endpoints from the docs; owner chose flat works only, highlights first, short description; `/msearch` dropped after the coordinator showed the gain is ~5 of ~90 requests (ADR-014) |

## Phase 10 — Performance (Gemini audit, Claude review, owner measurement)

| # | What happened | Decision |
|---|---|---|
| D29 | Owner brought a performance audit from Gemini (~16 fps on M1): nine optimisations plus room culling and a 3-light pool | Coordinator kept the nine, rejected culling and the pool with ray-cast evidence (every room sees 5 of 6 rooms); Gemini agreed |
| D30 | Media re-encode: Gemini's plan targeted 2–3.5 MB with CRF 24 | Coordinator tested: CRF 23 grew the file to 30 MB (grass is very hard to compress); shipped CRF 31 at 9.5 MB with side-by-side stills, same frames (PR #45) |
| D31 | Coordinator linked to the owner's PC folder; pushes are blocked from that sandbox, and an attempt to save via the owner's Chrome was blocked by auto mode | Owner's Claude Code tab pushes and merges; coordinator prepares branches in the folder |
| D32 | Debug switches (PR #48): `area=0` gave 60 fps, others no gain | Bake the laylight (SPEC-14, ADR-015) |

## Phase 11 — Round 8 ideas (owner presents, coordinator checks, then executes)

| # | Owner idea | Outcome |
|---|---|---|
| D33 | Screenshot camera with a film roll of 5–10 | Coordinator explained browser storage (IndexedDB, no login, per browser), the WebGL capture timing and branding (no Kodak logo); owner chose a waist-level medium-format camera (from reference photos), square photos, 10 exposures, "Roll full", delete in the contact sheet |
| D34 | NPC visitors | Coordinator sketched three styles and a Sims-DS comparison; owner chose low-poly, muted to the gallery palette, livelier (2–3 per room); built in code, no Blender |
| D35 | Bring back v1's orb | Owner dropped the blob (it broke clicks) and chose a 5-slot personal collection |
| D36 | Reading card: Gestalt check | Coordinator found uneven proximity, the date off the title line, the description styled like metadata and a heavy Back; owner approved the regrouped mock |
| D37 | Country dial (Ethiopia, Nigeria, Mexico, Egypt, Kazakhstan, Canada, Lithuania) | Coordinator ran live counts on AIC, then tested the Met (image CORS blocked, search retired); dial dropped (ADR-016) |
| D38 | Randomizer → "go down the list of masterpieces" | Highlight counts per era showed the Renaissance rooms can't fill a wall with highlights; owner chose rehang on demand down the whole ranked list |

## AI mistakes, failures & corrections (running list for README §4)
| # | Phase | What the AI did wrong / misleading | How it was caught | Outcome |
|---|---|---|---|---|
| X1 | Planning | Claude first recommended Vite + Vitest as making testing "much easier"; for this project's pure-logic tests, Node's built-in runner is enough and avoids setup | Owner asked whether they were really needed | Dropped (ADR-003) |
| X2 | Planning | Claude kept recommending the 2D timeline stay live as a fallback, adding code to maintain | Owner pointed out the release already preserves v1 | Overridden (ADR-007) |
| X3 | Setup | Claude pinned `stats.js@0.17.0/build/stats.module.js` in the import map — that file doesn't exist (the package only ships a non-module `stats.min.js`) | Claude listed the package's files before committing (`npm pack --dry-run`) | Switched to Three's own `three/addons/libs/stats.module.js`: one fewer dependency |
| X4 | Setup | Claude's planned test command `node --test tests/` fails on Node 22 (folder arguments no longer accepted) | The first `npm test` run failed | Changed to `node --test`, which auto-discovers `*.test.js` on Node 20 and 22 |
| X5 | Orchestration | Claude's first draft of SPEC-04a listed the blob SVG animation as landing code to keep; it's actually part of the 2D gallery overlay | Claude re-read `artTimeline.js` before finalizing the spec (`galleryOverlay.appendChild(blobSVG)`) | Spec corrected: blob, `hide`/`show` are removed with the timeline |
| X6 | Implementation | Coordinator's SPEC-02 required lazy loading and a room indicator but defined no core function for "which room am I in / which rooms to load" | Lane D stopped and asked instead of putting logic in the shell | `core/rooms-state.js` added test-first |
| X7 | Implementation | Coordinator's SPEC-03 set the pick distance to 6 m; rooms are 12 m wide, so from mid-room most paintings weren't clickable | Owner's manual test on the live site | Changed to 12 m |
| X8 | Deployment | Coordinator told the owner to deploy `main` to GitHub Pages without asking whether Pages already served the v1 site (the owner's resume link) | Owner | Resume link pointed at a `v1-site` branch temporarily; later switched to the 3D gallery by choice (ADR-008) |
| X9 | Deployment | Coordinator over-generalized from a 2026 article ("AIC blocks automated requests") to "AIC blocks all browsers" and recommended a static data snapshot | Owner: the gallery had shown artwork when served from GitHub Pages | Kept live API, hosting on GitHub Pages (ADR-008); snapshot kept as documented fallback |
| X13 | Design | Coordinator placed the side doorways off-center with no design reason | Owner asked why they were "aligned oddly" | Re-drawn centered |
| X15 | Round 2 | Coordinator's SPEC-05a removed functions the live shell still used, so merging it alone would break the live gallery | Lane G, at plan stage | Owner accepted the temporary break; merged G → H → I |
| X19 | Performance | Gemini's patch 6 called `shadowRect(slot, layout)` and read `rect.x/y/z`, but core's `shadowRect(layout)` returns `{width, height, centerY}`; tests passed because shell code isn't unit-tested. The owner merged Gemini's original file instead of the coordinator's corrected one (PR #46), so shadows vanished live | Coordinator's diff review, then checking main after the merge | Fix merged in PR #47; lesson: always apply the reviewed patch, and shell-only changes need a live check |
| X18 | Round 4 | Coordinator's SPEC-09c asked for 1:1 real artwork sizes without checking how they'd look with evenly spaced slots and a wide-angle camera | Owner's live check | Tried ×1.6, then reverted to uniform slot sizes (D17) |
| X17 | Round 3 | Coordinator's SPEC-08b asked for a round glow "above and around" each painting, tinted by the wall, and then proposed warming the whole room light | Owner's live check and question | Downward fan from the fixture, no wall tint; neutral room light (SPEC-09b) |
| X16 | Round 2 | Coordinator told Lane K to anchor labels at the floor center (they already were) and set years to 55% opacity (fails WCAG AA) | Lane K, at plan stage | Visible-floor anchor; 75% opacity |
| X14 | Design | Coordinator presented its own ideas (grass in the courtyard, the landing video as "the grass field") as if they were part of the project | Owner pushed back | Coordinator separated facts from suggestions; ideas dropped |
| X10 | Implementation | `architecture.md` module map still showed older function signatures than SPEC-01 | Lane B, during planning | Followed the spec; architecture.md updated in the final docs pass |
| X11 | Implementation | Automated Chrome could not load AIC resources from `localhost`; the spike's binary AC4 pushed toward a wrong "fall back" decision | Lane A flagged it as inconclusive rather than forcing it | Owner decision + live testing on GitHub Pages |

## Prompt iterations (v1 → v2) worth showing
| # | Goal | v1 prompt problem | v2 change | Result |
|---|---|---|---|---|
| PI1 | Get Claude Code to verify its own work | Loop said "verify" without saying how | 11-step loop: orient → plan → test-first → ≤3 fixes → scoped Chrome check → fixed report format | Every lane reported in the same format; two lanes stopped correctly instead of guessing |
| PI2 | Parallel lanes without collisions | Specs listed "files touched" only | Added a per-lane "Owns" column + "stop and report if you need another file" | Lanes asked before crossing ownership (D → core, E → app.js) |
| PI3 | Lane D kickoff | First kickoff sent before dependencies merged | Kickoff now names its dependencies; Orient step checks them | Lane D blocked itself until B and C merged |
| PI4 | Reviewer prompt for GPT | Full brief + diff paste was too heavy for the owner | Short prompt: Part 1 brief + branch link + implementer report | Review done in two pastes |
| PI5 | Lane D browser check | Asked for 5 per-room screenshots via console camera moves | Owner takes room screenshots manually; agent checks console + network only | Saved tokens near the session limit |

## Reflection notes (for README §5, write as you go)
- 
