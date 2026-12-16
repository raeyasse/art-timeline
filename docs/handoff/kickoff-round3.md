# Round 3 kickoff: elegant redesign (Claude Code, terminal)

Lanes, ownership and order: `docs/orchestration.md` → "Round 3". Every lane follows `CLAUDE.md`. Baseline tag: `v2.1-six-room-gallery`.

## Wave 1: Lane L (Command Prompt, from `art-timeline`)

```
git checkout main
git pull
git worktree add ../reverie-arch -b feature/architecture main
cd ..\reverie-arch
claude --model opus
```

```
You are the implementer for Lane L. Read CLAUDE.md and follow its working loop exactly.
Then read docs/orchestration.md (Round 3, Lane L row), docs/specs/08a-architecture-materials.md,
ADR-011 in docs/architecture.md, and the current shell (rooms.js, scene.js, paintings.js)
plus core/floor-plan.js JSDoc.

Task: SPEC-08a, classic gallery architecture and materials: era wall colours, ivory millwork
(baseboard, wainscot panels, chair rail, picture rail, crown), door casings, stone thresholds,
herringbone parquet, standard materials, tone mapping and environment reflections.
Constraints:
- Branch feature/architecture. Edit only Lane L files.
- Approval required: short plan (profiles, how you extrude and merge per room, materials,
  renderer settings, expected draw calls), wait for "approved".
- Profiles and era styles are pure data in core with tests first.
- Artworks must keep their true colours (toneMapped: false on picture planes).
- No new dependencies; three/addons only. No downloaded textures (procedural canvas only).
- No Chrome (AIC blocks localhost); list the live-site checks for me, including fps and
  draw calls with ?debug.
- npm test green. Commit, push, report.
```

---

## Wave 2: Lanes N and M (after L is merged)

```
git checkout main
git pull
git worktree add ../reverie-frames -b feature/frames main
git worktree add ../reverie-lights -b feature/lighting main
```

Tab N: `cd ..\reverie-frames`, then `claude --model sonnet`
Tab M: `cd ..\reverie-lights`, then `claude --model opus`

### Lane N: frames (SPEC-08c, Sonnet)

```
You are the implementer for Lane N. Read CLAUDE.md and follow its working loop exactly.
Then read docs/orchestration.md (Round 3, Lane N row), docs/specs/08c-frames.md, and the
current shell (paintings.js, zoom.js), core/era-style.js, core/eras.js and core/aic-api.js.

Task: SPEC-08c, molded gilt frames styled per era, cream mats for works on paper, and
exposing each painting's final outer size for the picture lights.
Constraints:
- Branch feature/frames. Edit only Lane N files.
- Approval required: short plan (profile shapes, how you sweep and miter, material,
  how final size is exposed), wait for "approved".
- Profiles and needsMat in core with tests first. The eras.js field change is owner-approved:
  retire the v1 byte-identical URL test, keep the range and field-list tests.
- Hover outline, zoom swap, picking and wall clearance must keep working.
- No Chrome; list the live-site checks. npm test green. Commit, push, report.
```

### Lane M: lighting (SPEC-08b, Opus)

```
You are the implementer for Lane M. Read CLAUDE.md and follow its working loop exactly.
Then read docs/orchestration.md (Round 3, Lane M row), docs/specs/08b-lighting.md,
ADR-011, and the current shell (scene.js, rooms.js, paintings.js, app.js, map-view.js).

Task: SPEC-08b, replace the harsh room lights with laylights, soft fill, brass picture
lights and soft light pools above each painting.
Constraints:
- Branch feature/lighting. Edit only Lane M files.
- Approval required: short plan (RectAreaLight vs fallback, fixture/pool instancing,
  exposure), wait for "approved".
- Wiring rule: build with each slot's max size first. Only after I tell you Lane N is merged,
  rebase on origin/main and hook picture lights to the paintings' final sizes.
- Laylights must fade with the ceilings in map view. Artworks stay toneMapped: false.
- No Chrome; list the live-site checks, including fps for both lighting options.
- npm test green. Commit, push, report.
```

After N merges, tell Lane M: `Lane N is merged. Rebase on origin/main, hook the picture lights to the final painting sizes, npm test, push, report.`
