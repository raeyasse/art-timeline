# Round 2 kickoff: floor plan, eras, maps (Claude Code, terminal)

Lanes, ownership and merge order: `docs/orchestration.md` → "Round 2". Every lane follows `CLAUDE.md`.

## Setup (PowerShell, from `art-timeline`, one line at a time)

```powershell
git checkout main
git pull
git worktree add ../reverie-plan -b feature/floor-plan-core main
git worktree add ../reverie-eras -b feature/eras-loading main
```

Tab G: `cd ..\reverie-plan`, then `claude --model opus`
Tab H: `cd ..\reverie-eras`, then `claude --model sonnet`

---

## Lane G: floor plan core (SPEC-05a, Opus)

```
You are the implementer for Lane G. Read CLAUDE.md and follow its working loop exactly.
Then read docs/orchestration.md (Round 2, Lane G row), docs/specs/05a-floor-plan-core.md,
docs/architecture.md (ADR-009), and the current scripts/gallery/core/ modules and tests.

Task: SPEC-05a, the new six-room floor plan as pure, tested core logic.
Constraints:
- Branch feature/floor-plan-core. Edit only Lane G files. No shell, DOM or three.
- Approval required: post a short plan (exports, how you split walls at doorways and
  shared corners, test list) and wait for "approved". Flag anything ambiguous.
- The room and doorway tables in the spec are owner decisions; don't change them.
- Tests first. Keep resolveMovement unchanged; prove doorways pass and walls stop the
  visitor with radius 0.35 + COLLISION_PADDING.
- npm test green. Commit, push, report in CLAUDE.md's format. No Chrome in this lane.
```

## Lane H: eras and loading order (SPEC-05b, Sonnet)

```
You are the implementer for Lane H. Read CLAUDE.md and follow its working loop exactly.
Then read docs/orchestration.md (Round 2, Lane H row), docs/specs/05b-eras-and-loading.md,
and the current scripts/gallery/core/eras.js, aic-api.js and their tests.

Task: SPEC-05b, six continuous eras with descriptions, and the progressive load order.
Constraints:
- Branch feature/eras-loading. Edit only Lane H files. No shell, DOM or three.
- Approval required: short plan, wait for "approved".
- The era table and description text are owner decisions; copy them exactly.
- loadOrder takes neighbours as an injected function; don't import floor-plan.js
  (Lane G is building it in parallel).
- Tests first. npm test green. Commit, push, report. No Chrome in this lane.
```

---

## After G and H are merged: Lane I (SPEC-05c, Opus)

```powershell
git checkout main
git pull
git worktree add ../reverie-build -b feature/new-gallery main
cd ..\reverie-build
claude --model opus
```

```
You are the implementer for Lane I. Read CLAUDE.md and follow its working loop exactly.
Then read docs/orchestration.md (Round 2, Lane I row), docs/specs/05c-new-gallery-build.md,
ADR-009 and ADR-010 in docs/architecture.md, and the JSDoc of core/floor-plan.js,
core/eras.js and core/load-queue.js (their interfaces are fixed).

Task: SPEC-05c, rebuild the gallery shell on the new floor plan: thick walls, six rooms,
paintings off the wall, more paintings in bigger rooms, progressive loading.
Constraints:
- Branch feature/new-gallery. Edit only the shell files in the Lane I row. If you need a
  core change, stop and tell me.
- Approval required: short plan, wait for "approved".
- No Chrome: AIC blocks localhost, so list the checks I should do on the live site
  (walk the loop, no black bars or flicker, 6 search requests, fps).
- Zoom (SPEC-03) and Exit/Retry (SPEC-04b) must keep working.
- npm test green. Commit, push, report.
```

---

## After I is merged: Lanes J and K in parallel

```powershell
git checkout main
git pull
git worktree add ../reverie-minimap -b feature/corner-map main
git worktree add ../reverie-mapview -b feature/map-view main
```

Tab J: `cd ..\reverie-minimap`, then `claude --model sonnet`
Tab K: `cd ..\reverie-mapview`, then `claude --model opus`

### Lane J: corner map (SPEC-06, Sonnet)

```
You are the implementer for Lane J. Read CLAUDE.md and follow its working loop exactly.
Then read docs/orchestration.md (Round 2, Lane J row), docs/specs/06-corner-map.md and
the current shell (app.js, hud.js) and core/floor-plan.js JSDoc.

Task: SPEC-06, the top-left corner map with current room, position dot and facing arrow.
Constraints: branch feature/corner-map; edit only Lane J files; approval required (short
plan, wait for "approved"); projection math in core with tests first; update the map by
changing SVG attributes only (no per-frame DOM creation); move the ?debug stats panel to
the bottom-right. No Chrome; list the checks I should do on the live site.
npm test green. Commit, push, report.
```

### Lane K: map view and click-to-fly (SPEC-07, Opus)

```
You are the implementer for Lane K. Read CLAUDE.md and follow its working loop exactly.
Then read docs/orchestration.md (Round 2, Lane K row), docs/specs/07-map-view.md, and the
current shell (app.js, hud.js, rooms.js, zoom.js) and core JSDoc (floor-plan, eras,
zoom-math, load-queue).

Task: SPEC-07, M opens a bird's-eye view with era labels; clicking a room flies there.
Constraints: branch feature/map-view; edit only Lane K files; approval required (short
plan, wait for "approved"); camera math in core with tests first; reuse lerpPose.
Wiring rule: build everything in your own files first. Only after I tell you Lane J is
merged, rebase on origin/main and add the wiring in app.js, hud.js and rooms.js on top
of J's version. No Chrome; list the checks I should do on the live site.
npm test green. Commit, push, report.
```

After J merges, tell Lane K: `Lane J is merged. Rebase on origin/main, add the wiring, npm test, push, report.`
