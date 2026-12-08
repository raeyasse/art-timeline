# AI Interaction Log

One entry per meaningful interaction. Screenshots live in `/screenshots/<phase>/` and are linked by filename.
**Decision** column: accepted · rejected (why) · modified (how).

## Screenshot naming
`screenshots/<NN-phase>/<NN>-<tool>-<short-topic>.png`
Phases: `00-v1-2d`, `01-planning`, `02-requirements`, `03-design`, `04-implementation`, `05-testing`, `06-docs`, `final-app`.

---

## Phase 00 — v1 (2D timeline, pre-project)
The 2D timeline existed before this project; it was built while learning REST APIs. Any surviving prompts are in `screenshots/00-v1-2d/`. Baseline is tagged `v1.0-2d-timeline`.

## Phase 01 — Planning (Claude Opus 5.5, 2026-12-08)

| # | Prompt (summary) | AI output | Decision / what I did | Screenshot |
|---|---|---|---|---|
| P1 | Attached assignment PDF; asked for a high-level breakdown and for Claude to collect context before building | Section-by-section breakdown; flagged deadline; 9 context questions | Accepted as roadmap | `01-planning/01-claude-assignment-breakdown.png` |
| P2 | Shared repo; asked for WebGL vs Three.js tradeoffs and candidate technologies | Claude cloned the repo, found vanilla JS / no build; compared raw WebGL, Three.js, Babylon, A-Frame, R3F; flagged CORS, rate limit, mobile risks | Accepted Three.js | `01-planning/02-claude-webgl-vs-threejs.png` |
| P3 | Asked to explain Playwright | Explained E2E testing, mocking, canvas limitation | **Rejected Playwright** — canvas is opaque to DOM testing; cost too high for scope (became ADR-004) | `01-planning/03-claude-playwright.png` |
| P4 | Chose Three.js + Vite + Vitest + stats.js; asked what's missing | Gap list incl. testable architecture; Claude found unescaped `artist.description` (XSS) in v1 code | Accepted core/shell split; XSS logged as BUG-01 | `01-planning/04-claude-gaps.png` |
| P5 | Asked how to keep 2D and add 3D using branches | Recommended tag + one app with short-lived feature branches over long-lived parallel branches | Accepted (ADR-002) | `01-planning/05-claude-branching.png` |
| P6 | Asked about "agent orchestration" and parallel branches | Clarified the rubric says *AI* orchestration; explained roles, file handoffs, git worktrees | Accepted role model | `01-planning/06-claude-orchestration.png` |
| P7 | Asked how to add a second AI | Role-first approach; builder/reviewer pattern; reviewer prompt template | Chose GPT Sol 6.2 (medium) as reviewer | `01-planning/07-claude-second-ai.png` |
| P8 | Asked what else is missing for the assignment | Checklist: open decisions, spec + loop engineering, SDLC artifacts, evidence | Accepted | `01-planning/08-claude-missing.png` |
| P9 | Gave decisions (desktop only, room per era, zoom, keep landing, Pages); asked whether Vite/Vitest are needed | Claude reversed its earlier Vite recommendation: no build + `node --test` is enough; drafted all planning docs | Accepted; **note:** earlier Claude had said Vite "makes testing much easier" — when challenged, it agreed a zero-install runner covers our needs. Example of questioning an AI recommendation (ADR-003) | `01-planning/09-claude-decisions-and-docs.png` |
| P10 | Asked how to preserve the 2D version | Claude repeated its plan: tag + keep 2D live in the app as the mobile fallback; asked whether to fix v1's era labels | Tag accepted; asked for release text | `01-planning/10-claude-preserve-2d.png` |
| P11 | Asked for release title + description | Release notes incl. known issues (XSS, label mismatch) | Accepted; published `v1.0-2d-timeline` release | `01-planning/11-claude-release-notes.png` |
| P12 | Owner decision: replace the timeline with the gallery, keep landing, reuse v1's API calls as-is | Claude updated plan, requirements, architecture (ADR-002 superseded → ADR-007), specs 00–04, test plan, CLAUDE.md, security.md | **Owner overrode Claude's recommendation** (keep 2D live as fallback). Reason: the tag/release already preserves v1, so live 2D = duplicate code to maintain. Trade-off accepted: phones get a notice instead of a working fallback | `01-planning/12-claude-replace-timeline.png` |

## Phase 02 — Setup (Claude Opus 5.5)

