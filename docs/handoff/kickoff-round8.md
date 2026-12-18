# Round 8 kickoff: card and rehang, visitors, camera, orb (Claude Code, terminal)

Every lane follows `CLAUDE.md`, sends a plan and waits for "approved", then opens its own PR with `gh` (the owner merges, or says "merge it"). Lanes, files and order: `docs/orchestration.md` → "Round 8". Decisions: ADR-016.

**Wave 1 (parallel):** X card + rehang (Sonnet), Y visitors (Opus). Merge X first; Y rebases (both touch `app.js` wiring).
**Wave 2:** Z camera (Opus), then O orb (Sonnet) after Z merges (both touch `hud.js` and `app.js`; O also touches the card X changed).

## Setup (PowerShell)

```
cd $HOME\Documents\GitHub\art-timeline
git checkout main
git pull
git worktree add ../reverie-x -b feature/card-and-rehang main
git worktree add ../reverie-y -b feature/visitors main
```
Wave 2 later: `git worktree add ../reverie-z -b feature/camera main`, then `../reverie-o -b feature/orb main`.

## Kickoff prompt (same for every lane; change the letter and spec)

```
You are the implementer for Lane <X|Y|Z|O>. Read CLAUDE.md and follow its working loop exactly.
Then read docs/orchestration.md (Round 8, your row), docs/specs/<15|16|17|18>-*.md, ADR-016 in
docs/architecture.md, and the current code the spec names.
Constraints:
- Edit only your lane's files; stop and ask for anything else.
- Pure logic in core/ with tests first; textContent only; no new dependencies.
- Approval required: send a short plan and wait for "approved".
- No Chrome (AIC blocks localhost less now, but the owner checks the live site); list the live checks.
- npm test green. Commit, push, open the PR with gh, report. Don't merge unless told.
```
