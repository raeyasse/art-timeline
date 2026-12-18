# Orchestration — lanes, ownership, status

How several Claude Code sessions work in parallel without colliding. Each **lane** is one Claude Code session (terminal), in its own git worktree, on its own branch, implementing one spec.

## 1. Roles

| Who | Where | Does | Never does |
|---|---|---|---|
| **Owner** (rassefa) | VS Code (reading diffs), browser | Approves plans, runs manual tests, merges PRs, resolves conflicts between AIs | Lets an AI merge to `main` |
| **Coordinator** — Claude Opus 5.5 | claude.ai chat | Writes/updates specs, triages reviewer findings, keeps this board current, writes kickoff prompts | Edits the repo directly |
| **Implementers** — Claude Code (Opus / Sonnet) | Terminal, one per worktree | Implements exactly one spec per the loop in `CLAUDE.md`, pushes its branch, opens a draft PR | Touches files outside its lane, merges, edits `main` |
| **Browser checker** — Claude in Chrome | Via `claude --chrome` in one lane at a time | Console errors, network requests, screenshots | Judges "feel" or FPS (owner does) |
| **Reviewer** — GPT Sol 6.2 | ChatGPT | Reviews specs and PR diffs using `docs/handoff/reviewer-brief.md` | Writes code into the repo |

## 2. Lanes

| Lane | Spec | Branch | Worktree folder | Model | Port | Chrome? | Owns (may edit) |
|---|---|---|---|---|---|---|---|
| A | SPEC-00 spike | `spike/texture-cors` | `../reverie-spike` | Sonnet | 5174 | Yes | `spike/`, `docs/spikes/`, `screenshots/04-implementation/00-*` |
| B | SPEC-01 core | `feature/gallery-core` | `../reverie-core` | Opus | — | No | `scripts/gallery/core/`, `tests/`, `package.json` (scripts only) |
| C | SPEC-04a landing | `feature/landing-extract` | `../reverie-landing` | Sonnet | 5175 | Yes | `index.html`, `styles/default.css`, `scripts/landing.js`, `scripts/artTimeline.js` (delete), `scripts/gallery/main.js` (placeholder), `screenshots/04-implementation/04a-*` |
| D | SPEC-02 rooms | `feature/gallery-rooms` | `../reverie-rooms` | Opus → Sonnet | 5176 | Yes | `scripts/gallery/main.js`, `scripts/gallery/shell/`, `styles/gallery.css`, `index.html` (`#gallery-root` + css link only) |
| E | SPEC-03 zoom | `feature/gallery-zoom` | `../reverie-zoom` | Opus | 5177 | Yes | `core/zoom-math.js`, `tests/zoom-math.test.js`, `shell/zoom.js`, `shell/paintings.js` (texture swap only) |
| F | SPEC-04b fallbacks | `feature/gallery-polish` | `../reverie-polish` | Sonnet | 5178 | Yes | `main.js`, `shell/hud.js`, `shell/app.js`, `scripts/landing.js` (re-entry only), `index.html` (CSP only), `styles/gallery.css` |

**Shared files in Wave 3:** E needs HUD changes (info panel) and F owns `hud.js`. Rule: **F merges first**, then E rebases and adds the info panel to `hud.js`. If F is late, E may add the panel in a new file `shell/info-panel.js` instead of touching `hud.js`.

## 3. Waves and merge order

```
Wave 1 (parallel)   A spike ─┐
                    B core  ─┼─► merge order: A (findings only) → C → B
                    C landing┘
Wave 2              D rooms (starts after B and C are merged; uses A's decision)
Wave 3 (parallel)   F polish ─► merge first
                    E zoom   ─► rebase on main, then merge
Final               Owner: manual test pass on deployed Pages URL, README
```

## 4. Rules

1. **One spec per lane, one lane per worktree, one branch per lane.**
2. **Stay in your lane.** A lane edits only the files in its "Owns" column. Needing another file means: stop, report, and the coordinator updates the spec.
3. **Contracts first.** Interfaces in SPEC-01 are fixed. Lane D codes against them; changes go through a spec update.
4. **Max 3 active lanes.** The owner's review time is the bottleneck.
5. **One Chrome-enabled session at a time.** Several sessions driving the same browser interfere with each other (on Windows they can also collide on the connection itself). Other lanes run without `--chrome` or wait.
6. **Ports:** each lane serves on its own port (table above), so several worktrees can be checked at once.
7. **After any merge to `main`:** every open lane runs `git fetch origin && git rebase origin/main`, then `npm test`, before continuing.
8. **Fresh context per spec:** new Claude Code session (or `/clear`) per spec. Don't reuse a session across lanes.
9. **No merging by AI.** Claude Code pushes and opens a **draft** PR. Owner reviews, runs the reviewer, and merges.