| # | Prompt (summary) | AI output | Decision / what I did | Screenshot |
|---|---|---|---|---|
| S1 | "Let's focus on setup" | `chore/setup` branch: folder structure, `package.json` (test/start scripts, no dependencies), `.gitignore`, `.editorconfig`, `.nojekyll`, Three.js 0.187.0 import map, first architecture test; verified CDN paths and ran tests, which caught X3 and X4 | | `02-setup/01-claude-setup.png` |

## Phase 03 — Orchestration setup (Claude Opus 5.5)

| # | Prompt (summary) | AI output | Decision / what I did | Screenshot |
|---|---|---|---|---|
| O1 | Asked about Claude.ai vs Claude Code, model choice, and how ChatGPT fits | Role split: claude.ai = coordinator, Claude Code = implementer (Opus for math lanes, Sonnet for routine), GPT = reviewer | Accepted | `03-orchestration/01-claude-tools-split.png` |
| O2 | Asked about the ChatGPT handoff, whether GPT Sol 6.2 medium is enough, giving GPT the repo link, Claude in Chrome, worktree orchestration, terminal vs VS Code | Proposed reviewer brief + calibration test, repo-link caveats, Chrome smoke checks, 6 lanes in 3 waves with file ownership | **Chose terminal over the VS Code extension** (I read diffs in VS Code myself). Asked Claude to make the Chrome checks do exactly what we want | `03-orchestration/02-claude-orchestration-plan.png` |
| O3 | "Provide the handoff" | `docs/orchestration.md`, 11-step loop in `CLAUDE.md` with Chrome check and git/PR rules, `docs/handoff/reviewer-brief.md`, calibration diff + separate answer key, Wave 1 kickoff prompts; split SPEC-04 into 04a/04b | Accepted; Claude caught its own error in SPEC-04a (X5) and a CSS class-name collision (old `.gallery-*`), now prevented by scoping under `#gallery-root` | `03-orchestration/03-claude-handoff.png` |

## Reviewer calibration (GPT Sol 6.2)

| Setting | High-severity caught (P1, P2) | Total caught (of 7) | Decoys flagged (of 5) | Invented issues | Conclusion |
|---|---|---|---|---|---|
| medium | | | | | |
| high | | | | | |

## Phase 01b — Review of planning docs (GPT Sol 6.2)

| # | Prompt | Findings | Decision per finding | Screenshot |
|---|---|---|---|---|
| R1 | Spec-review prompt (`ai-workflow.md` §5) on `02-requirements.md`, `architecture.md`, `specs/01` | | | |

## Phase 04 — Implementation
| # | Spec | Tool | Prompt | Loop result (tests, attempts) | Review findings | Decision | Screenshot |
|---|---|---|---|---|---|---|---|

## AI mistakes, failures & corrections (running list for README §4)
| # | Phase | What the AI did wrong / misleading | How it was caught | Outcome |
|---|---|---|---|---|
| X1 | Planning | Claude first recommended Vite + Vitest as making testing "much easier"; for this project's pure-logic tests, Node's built-in runner is enough and avoids setup | Owner asked whether they were really needed | Dropped (ADR-003) |
| X2 | Planning | Claude kept recommending the 2D timeline stay live as a fallback, adding code to maintain | Owner pointed out the release already preserves v1 | Overridden (ADR-007) |
| X3 | Setup | Claude pinned `stats.js@0.17.0/build/stats.module.js` in the import map — that file doesn't exist (the package only ships a non-module `stats.min.js`) | Claude listed the package's files before committing (`npm pack --dry-run`) | Switched to Three's own `three/addons/libs/stats.module.js`: one fewer dependency |
| X4 | Setup | Claude's planned test command `node --test tests/` fails on Node 22 (folder arguments no longer accepted) | The first `npm test` run failed | Changed to `node --test`, which auto-discovers `*.test.js` on Node 20 and 22 |
| X5 | Orchestration | Claude's first draft of SPEC-04a listed the blob SVG animation as landing code to keep; it's actually part of the 2D gallery overlay | Claude re-read `artTimeline.js` before finalizing the spec (`galleryOverlay.appendChild(blobSVG)`) | Spec corrected: blob, `hide`/`show` are removed with the timeline |

## Prompt iterations (v1 → v2) worth showing
| # | Goal | v1 prompt problem | v2 change | Result |
|---|---|---|---|---|

## Reflection notes (for README §5, write as you go)
- 
