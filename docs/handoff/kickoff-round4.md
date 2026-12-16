# Round 4 kickoff: warmth, depth and furniture (Claude Code, terminal)

Lanes, ownership and order: `docs/orchestration.md` → "Round 4". Every lane follows `CLAUDE.md`. All three lanes start together; the only shared file is `app.js` (Lane O owns it).

## Setup (Command Prompt, from `art-timeline`)

```
git checkout main
git pull
git worktree add ../reverie-furniture -b feature/furniture main
git worktree add ../reverie-lightdepth -b feature/light-depth main
git worktree add ../reverie-hanging -b feature/hanging main
```

Tab O: `cd ..\reverie-furniture`, then `claude --model sonnet`
Tab P: `cd ..\reverie-lightdepth`, then `claude --model opus`
Tab Q: `cd ..\reverie-hanging`, then `claude --model sonnet`

### Lane O: bench and rug (SPEC-09a, Sonnet)

```
You are the implementer for Lane O. Read CLAUDE.md and follow its working loop exactly.
Then read docs/orchestration.md (Round 4, Lane O row), docs/specs/09a-furniture.md,
ADR-012 in docs/architecture.md, and the current shell (app.js, controls.js, rooms.js,
map-view.js) plus core/floor-plan.js, core/era-style.js and core/map-view-math.js.

Task: SPEC-09a, a tufted leather bench on a rug in the era's colours, in rooms 1, 3 and 5
only, with collision, fading out with the ceilings in map view.
Constraints:
- Branch feature/furniture. Edit only Lane O files.
- Approval required: short plan (sizes, orientation per room, tufting approach, rug
  texture, collision segments, fade wiring, expected draw calls), wait for "approved".
- Placement, collision segments and rug colours are pure core with tests first.
- No new dependencies; three/addons only. Procedural canvas textures only.
- No Chrome (AIC blocks localhost); list the live-site checks for me.
- npm test green. Commit, push, report.
```

### Lane P: light and depth (SPEC-09b, Opus)

```
You are the implementer for Lane P. Read CLAUDE.md and follow its working loop exactly.
Then read docs/orchestration.md (Round 4, Lane P row), docs/specs/09b-light-and-depth.md,
ADR-011 and ADR-012 in docs/architecture.md, and the current lighting.js, scene.js,
rooms.js, shell/millwork.js, core/millwork.js, core/era-style.js, core/picture-lights.js.

Task: SPEC-09b. Neutral, calmer room light; warm picture light that falls downward from
each fixture; wainscot definition; baked contact shadows; picture rail upgraded to an
architrave.
Constraints:
- Branch feature/light-depth. Edit only Lane P files.
- First commit removes ?lights=soft and its fallback path (owner chose the laylights).
- Approval required: short plan (fan and wash shapes and values, exposure and
  intensities, colours, how you bake the contact shadows, architrave profile, draw calls),
  wait for "approved".
- No post-processing and no shadow maps. Artworks stay toneMapped: false; the wash on
  the canvas stays at or under 10% and never catches raycasts.
- No Chrome; list the live-site checks, including fps and draw calls before and after.
- npm test green. Commit, push, report.
```

### Lane Q: hanging and real sizes (SPEC-09c, Sonnet)

```
You are the implementer for Lane Q. Read CLAUDE.md and follow its working loop exactly.
Then read docs/orchestration.md (Round 4, Lane Q row), docs/specs/09c-hanging-and-sizes.md,
ADR-012, and the current paintings.js, frames.js, core/frame-profiles.js, core/layout.js,
core/eras.js, core/aic-api.js and core/picture-lights.js.

Task: SPEC-09c. Hang frames clear of the wainscot, size paintings from the artworks' real
dimensions, stop stretching images (reviewer finding F7), and add a soft drop shadow
behind each frame.
Constraints:
- Branch feature/hanging. Edit only Lane Q files.
- Before planning, verify dimensions_detail with one curl to the AIC API and report what
  it holds and how often it's empty. Don't build on it unless confirmed.
- Approval required: short plan (data finding, size function and clamps, fallback,
  hanging band, shadow approach), wait for "approved".
- Tests first for all sizing math. Picking, hover, zoom, mats and picture lights keep working.
- If you need app.js, stop: wait until I say Lane O is merged, then rebase.
- No Chrome; list the live-site checks. npm test green. Commit, push, report.
```

Merge order: whichever is ready, but **O before Q** if Q needs `app.js`. After each merge, tell the other open lanes: `Lane X is merged. Rebase on origin/main, npm test, push, report.`
