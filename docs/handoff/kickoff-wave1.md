# Wave 1 kickoff: Claude Code (terminal)

Three lanes run in parallel: **A** (texture spike), **B** (core logic), **C** (landing extract). See `docs/orchestration.md` for ownership and merge order.

## 0. One-time setup

```bash
cd art-timeline                 # your main clone
git checkout main && git pull   # docs/planning, chore/setup and docs/orchestration merged
git fetch --tags                # lanes read v1 code from the v1.0-2d-timeline tag
npm test                        # should pass (1 test)

git worktree add ../reverie-spike   -b spike/texture-cors      main
git worktree add ../reverie-core    -b feature/gallery-core    main
git worktree add ../reverie-landing -b feature/landing-extract main
```

Open three terminal tabs, one per worktree. **Only one session uses Chrome at a time:** start Lane A with Chrome first; start Lane C with Chrome after Lane A has reported. Lane B never needs Chrome.

| Tab | Folder | Start command |
|---|---|---|
| A | `../reverie-spike` | `claude --chrome --model sonnet` |
| B | `../reverie-core` | `claude --model opus` |
| C | `../reverie-landing` | `claude --model sonnet` → when A is done, run `/chrome` inside the session to enable Chrome |

Screenshot each kickoff prompt and the agent's plan for `screenshots/04-implementation/`.

---

## Lane A prompt (Sonnet, Chrome)

```
You are the implementer for Lane A in this repo. Read CLAUDE.md first and follow its
working loop exactly. Then read docs/orchestration.md (Lane A row) and
docs/specs/00-spike-texture-cors.md.

Your task: SPEC-00, the texture/CORS spike. This spike answers one question: can an Art
Institute of Chicago IIIF image, requested exactly as v1 did, be used as a Three.js
0.187.0 texture when served from localhost?

Constraints:
- Branch: spike/texture-cors. Edit only spike/, docs/spikes/, and
  screenshots/04-implementation/00-*. Approval is not required for this spike, but still
  post your short plan before writing code.
- spike/spike.html must use its own import map with three@0.187.0 from jsDelivr, the same
  URLs as index.html.
- Take the Renaissance search URL verbatim from the v1 code in git:
  `git show v1.0-2d-timeline:scripts/artTimeline.js` (CENTURIES[0].url) and the IIIF URL
  pattern from the IIIF helper in the same file.
- Serve on port 5174. Use Chrome to: load the page, report console output verbatim, open
  the image request in the network log and record whether the response has an
  Access-Control-Allow-Origin header and its value, and save a screenshot to
  screenshots/04-implementation/00-spike-result.png.
- Write docs/spikes/00-findings.md with: date, Three.js version, exact URLs used, the
  response headers observed, whether the texture rendered, whether the aspect ratio from
  texture.image matched the painting, and a one-line decision: "Proceed with WebGL
  textures" or "Fall back to CSS3DRenderer" with the reason.
- Then commit, push, open a draft PR, and give the report in CLAUDE.md's format.
```

---

## Lane B prompt (Opus, no Chrome)

```
You are the implementer for Lane B in this repo. Read CLAUDE.md first and follow its
working loop exactly. Then read docs/orchestration.md (Lane B row),
docs/specs/01-gallery-core.md, docs/02-requirements.md and docs/architecture.md
(sections 2-4 and ADR-007).

Your task: SPEC-01, the pure core modules and their tests.

Constraints:
- Branch: feature/gallery-core. Edit only scripts/gallery/core/, tests/, and the
  "scripts" field of package.json if needed. No DOM, no window, no three imports in
  core (tests/purity.test.js must stay green).
- The spec requires approval: post your plan and wait for me to say "approved" before
  writing code. In the plan, list every exported function with its tests, and call out
  anything in the spec you think is ambiguous, wrong, or untestable.
- ERAS, the IIIF helper and the detail URL must reproduce v1 exactly. Get v1's code with
  `git show v1.0-2d-timeline:scripts/artTimeline.js`, copy the values, and write tests
  that compare your iiifUrl() and detailUrl() output against strings built the v1 way.
- Write tests first from the acceptance criteria (AC1-AC6) and show they fail before
  implementing.
- Geometry: be explicit about the coordinate system (meters, +Y up, rooms along -Z) in
  JSDoc. For collision, prove with tests that a 2 m step toward a wall can't tunnel
  through it and that sliding along a wall still works.
- No browser check for this lane. Then commit, push, open a draft PR, and give the
  report in CLAUDE.md's format.
```

---

## Lane C prompt (Sonnet, Chrome after Lane A)

```
You are the implementer for Lane C in this repo. Read CLAUDE.md first and follow its
working loop exactly. Then read docs/orchestration.md (Lane C row) and
docs/specs/04a-landing-extract.md.

Your task: SPEC-04a. Move the landing page code into scripts/landing.js, wire
hold-to-enter to a "landing:enter" event with a placeholder gallery, and remove all 2D
timeline code and styles, without changing how the landing page looks or behaves.

Constraints:
- Branch: feature/landing-extract. Edit only the files in the Lane C row.
- The spec requires approval: post your plan and wait for me to say "approved" before
  editing. In the plan, list exactly which functions and variables from artTimeline.js
  go to landing.js and which are deleted, and which CSS rule groups you'll delete vs
  keep. The spec's "Not landing code" list is the starting point. If you find anything
  it doesn't cover, ask.
- Copy landing code; don't rewrite or "improve" it.
- Before editing (spec behavior 1), take the three "before" screenshots in Chrome on port
  5175. If Chrome isn't enabled yet, ask me to run /chrome and wait. After editing, take
  the "after" screenshots and compare them yourself; describe any visual difference.
- Run the AC3 grep and include its output in your report.
- Then commit, push, open a draft PR, and give the report in CLAUDE.md's format.
```

---

## After each lane reports

1. Read the diff in VS Code (`git diff main...<branch>`, or the PR's Files tab).
2. Do the manual checks the report hands to you (👤).
3. Run the GPT review: reviewer brief Part 2B with the PR's diff.
4. Bring the report and GPT's findings to the coordinator chat for triage, then send accepted fixes back to the same lane as a numbered list:
   `Apply review fixes F1 and F3 below, then repeat steps 6-11 of the loop. Don't change anything else. [paste findings]`
5. Merge in the order **A → C → B**. After each merge, tell the other open lanes: `main changed. Rebase your branch on origin/main, run npm test, and report.`
