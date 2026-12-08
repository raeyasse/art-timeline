# AI Workflow & Orchestration

## 1. Tools and responsibilities

| Tool / model | Role | Used for | Why this tool for this job |
|---|---|---|---|
| **Claude Opus 5.5** in claude.ai | Coordinator / planner | Assignment breakdown, plan, requirements, architecture/ADRs, specs, kickoff prompts, triaging review findings, status board | Strongest reasoning and long context; mistakes in planning cost the most |
| **Claude Code** (terminal) with **Opus 5.5** | Implementer, hard lanes | SPEC-01 core logic (collision, layout math), SPEC-03 zoom math | Geometry edge cases are where weaker models make subtle bugs |
| **Claude Code** (terminal) with **Sonnet 5.5** | Implementer, routine lanes | SPEC-00 spike, SPEC-04a landing extract, SPEC-02 wiring, SPEC-04b fallbacks | Faster and cheaper; the spec has already made the decisions |
| **Claude in Chrome** (via `claude --chrome`) | Browser checker | Console errors, network checks, screenshots after each change | Lets the implementer verify its own work in a real browser; one session at a time |
| **GPT Sol 6.2** (medium; high for spec/architecture and math-heavy PRs) | Independent reviewer | Spec reviews and PR diff reviews, using `docs/handoff/reviewer-brief.md` | A different model family has different blind spots than Claude (Opus and Sonnet are both Claude) |
| **Suno AI** | Asset generation (v1) | `audio/ambient.mp3` | Pre-existing asset from v1 |
| **Owner (human)** | Engineer / gatekeeper | Every decision, manual tests, merges | AI suggests; the owner decides |

Rules: the model that wrote something never approves it. AI never merges to `main`.

**Why the terminal, not the VS Code extension:** the owner reads diffs in VS Code independently of Claude, so the extension's inline diffs add little; the terminal makes several parallel sessions (one per worktree) light and easy to switch between.

## 2. Flow per spec

```
Coordinator (claude.ai) writes spec ──► GPT spec review ──► coordinator triages ──► owner approves
                                                                                     │
                     ┌───────────────────────────────────────────────────────────────┘
                     ▼
Claude Code lane (worktree): orient → plan → [owner approves plan] → tests → code → npm test (≤3 fixes)
                     → Chrome check → self-check → commit → push → draft PR → report
                     │
                     ▼
Owner: reads diff in VS Code + manual tests ──► GPT diff review ──► coordinator triages
                     │
        accepted fixes back to the same lane ◄──┘          owner merges ──► update status board
```

Parallel lanes, file ownership and merge order: `docs/orchestration.md`.

Every arrow between tools is a **file handoff**, not chat memory: the spec, `CLAUDE.md`, the reviewer brief, the diff. That keeps each AI's context small and deliberate (context engineering).

## 3. Spec engineering

Each feature gets a spec in `docs/specs/` written from `_template.md`. The spec *is* the prompt for the implementer: goal, requirement IDs, interfaces (function signatures), acceptance criteria, files touched, out of scope. Interfaces are fixed in the spec before code exists, so pieces built separately fit together.

## 4. Loop engineering

Defined in `CLAUDE.md` → "The working loop" (11 steps). Key properties:
- **Automated signal:** `node --test` decides pass/fail, not the AI's opinion.
- **Bounded:** max 3 fix attempts, then stop and report — prevents an agent from thrashing or "fixing" tests.
- **Structured exit:** fixed report format so the owner can review quickly.
- **Two kinds of evidence:** `npm test` for logic, Claude in Chrome for console/network/screenshots.
- **Human gate:** plan approval before code; manual tests + reviewer + owner decision before merge.

## 5. Review protocol (GPT Sol 6.2)

The full handoff (standing context, review checklists, output format, what not to flag) is `docs/handoff/reviewer-brief.md`. Before the first real review, the reviewer is **calibrated** on a diff with planted bugs (`docs/handoff/calibration.diff`) to decide whether medium reasoning is enough. Results go in `docs/ai-log.md`.

## 6. Recording decisions

Every review finding gets a decision in `docs/ai-log.md`: **accepted**, **rejected (reason)**, or **modified (how)**. Disagreements between Claude and GPT are resolved by the owner, with the reasoning written down.
