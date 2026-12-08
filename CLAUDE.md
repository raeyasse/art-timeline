# CLAUDE.md — Instructions for AI coding agents

Read this file fully before any change. It applies to Claude and to any other agent working in this repo.

## Project in one paragraph
Static website showing Art Institute of Chicago (AIC) artworks. `index.html` + `scripts/artTimeline.js` is the original 2D timeline (do not refactor it). `gallery.html` + `scripts/gallery/` is the new walkable 3D gallery: five rooms, one per era, built with Three.js. No build step, no backend, hosted on GitHub Pages.

## Source of truth
- What to build: the spec you were given in `docs/specs/`. If a spec and this file disagree, stop and ask.
- Why: `docs/02-requirements.md` (FR/NFR IDs) and `docs/architecture.md` (ADRs).
- Security rules: `docs/security.md`.

## Stack & constraints
- Plain ES modules (ES2022). No bundler, no TypeScript, no npm runtime dependencies.
- Three.js and stats.js come **only** from the import map in `gallery.html` (pinned version). Use APIs from that exact version. If unsure an API exists in that version, say so — do not guess.
- Addons import path: `three/addons/...`.
- Tests: Node built-in runner. `node --test tests/` must pass. Use `node:test` and `node:assert/strict`. Mock `fetch` — tests never call the real API.

## Architecture rules
1. `scripts/gallery/core/*` is **pure**: no `document`, no `window`, no `three` imports. Numbers/objects in, numbers/objects out. Every exported function has tests.
2. `scripts/gallery/shell/*` creates Three.js objects and DOM. Keep logic out of it; call core functions.
3. All network access goes through `core/aic-api.js`.
4. Units are meters. +Y is up. Rooms run along −Z.
5. Dispose geometries, materials and textures you remove.

## Code style
- Small named functions, JSDoc on every exported function (params, return).
- `const` by default; no globals except the bootstrap in `main.js`.
- Constants (sizes, speeds, limits) in one place per module, UPPER_SNAKE_CASE.
- No commented-out code; no `console.log` left in (use `console.warn` for real warnings).

## Security rules (non-negotiable)
- Never put API data in `innerHTML`. Use `textContent` or `escapeHTML`.
- No `eval`, `new Function`, string timers.
- No new dependencies without an ADR approved by the owner.

## The working loop (loop engineering)
For each spec, follow this loop exactly:

1. **Read** the spec, the referenced FR/NFR IDs, and the files listed in "Files touched".
2. **Plan**: reply with a short plan (files, functions, tests) *before* writing code. Wait for owner approval when the spec says `approval: required`.
3. **Test first for core code**: write/extend tests in `tests/` from the spec's acceptance criteria.
4. **Implement** the smallest change that satisfies the spec.
5. **Verify**: run `node --test tests/`.
   - Green → continue to step 6.
   - Red → read the failure, fix, re-run. **Max 3 fix attempts.** On the 4th failure stop and report: what failed, what you tried, your best hypothesis. Do not weaken or delete a test to make it pass.
6. **Self-check** against the spec's acceptance criteria and the security rules; list each AC as ✅/❌.
7. **Report** in this format, then stop:
   ```
   Spec: <id>    Status: done | blocked
   Changed files: ...
   Tests: <n> passed / <n> failed
   AC check: AC1 ✅ ... 
   Manual checks needed (owner): MT-xx ...
   Risks / assumptions / things I'm unsure of: ...
   ```
8. Owner runs the manual tests, sends the diff to the reviewer (GPT Sol 6.2), and decides: merge, revise, or reject.

## Definition of done
- All spec ACs met, `node --test` green, no console errors in the browser, security rules respected, docs updated if behavior or architecture changed, entry added to `docs/ai-log.md`.

## Don'ts
- Don't change scope. If something in the spec seems wrong, say so instead of "fixing" it silently.
- Don't touch `scripts/artTimeline.js` except where a spec says so.
- Don't invent AIC API fields; the allowed fields are listed in `docs/architecture.md` §4.
