# CLAUDE.md — Instructions for AI coding agents

Read this file fully before any change. It applies to Claude and to any other agent working in this repo.

## Project in one paragraph
Static single-page website showing Art Institute of Chicago (AIC) artworks. `index.html` opens on the v1 landing page (keep its design and behavior). Completing hold-to-enter starts the walkable 3D gallery in `scripts/gallery/`: five rooms, one per era, built with Three.js. The old 2D timeline was removed; it is preserved in the `v1.0-2d-timeline` tag/release. No build step, no backend, hosted on GitHub Pages.

## Source of truth
- What to build: the spec you were given in `docs/specs/`. If a spec and this file disagree, stop and ask.
- Why: `docs/02-requirements.md` (FR/NFR IDs) and `docs/architecture.md` (ADRs).
- Security rules: `docs/security.md`.

## Stack & constraints
- Plain ES modules (ES2022). No bundler, no TypeScript, no npm runtime dependencies.
- Three.js (and its bundled `three/addons/libs/stats.module.js`) come **only** from the import map in `index.html` (pinned version). Three.js is dynamically imported after the visitor enters — never on landing. Use APIs from that exact version. If unsure an API exists in that version, say so — do not guess.
- Addons import path: `three/addons/...`.
- Tests: Node built-in runner. `npm test` (runs `node --test`) must pass. Use `node:test` and `node:assert/strict`. Mock `fetch` — tests never call the real API.

## Architecture rules
1. `scripts/gallery/core/*` is **pure**: no `document`, no `window`, no `three` imports. Numbers/objects in, numbers/objects out. Every exported function has tests.
2. `scripts/gallery/shell/*` creates Three.js objects and DOM. Keep logic out of it; call core functions.
3. All network access goes through `core/aic-api.js`. Its URLs and fields are v1's, unchanged — don't alter queries unless a spec says so.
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
5. **Verify**: run `npm test`.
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
- Don't change the landing page's look or behavior (`scripts/landing.js`, landing CSS) except where a spec says so.
- Don't invent AIC API fields; the fields in use are listed in `docs/architecture.md` §4.
