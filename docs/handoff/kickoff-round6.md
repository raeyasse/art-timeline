# Round 6 kickoff: artwork selection (Claude Code, terminal)

One lane. Every lane follows `CLAUDE.md`. If `gh` is installed and signed in, the lane opens its own PR (step 10).

## Setup (PowerShell)

```
cd $HOME\Documents\GitHub\art-timeline
git checkout main
git pull
git worktree add ../reverie-selection -b feature/artwork-selection main
cd ..\reverie-selection
claude --model sonnet
```

### Lane U: artwork selection (SPEC-13, Sonnet)

```
You are the implementer for Lane U. Read CLAUDE.md and follow its working loop exactly.
Then read docs/orchestration.md (Round 6, Lane U row), docs/specs/13-artwork-selection.md,
ADR-014 in docs/architecture.md, and the current core/eras.js, core/aic-api.js,
core/frame-profiles.js (needsMat), shell/paintings.js, shell/info-panel.js and
styles/info-panel.css.

Task: SPEC-13. Flat works only (paintings first, then drawings and watercolours), public
domain, AIC highlights first, and the short description on the reading card.
Constraints:
- Branch feature/artwork-selection. Edit only Lane U files.
- First run the curl checks in Behavior 1 and put the results in your plan (type names/ids,
  per-era counts, short_description format). Stop if any era is short.
- Approval required: short plan, wait for "approved".
- Query building and selection are pure core with tests first. textContent only.
- No Chrome (AIC blocks localhost); list the live-site checks.
- npm test green. Commit, push, open the PR with gh (or give me the link), report.
```