## 5. Worktree commands

```bash
# from your main clone (art-timeline/), on an up-to-date main
git checkout main && git pull
git worktree add ../reverie-spike   -b spike/texture-cors      main
git worktree add ../reverie-core    -b feature/gallery-core    main
git worktree add ../reverie-landing -b feature/landing-extract main
git worktree list

# when a lane's PR is merged
git worktree remove ../reverie-core
git branch -d feature/gallery-core
```

No `npm install` is needed in any worktree (no dependencies).

## 6. Status board (final)

| Lane | Spec | Model | Status | PR | Tests | Chrome check | Notes |
|---|---|---|---|---|---|---|---|
| A | 00 | Sonnet | merged | #3 | 1/1 | inconclusive (AIC blocked in automated Chrome) | Owner decision: WebGL textures |
| C | 04a | Sonnet | merged | #5 | 1/1 | ✅ before/after screenshots | aria-label fix added |
| B | 01 | Opus | merged | #4 | 71/71 | — | |
| D | 02 | Sonnet (changed from Opus: math already in core) | merged | #6 | 83/83 | ✅ console/network; paintings 👤 on live site | Owns `core/rooms-state.js` too (X6) |
| F | 04b | Sonnet | merged | #7 | 83/83 | 👤 live site | CSP + font origins |
| E | 03 | Sonnet (changed from Opus to save session usage) | merged | #8, #9 | 94/94 | 👤 live site | Owner-feedback fixes in #9 |

**Ownership changes during the run (approved by the coordinator):** Lane D took `scripts/gallery/core/rooms-state.js` + its test and one rule in `styles/default.css`; Lane E added 7 wiring lines to `shell/app.js` after F merged, owned `shell/info-panel.js` + `styles/info-panel.css`, and after Wave 3 edited `hud.js`/`gallery.css` for owner feedback.


---

# Round 2 — floor plan, eras, maps (lanes G–K)

Same rules as round 1 (§4): one spec per lane, own worktree, own files, plan approval, owner merges.

| Lane | Spec | Branch | Worktree | Model | Port | Chrome? | Owns (may edit) |
|---|---|---|---|---|---|---|---|
| G | 05a floor plan core | `feature/floor-plan-core` | `../reverie-plan` | Opus | — | No | `core/floor-plan.js`, `core/layout.js`, `core/rooms-state.js`, `tests/{floor-plan,layout,rooms-state,collision}.test.js` |
| H | 05b eras + loading | `feature/eras-loading` | `../reverie-eras` | Sonnet | — | No | `core/eras.js`, `core/aic-api.js` (default max), `core/load-queue.js`, `tests/{eras,aic-api,load-queue}.test.js` |
| I | 05c new gallery build | `feature/new-gallery` | `../reverie-build` | Opus | 5176 | No (AIC blocks localhost; owner checks live) | `shell/{app,rooms,paintings,scene,controls}.js` |
| J | 06 corner map | `feature/corner-map` | `../reverie-minimap` | Sonnet | — | No | `core/map-projection.js`, `tests/map-projection.test.js`, `shell/corner-map.js`, `styles/gallery.css`, `shell/app.js` (wiring) |
| K | 07 map view | `feature/map-view` | `../reverie-mapview` | Opus | — | No | `core/map-view-math.js`, `tests/map-view-math.test.js`, `shell/map-view.js`, `styles/map-view.css`; after J merges: `shell/{app,hud,rooms}.js` wiring, one `<link>` in `index.html` |

```
Wave 1 (parallel)   G floor plan core ─┐
                    H eras + loading  ─┴─► merge G, then H
Wave 2              I new gallery build (needs G + H) ─► merge, owner tests live
Wave 3 (parallel)   J corner map ─► merge first
                    K map view   ─► rebase on main after J, wire, merge
```

### Status board (round 2, final)

