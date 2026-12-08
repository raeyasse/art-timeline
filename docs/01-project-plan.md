# 01 — Project Plan

**Project:** Art Timeline → *Walk the Gallery* (3D expansion)
**Owner:** rassefa (engineer) · **AI collaborators:** Claude Opus 5.5 (planner / implementer), GPT Sol 6.2 — medium reasoning (independent reviewer)
**Baseline:** `v1.0-2d-timeline` tag (existing 2D timeline, built before this project while learning REST APIs)
**Deadline:** 2026-12-08, end of day

---

## 1. Purpose

The existing site lets visitors browse Art Institute of Chicago (AIC) artworks on a 2D vertical timeline grouped by art era. This project **replaces the 2D timeline with a walkable 3D gallery**: one room per era, paintings hung on the walls, and a "zoom" interaction to inspect a painting and read its details. The landing page stays. The goal is to make browsing art feel like visiting a museum, not scrolling a list.

The 2D version is preserved as the `v1.0-2d-timeline` tag and GitHub release rather than as live code (ADR-007).

## 2. Scope

### In scope
| # | Item |
|---|---|
| S1 | The existing landing page's hold-to-enter leads into the 3D gallery (same page, `index.html`) instead of the 2D timeline |
| S2 | 5 rooms, one per existing era: Renaissance, Baroque, Rococo, Romanticism, Impressionism |
| S3 | First-person movement on **desktop**: mouse look + WASD/arrow keys, with wall collision |
| S4 | Paintings fetched live from the AIC API using v1's existing era queries, hung on walls at correct aspect ratio |
| S5 | Click a painting → camera zooms to face it, HTML info panel shows title / artist / date / medium |
| S6 | Room labels so the visitor knows which era they are in |
| S7 | Loading, error and "desktop/WebGL required" states |
| S7b | Remove the 2D timeline code and styles (kept in the v1 tag) |
| S8 | Automated unit tests for all pure logic; manual test plan for 3D behavior |
| S9 | Full SDLC documentation + AI workflow evidence; deployed to GitHub Pages |

### Out of scope (explicitly)
- Mobile / touch controls (phones see a "desktop required" notice)
- VR, multiplayer, user accounts, saving favorites
- Sculptures / 3D models of artworks (paintings as flat textured planes only)
- Changing the landing page's design or behavior (only its "enter" target changes)
- Redesigning the API queries: v1's fixed era queries are reused as-is and revisited only if needed
- A build step / bundler (see ADR-003 in `architecture.md`)

## 3. Constraints

| ID | Constraint | Impact |
|---|---|---|
| C1 | ~14 hours of working time remaining | Scope is fixed above; stretch goals only if core is done |
| C2 | Static hosting only (GitHub Pages) | No backend, no server-side caching or API proxy |
| C3 | AIC API rate limit (~60 requests/min per IP) | Fetch one era per room, lazily, and cache results |
| C4 | WebGL textures require CORS headers on images | Must be verified before building (Spike 00) |
| C5 | GPU memory on average laptops | Small texture sizes on walls (400 px wide), larger only on zoom |
| C6 | Must use ≥ 2 AI tools with defined roles | Claude = plan/build, GPT Sol 6.2 = review |
| C7 | All prompts must be screenshotted | Prompts saved in `docs/ai-log.md`; screenshots in `/screenshots` |

## 4. Assumptions
- A1: Visitors use a desktop/laptop browser with WebGL 2 (Chrome, Edge, Firefox, Safari current versions).
- A2: AIC's API and IIIF image server stay available and unchanged during development and grading.
- A3: A painting's aspect ratio can be read from the loaded image's pixel size (v1's queries don't request size fields). *(Verify in Spike 00.)*
- A6: The 2D timeline doesn't need to stay live; the v1 tag/release is sufficient evidence of the starting point.
- A4: Three.js loaded from a pinned CDN version is acceptable for a course project.
- A5: The grader evaluates on desktop.

## 5. Risk register

| ID | Risk | Likelihood | Impact | Mitigation |
|---|---|---|---|---|
| R1 | AIC images not served with CORS → textures fail | Low–Med | **Critical** | Spike 00 first. Fallback: render paintings via CSS3D/HTML `<img>` planes |
| R2 | Rate limit hit while testing | Med | Med | Lazy per-room fetch, in-memory + `sessionStorage` cache, mocked fetch in tests |
| R3 | Low frame rate with many textures | Med | Med | ≤ 12 paintings/room, 400 px textures, stats.js monitoring, dispose textures of far rooms |
| R4 | AI generates plausible but wrong Three.js API usage (version drift) | High | Med | Pin version; reviewer checks against docs; run in browser every iteration |
| R5 | Time runs out before docs are complete | Med | **High** | Docs written first and updated as we go, not at the end |
| R6 | Artwork has no `image_id` or broken image | High | Low | Filter out; placeholder frame on load error |
| R7 | Pointer lock blocked / confusing for users | Med | Low | Clear "click to enter, Esc to release" overlay |

## 6. Milestones (today)

| # | Milestone | Branch | Exit criteria |
|---|---|---|---|
| M0 | Planning docs + context files | `docs/planning` | This folder reviewed by GPT + approved by owner |
| M1 | CORS / texture spike | `spike/texture-cors` | One AIC painting renders on a Three.js plane, or fallback chosen |
| M2 | Data + logic modules with tests | `feature/gallery-core` | `node --test` green; API, layout, collision, movement covered |
| M3 | One walkable room | `feature/gallery-room` | Walk around, collide with walls, see 12 paintings |
| M4 | All 5 rooms + doorways + labels | `feature/gallery-rooms` | Walk Renaissance → Impressionism |
| M5 | Zoom + info panel | `feature/gallery-zoom` | Click → zoom → info → Esc back |
| M6 | Landing → gallery, remove timeline code, states | `feature/gallery-polish` | Hold-to-enter opens gallery; timeline code gone; loading/error/no-WebGL work |
| M7 | Test pass, README, screenshots, deploy | `docs/final` | Repo public, Pages live, README complete |

## 7. Team & roles

| Role | Who | Responsibility |
|---|---|---|
| Engineer / decision-maker | rassefa | Approves every plan, spec and merge; runs manual tests; final say |
| Planner & implementer | Claude Opus 5.5 | Drafts docs/specs, writes code per spec, runs the test loop |
| Independent reviewer | GPT Sol 6.2 (medium) | Reviews specs and PR diffs against the spec and `CLAUDE.md` |

Details of how they coordinate: `docs/ai-workflow.md`.
