# Round 5 kickoff: wall labels and floors (Claude Code, terminal)

Lanes, ownership and order: `docs/orchestration.md` → "Round 5". Every lane follows `CLAUDE.md`. All three lanes start together. R and S share no files; T needs `app.js`, so it merges after R.

## Setup (PowerShell, from `art-timeline`)

```
cd $HOME\Documents\GitHub\art-timeline
git checkout main
git pull
git worktree add ../reverie-labels -b feature/wall-labels main
git worktree add ../reverie-floors -b feature/floors main
git worktree add ../reverie-entry -b feature/immersive-entry main
```

Tab R: `cd ..\reverie-labels`, then `claude --model opus`
Tab S: `cd ..\reverie-floors`, then `claude --model opus`
Tab T: `cd ..\reverie-entry`, then `claude --model sonnet`

### Lane R: wall labels and the lifting card (SPEC-10, Opus)

```
You are the implementer for Lane R. Read CLAUDE.md and follow its working loop exactly.
Then read docs/orchestration.md (Round 5, Lane R row), docs/specs/10-wall-labels.md,
ADR-013 in docs/architecture.md, and the current zoom.js, info-panel.js, info-panel.css,
paintings.js, frame-shadows.js, app.js, core/zoom-math.js and core/frame-profiles.js.

Task: SPEC-10. A small scribbled museum label beside every painting; on click it lifts
into an HTML reading card placed in free space beside a left-composed painting, replacing
the black info panel.
Constraints:
- Branch feature/wall-labels. Edit only Lane R files.
- Approval required: short plan (label rect math, scribble texture, composed framing rule
  and narrow-window fallback, lift animation, live label texture, accessibility, draw calls),
  wait for "approved".
- Label placement and framing are pure core with tests first.
- textContent only; keep role="dialog", Back, Esc and focus behaviour.
- No Chrome (AIC blocks localhost); list the live-site checks for me.
- npm test green. Commit, push, report.
```

### Lane S: floors and doorways (SPEC-11, Opus)

```
You are the implementer for Lane S. Read CLAUDE.md and follow its working loop exactly.
Then read docs/orchestration.md (Round 5, Lane S row), docs/specs/11-floors.md, and the
current textures.js, rooms.js, shell/millwork.js, core/millwork.js, core/floor-plan.js
and core/furniture.js.

Task: SPEC-11. Versailles panel parquet in rooms 1, 3, 5; staggered oak planks in rooms
0, 2, 4; less floor gloss; gilt frieze inscriptions replacing the black era plaques;
an overdoor cornice above every doorway.
Constraints:
- Branch feature/floors. Edit only Lane S files.
- Approval required: short plan (both patterns, texture sizes, how the floor is split per
  room, roughness, inscription texture and material, overdoor profile, what gets removed,
  draw calls), wait for "approved".
- Pattern layout, inscription rects and the overdoor profile are pure core with tests first. Procedural canvas only, ≤ 2 floor textures.
- No Chrome; list the live-site checks. npm test green. Commit, push, report.
```

### Lane T: immersive entry (SPEC-12, Sonnet)

```
You are the implementer for Lane T. Read CLAUDE.md and follow its working loop exactly.
Then read docs/orchestration.md (Round 5, Lane T row), docs/specs/12-immersive-entry.md,
and the current hud.js, gallery.css, app.js, controls.js and corner-map.js.

Task: SPEC-12. Remove the start card; a faint click-to-look hint; an icon controls strip
at top centre that tucks into a keyboard icon and never overlaps other HUD elements.
Constraints:
- Branch feature/immersive-entry. Edit only Lane T files.
- Do not change the spawn point or the starting view.
- Approval required: short plan (layout rule and breakpoints, keycap markup, collapse
  logic, click handling, accessibility), wait for "approved".
- The layout rule is pure core with tests first.
- app.js is Lane R's until it merges: build everything else first, then wait until I say
  Lane R is merged, rebase on origin/main and add the wiring.
- No Chrome; list the live-site checks. npm test green. Commit, push, report.
```

Merge order: R and S in either order, then T. After each merge, tell the open lanes: `Lane X is merged. Rebase on origin/main, npm test, push, report.`