| Lane | Spec | Model | Status | PR | Notes |
|---|---|---|---|---|---|
| G | 05a | Opus | merged | #15 | Flagged that merging alone breaks the live gallery; owner accepted the gap |
| H | 05b | Sonnet | merged | #16 | |
| I | 05c | Opus | merged | #17 | Found and fixed clicking paintings through walls |
| J | 06 | Sonnet | merged | #18 | Reads yaw from the quaternion (not `rotation.y`) |
| K | 07 | Opus | merged | #19, #20, #21 | Phase 1 merged before wiring (harmless); floor-inlay labels after owner feedback |
| — | owner fixes | Sonnet | merged | #22, #23 | Gold hover outline and view-cone icon; view cone stops at walls |

Tag: `v2.1-six-room-gallery`.

---

# Round 3 — elegant redesign (lanes L–N)

Same rules as before. Baseline: tag `v2.1-six-room-gallery`.

| Lane | Spec | Branch | Model | Owns (may edit) |
|---|---|---|---|---|
| L | 08a architecture + materials | `feature/architecture` | Opus | `core/{era-style,millwork}.js` + tests, `shell/{millwork,textures}.js`, `shell/rooms.js`, `shell/scene.js` (renderer, environment), `shell/paintings.js` (`toneMapped: false` only) |
| M | 08b lighting | `feature/lighting` | Opus | `shell/lighting.js`, optional `core/picture-lights.js` + test, `shell/scene.js` (lights), `shell/rooms.js` (laylight panels); after N merges: `shell/app.js` wiring |
| N | 08c frames | `feature/frames` | Sonnet | `core/frame-profiles.js` + test, `shell/frames.js`, `shell/paintings.js`, `shell/zoom.js` (outline size), `core/{eras,aic-api}.js` + tests (fields, artworkType) |

```
Wave 1   L architecture + materials ─► merge, owner checks live
Wave 2   N frames   ─► merge first (exposes final painting sizes)
         M lighting ─► rebase after N, wire picture lights to final sizes, merge
```

| Lane | Spec | Status | PR | Notes |
|---|---|---|---|---|
| L | 08a | merged | #25 | |
| N | 08c | merged | #26 | Retired the v1 byte-identical URL test (owner-approved) |
| M | 08b | merged | #27 | Owner kept the laylights; the `?lights=soft` clean-up moved to Lane P |

---

# Round 4 — warmth, depth and furniture (lanes O–Q)

Same rules as before. Owner feedback after round 3: harsh, cold light spots above the paintings; flat white wainscot and frieze. Decisions in ADR-012.

| Lane | Spec | Branch | Model | Owns (may edit) |
|---|---|---|---|---|
| O | 09a bench + rug | `feature/furniture` | Sonnet | `core/furniture.js` + test, `shell/furniture.js`, `shell/app.js` (wiring) |
| P | 09b light + depth | `feature/light-depth` | Opus | `shell/lighting.js`, `core/picture-lights.js` + test, `shell/scene.js` (exposure), `core/era-style.js` + test (trim/panel/frieze colours), `core/millwork.js` + test, `shell/millwork.js`, `shell/rooms.js` (materials) |
| Q | 09c hanging + sizes | `feature/hanging` | Sonnet | `core/{frame-profiles,layout}.js` + tests, `core/{eras,aic-api}.js` + tests (new field only), `shell/paintings.js`, `shell/frames.js` or new `shell/frame-shadows.js` |

```
Wave 1 (parallel)   O furniture     ─► merge first if Q needs app.js
                    P light + depth ─► merge when ready, others rebase
                    Q hanging       ─► merge when ready, others rebase
```

| Lane | Spec | Status | PR | Notes |
|---|---|---|---|---|
| O | 09a | merged | #30 | Room-1 sidestep at the bench accepted |
| P | 09b | merged | #31 | Fill 0.7 and deeper amber (owner changes at plan stage) |
| Q | 09c | merged | #29, #32, #33 | Real sizes tried (1:1, then ×1.6) and reverted by the owner; kept no-stretch (F7), hanging band, frame shadows, zoom step-back |

---

# Round 5 — wall labels and floors (lanes R–S)

Same rules as before. Decisions in ADR-013.

