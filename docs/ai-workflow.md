# AI Workflow & Orchestration

## 1. Tools and responsibilities

| Tool / model | Role | Used for | Why this tool for this job |
|---|---|---|---|
| **Claude Opus 5.5** (claude.ai, agent workspace) | Planner + implementer | Assignment breakdown, plan, requirements, architecture/ADRs, specs, code, running the test loop | Strong at long-context planning and multi-file code changes; can run `node --test` itself, so the loop in `CLAUDE.md` is actually executed, not simulated |
| **GPT Sol 6.2 (medium reasoning)** | Independent reviewer | Reviewing specs and code diffs against spec + `CLAUDE.md` + `security.md` | A *different* model family has different blind spots than the author. Medium reasoning is enough for checklist-driven review against provided context and is faster; escalate to high only for architecture review |
| **Suno AI** | Asset generation (v1) | `audio/ambient.mp3` | Pre-existing asset from v1 |
| **Owner (human)** | Engineer / gatekeeper | Every decision, manual tests, merges | AI suggests; the owner decides |

Rule: the model that wrote something never approves it.

## 2. Flow per feature

```
Owner ──(decides scope)──► Claude drafts spec ──► GPT reviews spec ──► Owner approves
   ▲                                                                       │
   │                                                                       ▼
   │                                 Claude implements via CLAUDE.md loop (test → fix ≤3 → report)
   │                                                                       │
   │                                                                       ▼
   └── Owner merges / sends back ◄── Owner runs manual tests ◄── GPT reviews diff
```

Every arrow that crosses between tools is a **file handoff**, not chat memory: the spec file, `CLAUDE.md`, the diff. That keeps each AI's context small and deliberate (context engineering).

## 3. Spec engineering

Each feature gets a spec in `docs/specs/` written from `_template.md`. The spec *is* the prompt for the implementer: goal, requirement IDs, interfaces (function signatures), acceptance criteria, files touched, out of scope. Interfaces are fixed in the spec before code exists, so pieces built separately fit together.

## 4. Loop engineering

Defined in `CLAUDE.md` → "The working loop". Key properties:
- **Automated signal:** `node --test` decides pass/fail, not the AI's opinion.
- **Bounded:** max 3 fix attempts, then stop and report — prevents an agent from thrashing or "fixing" tests.
- **Structured exit:** fixed report format so the owner can review quickly.
- **Human gate:** manual tests + reviewer + owner decision before merge.

## 5. Review protocol (GPT Sol 6.2)

Prompt template — paste the bracketed items:

```
You are a senior front-end engineer doing a code review.

PROJECT CONTEXT
[paste CLAUDE.md]
[paste the spec being implemented]
[paste docs/security.md §4 rules]

TASK
Review the diff below. Check, in this order:
1. Does it meet every acceptance criterion in the spec? List each AC as met / not met / unclear.
2. Correctness bugs (edge cases, off-by-one, async/race issues).
3. Three.js usage: APIs that don't exist in the pinned version, missing dispose(), per-frame allocations.
4. Security rule violations.
5. Violations of the architecture rules (pure core vs shell).

OUTPUT FORMAT
Numbered findings. Each: severity (high/med/low) · file:line · problem · suggested fix.
Then a one-line verdict: approve / approve with changes / request changes.
If you are unsure whether something is a problem, mark it "uncertain" — do not invent issues.
Do not rewrite whole files.

DIFF
[paste git diff]
```

For **spec reviews**, replace TASK with: "Find ambiguities, missing acceptance criteria, untestable criteria, and conflicts with the requirements or architecture."

## 6. Recording decisions

Every review finding gets a decision in `docs/ai-log.md`: **accepted**, **rejected (reason)**, or **modified (how)**. Disagreements between Claude and GPT are resolved by the owner, with the reasoning written down.
