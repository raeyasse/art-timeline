# CLAUDE.md — Instructions for AI coding agents

Read this file fully before any change. It applies to every Claude Code session in this repo.

## Project in one paragraph
Static single-page website showing Art Institute of Chicago (AIC) artworks. `index.html` opens on the v1 landing page (keep its design and behavior). Completing hold-to-enter starts the walkable 3D gallery in `scripts/gallery/`: five rooms, one per era, built with Three.js. The old 2D timeline was removed; it is preserved in the `v1.0-2d-timeline` tag/release. No build step, no backend, hosted on GitHub Pages.

## Source of truth
- **What to build:** the one spec you were assigned in `docs/specs/`. If the spec, this file, or the code disagree, **stop and ask**. Don't pick one silently.
- **Why:** `docs/02-requirements.md` (FR/NFR IDs) and `docs/architecture.md` (ADRs).
- **Your lane:** `docs/orchestration.md` — which files you may edit, your branch, port and model.
- **Security rules:** `docs/security.md`.

## Stack & constraints
- Plain ES modules (ES2022). No bundler, no TypeScript, no npm runtime dependencies. Don't run `npm install`.
- Three.js **0.187.0** (and its bundled `three/addons/…`, including `three/addons/libs/stats.module.js`) comes **only** from the import map in `index.html`. Use APIs from that exact version. If you're not sure an API exists in 0.187.0, say so. Don't guess.
- Three.js is dynamically imported after the visitor enters the gallery — never on the landing page.
- `scripts/landing.js` is a classic script (not a module).
- Tests: `npm test` (runs `node --test`, auto-discovers `tests/*.test.js`). Use `node:test` and `node:assert/strict`. Mock `fetch`; tests never call the real API.
- Local server: `npx --yes serve@14 -l <your lane's port> .` (ES modules don't load from `file://`).

## Architecture rules
1. `scripts/gallery/core/*` is **pure**: no `document`, no `window`, no `three` imports. Numbers/objects in, numbers/objects out. Every exported function has tests. (`tests/purity.test.js` enforces this.)
2. `scripts/gallery/shell/*` creates Three.js objects and DOM. Keep logic out of it; call core functions.
3. All network access goes through `core/aic-api.js`. Its URLs and fields are v1's, unchanged — don't alter queries unless a spec says so.
4. Units are meters. +Y is up. Rooms run along −Z.
5. Dispose geometries, materials and textures you remove. Don't allocate new objects (e.g. `new Vector3()`) inside the render loop.
6. Gallery CSS lives in `styles/gallery.css`, every selector scoped under `#gallery-root`.

## Code style
- Small named functions, JSDoc on every exported function (params, return).
- `const` by default; no globals except the bootstrap in `scripts/gallery/main.js`.
- Constants (sizes, speeds, limits) at the top of each module, UPPER_SNAKE_CASE.
- No commented-out code; no `console.log` left in (`console.warn` for real warnings is fine).

## Security rules (non-negotiable)
- Never put API data in `innerHTML`. Use `textContent` or `escapeHTML`.
- No `eval`, `new Function`, string timers.
- No new dependencies or CDN URLs without an ADR approved by the owner.

## The working loop (loop engineering)
Follow these steps in order for your assigned spec.

1. **Orient.** Confirm `git branch --show-current` matches your lane's branch in `docs/orchestration.md`. Run `npm test` to confirm a green baseline. If either is wrong, stop and report.
2. **Read** the spec, the FR/NFR IDs it references, and every file in its "Files touched".
3. **Plan.** Reply with a short plan: files you'll change, functions/tests you'll write, anything in the spec you find unclear or wrong, and which acceptance criteria are automated vs manual. If the spec says `Approval: required`, **wait for the owner's "approved"** before writing code.
4. **Test first (core code).** Write or extend tests in `tests/` from the acceptance criteria. Run them and confirm the new ones fail for the right reason.
5. **Implement** the smallest change that satisfies the spec, only in files your lane owns.
6. **Verify — automated.** Run `npm test`.
   - Green → step 7.
   - Red → read the failure, fix, re-run. **Max 3 fix attempts per failure.** On the 4th failure stop and report what failed, what you tried, and your best hypothesis.
   - Never delete, skip or weaken a test to make it pass. If you believe a test is wrong, stop and say why.
7. **Verify — browser** (lanes with Chrome only, if your session was started with `--chrome`). Serve on your lane's port, then in a **new tab**:
   1. Open the page (`http://localhost:<port>/`, add `?enter` or `?debug` when the spec says so).
   2. Read the console: report every error and warning verbatim.
   3. Check the network requests the spec cares about (e.g. no `three` before entering; one API request per room).
   4. Take the screenshots the spec asks for, saved to the path it names.
   5. Don't sign in to anything, don't submit forms, don't visit other sites, and close the tab when done.
   If Chrome isn't connected, skip this step and list the checks for the owner to do manually.
8. **Self-check.** Go through every acceptance criterion and every security rule; mark each ✅ / ❌ / 👤 (needs the owner's manual check).
9. **Commit** in small, meaningful commits on your branch (`feat:`, `fix:`, `test:`, `refactor:`, `docs:`, `chore:` prefixes). Never commit to `main`.
10. **Push and open a draft PR**: `git push -u origin <branch>`, then `gh pr create --draft --base main --title "<SPEC-id>: <name>" --body "<report from step 11>"`. If `gh` isn't installed or authenticated, push only and say so.
11. **Report** in exactly this format, then stop:
    ```
    Spec: <id>   Lane: <letter>   Branch: <branch>   Status: done | blocked
    Changed files: ...
    Tests: <n> passed / <n> failed   (fix attempts used: <n>)
    Browser check: console errors: ... | network: ... | screenshots: ...
    AC check: AC1 ✅ … AC2 👤 …
    Security rules: ✅ / issues: ...
    Manual checks for the owner: MT-xx ...
    Unsure about / assumptions made: ...
    PR: <url or "pushed, no PR">
    ```

After you stop: the owner runs manual tests, sends the diff to the reviewer, and decides. Review fixes come back to you as a numbered list; apply only those, re-run steps 6–11.

## Definition of done
All spec ACs ✅ or explicitly handed to the owner (👤), `npm test` green, no console errors, security rules respected, only lane-owned files changed, draft PR open.

## Don'ts
- Don't change scope. If something in the spec seems wrong, say so instead of "fixing" it silently.
- Don't edit files outside your lane (see `docs/orchestration.md`), and don't edit `docs/` unless your spec lists the file.
- Don't change the landing page's look or behavior except where a spec says so.
- Don't invent AIC API fields; the fields in use are listed in `docs/architecture.md` §4.
- Don't merge, push to `main`, or delete branches. Rebase your branch on `origin/main` only when the owner asks; then push with `git push --force-with-lease` (never plain `--force`).