| Lane | Spec | Branch | Model | Owns (may edit) |
|---|---|---|---|---|
| R | 10 wall labels + lifting card | `feature/wall-labels` | Opus | `core/wall-labels.js` + test, `shell/wall-labels.js`, `core/zoom-math.js` + test, `shell/zoom.js`, `shell/info-panel.js`, `styles/info-panel.css`, `shell/app.js` (wiring) |
| T | 12 immersive entry | `feature/immersive-entry` | Sonnet | `core/hud-layout.js` + test, `shell/hud.js`, `styles/gallery.css`; after R merges: `shell/app.js` wiring |
| S | 11 floors + doorways | `feature/floors` | Opus | `core/floors.js` + test, `shell/textures.js`, `shell/rooms.js` (floors, era labels), `shell/millwork.js` (floor geometry, overdoor), `core/millwork.js` + test (overdoor profile, remove `parquetPlanks`) |

```
Wave 1 (parallel)   R wall labels ─┐
                    S floors      ─┴─► merge in either order, the other rebases
                    T entry       ───► built in parallel; rebases after R, adds app.js wiring, merges last
```

| Lane | Spec | Status | PR | Notes |
|---|---|---|---|---|
| R | 10 | merged | + #40 | Follow-up: real text comes into focus during the lift |
| S | 11 | merged | + #38, #39 | Follow-ups: Versailles in all rooms; picture lights read as on |
| T | 12 | merged | + #41, #42 | Follow-ups: walk without a click, no keyboard icon, glass controls bar |

---

# Round 6 — artwork selection (lane U)

Decisions in ADR-014.

| Lane | Spec | Branch | Model | Owns (may edit) |
|---|---|---|---|---|
| U | 13 artwork selection | `feature/artwork-selection` | Sonnet | `core/artwork-selection.js` + test, `core/{eras,aic-api}.js` + tests, `shell/info-panel.js`, `styles/info-panel.css`, `styles/map-view.css` (clean-up only) |

| Lane | Spec | Status | PR | Notes |
|---|---|---|---|---|
| U | 13 | merged | #44 | Highlights sorted in the query (coordinator addition at plan stage) |

---

# Round 7 — performance (Gemini audit, lane W)

Decisions in ADR-015. Merged outside lanes: #45 media (coordinator), #46 Gemini phase 1, #47 shadow fix (coordinator), #48 debug switches (coordinator).

| Lane | Spec | Branch | Model | Owns (may edit) |
|---|---|---|---|---|
| W | 14 baked laylight | `perf/baked-laylight` | Opus | `core/laylight-bake.js` + test, `core/perf-flags.js` + test, `shell/{lighting,rooms,millwork,furniture,scene}.js`, `shell/frames.js` (gilt env only), `core/millwork.js` + test (vertex density only) |

| Lane | Spec | Status | PR | Notes |
|---|---|---|---|---|
| W | 14 | merged | #50 | 60 fps on the owner's M1 |

---

# Round 8 — a livelier gallery (lanes X, Y, Z, O)

Decisions in ADR-016. Since round 7, merged outside lanes (coordinator in the owner's folder): hint text, centred controls then contextual hints, sound button and N, Esc on Exit, bench seating, referrer fix (#51–#58). Tag: `v2.2-classic-gallery`.

| Lane | Spec | Branch | Model | Wave | Owns (may edit) |
|---|---|---|---|---|---|
| X | 15 card + rehang | `feature/card-and-rehang` | Sonnet | 1 | `shell/info-panel.js`, `styles/info-panel.css`, `core/{eras,aic-api,artwork-selection,rehang}.js` + tests, `shell/paintings.js`, `shell/hud.js` (R), `shell/app.js` (wiring) |
| Y | 16 visitors | `feature/visitors` | Opus | 1 | `core/visitors.js` + test, `shell/visitors.js`, `shell/controls.js` and `core/collision.js` (circles only), `shell/app.js` (wiring) |
| Z | 17 camera | `feature/camera` | Opus | 2 | `core/{camera-roll,viewfinder}.js` + tests, `shell/camera.js`, `styles/camera.css`, `shell/hud.js` (C), `shell/scene.js` (FOV, capture), `shell/app.js`, `index.html` (link) |
| O | 18 orb | `feature/orb` | Sonnet | 2 (after Z) | `core/orb.js` + test, `shell/orb.js`, `styles/orb.css`, `shell/info-panel.js` (footer button), `shell/hud.js` (O), `shell/zoom.js` (`openOn`), `shell/app.js`, `index.html` (link) |

Merge order: X, then Y (rebase), then Z, then O (rebase).

| Lane | Spec | Status | PR | Notes |
|---|---|---|---|---|
| X | 15 | not started | | |
| Y | 16 | not started | | |
| Z | 17 | not started | | |
| O | 18 | not started | | |
