# Round 7 kickoff: baked laylight (Claude Code, terminal)

The coordinator prepares branches in your folder; your Claude Code tab only pushes, opens PRs and merges when you say so.

## Setup (PowerShell)

```
cd $HOME\Documents\GitHub\art-timeline
git checkout main
git pull
git worktree add ../reverie-bake -b perf/baked-laylight main
cd ..\reverie-bake
claude --model opus
```

### Lane W: baked laylight (SPEC-14, Opus)

```
You are the implementer for Lane W. Read CLAUDE.md and follow its working loop exactly.
Then read docs/specs/14-baked-laylight.md, ADR-011, ADR-012 and ADR-015 in
docs/architecture.md, and the current lighting.js, rooms.js, shell/millwork.js,
furniture.js, frames.js, scene.js, core/picture-lights.js and core/perf-flags.js.

Task: SPEC-14. Replace the six live RectAreaLights with the laylight's light baked into the
static surfaces at load, without changing the look; ?debug&bake=0 keeps the old lights for
comparison.
Constraints:
- Branch perf/baked-laylight. Edit only Lane W files.
- Approval required: short plan (bake approach a or b and why, vertex density or lightmap
  size, how it combines with the contact shadows, furniture and frames, calibration to
  today's brightness, expected bake time), wait for "approved".
- Form-factor math is pure core with tests first.
- No Chrome (AIC blocks localhost); list the live-site checks (AC2–AC5) for me.
- npm test green. Commit, push, open the PR with gh, report. Don't merge.
```
