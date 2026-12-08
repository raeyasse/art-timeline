# Waves 2–3 and follow-up prompts: Claude Code and GPT

Prompts sent after Wave 1 (see `kickoff-wave1.md` for Lanes A, B and C). Every Claude Code session also followed `CLAUDE.md`. All lanes ran in the terminal, one git worktree per lane.

---

## Lane B: plan approval (Opus)

```
approved. Answers:
1. Follow the spec's signatures. The coordinator will update architecture.md; don't edit docs.
2. Yes: shared walls appear once per room with opposite normals.
3. Doorway d = 0 is fine.
4. Yes: cache the in-flight promise and delete it on failure. Document in JSDoc that the cache holds promises.
5. Yes: add tests/eras.test.js (it's in your lane).
6. Yes: use the same defaults as normalizeArtwork for title/artist/date. Throw "AIC response missing data" on a 2xx without data.
7. Yes: throw TypeError for ids that aren't positive integers.
8. Yes: NaN/0/negative aspect → 1.
9–12: agreed as proposed.
Start with the failing tests.
```

## Lane C: plan approval (Sonnet + Chrome)

```
approved. Escape listener: copy only the About-panel branch, as proposed. Order: Chrome is now connected. Take the three "before" screenshots on port 5175 first, before editing any file. Then implement, then the "after" screenshots and checks.
```

Follow-up:
```
One fix: change the enter button's aria-label to "Enter the gallery". Commit as "fix: update enter button label", push. Nothing else.
```

---

## Lane D: rooms (SPEC-02, Sonnet + Chrome)

Model note: moved from Opus to Sonnet, since the geometry was already implemented and tested in Lane B's core.

```
You are the implementer for Lane D in this repo. Read CLAUDE.md first and follow its
working loop exactly. Then read docs/orchestration.md (Lane D row),
docs/specs/02-gallery-rooms.md, docs/spikes/00-findings.md, and the core modules in
scripts/gallery/core/ (read their JSDoc; their interfaces are fixed).

Your task: SPEC-02. Five walkable era rooms with paintings, built on the tested core.

Constraints:
- Branch: feature/gallery-rooms. Edit only the files in the Lane D row.
- Approval required: post your plan and wait for "approved". Keep the plan short:
  files, what each shell module does, and anything unclear.
- Texture approach: WebGL textures with crossOrigin "anonymous" (owner decision; the
  spike result was inconclusive). A failed image must show the "Image unavailable"
  placeholder and must never break the scene.
- Caching (from Lane B): fetchEraArtworks and fetchArtworkDetail only cache if you pass
  a cache. Create ONE long-lived Map per function at module level in the shell and pass
  it on every call. The Maps hold promises.
- All logic stays in core. If you need new logic (math, decisions), stop and tell me,
  don't put it in the shell.
- Known v1 issue: below 900px the footer moves on top of the page. Make sure the
  gallery covers the full viewport and the footer doesn't overlap it.
- Browser check: AIC requests may fail inside the automated Chrome session (see
  00-findings.md). If they do, report it as an environment issue and still verify
  everything else: no console errors from our code, no three request before entering,
  rooms, walls, labels, HUD, placeholders. Take one screenshot per room to
  screenshots/04-implementation/02-room-<n>.png using ?enter.
- Then commit, push, and give the report in CLAUDE.md's format.
```

After the first run stopped because Lanes B and C weren't merged:
```
B and C are merged into main. Rebase feature/gallery-rooms on origin/main, re-run Orient, and post your plan.
```

Plan approval:
```
approved, with these decisions:
1. You add the missing logic. Create scripts/gallery/core/rooms-state.js with
   roomIndexAt(z, roomCount), roomsInRange(index, roomCount) and clampDt(dt, max = 0.1),
   plus tests/rooms-state.test.js, test-first. Your lane now owns those two files too
   (coordinator approved). Keep them pure; purity.test.js must stay green.
   roomIndexAt: clamp to 0..roomCount-1 for positions before room 0 or past the last room.
2. Delete the leftover #gallery-root .gallery-placeholder rule from styles/default.css.
   That single rule only; nothing else in that file.
3. Screenshots: moving the camera from the Chrome console is fine, no code change.
Proceed.
```

Scope change to save tokens:
```
Change: skip the per-room screenshots; the owner will take them manually. Keep the browser check to console errors and network requests only (AC6, AC7), plus one screenshot of the start card.
```

---

## Lane F: fallbacks, exit, CSP (SPEC-04b, Sonnet)

```
You are the implementer for Lane F. Read CLAUDE.md and follow its loop. Then read
docs/orchestration.md (Lane F row) and docs/specs/04b-gallery-fallbacks.md, and the
current scripts/gallery/ code (shell and core JSDoc).
Task: SPEC-04b: desktop-only check, API error with Retry, Exit to landing, CSP.
Constraints: edit only Lane F files. Approval required: short plan, wait for "approved".
No Chrome this lane: AIC blocks localhost, so list the manual checks for the owner
(they test on the live GitHub Pages site after merge). Shared file rule: you own
shell/hud.js. Lane E builds its info panel in shell/info-panel.js; don't add one to hud.js.
Commit, push, report.
```

Plan approval:
```
approved. Decisions:
1. Yes: add https://fonts.googleapis.com to style-src and https://fonts.gstatic.com to font-src; record both in security.md §3.
2. Yes: one-line import map. Put the JSON directly between the tags with no whitespace or newlines inside <script type="importmap">…</script>, so the hash covers exactly the same bytes on every machine. Add a comment above it: "If you edit this line, update the CSP hash."
3. Yes: landing.js owns showing itself again via gallery:exit.
Proceed.
```

---

## Lane E: zoom and info panel (SPEC-03, Sonnet)

Model note: moved from Opus to Sonnet to stay within the session usage limit; the zoom math is small and test-covered.

```
You are the implementer for Lane E. Read CLAUDE.md and follow its loop. Then read
docs/orchestration.md (Lane E row), docs/specs/03-zoom-and-info.md, and the current
scripts/gallery/ code (shell and core JSDoc).
Task: SPEC-03: click a painting to zoom in and show its info panel; Esc/Back returns.
Constraints: edit only Lane E files. Do NOT edit shell/hud.js (Lane F owns it): build
the info panel in a new file shell/info-panel.js (your lane owns it) with its CSS in a
new styles/info-panel.css linked from index.html (one <link> line only). Use the
existing detailCache from app.js for fetchArtworkDetail. Text via textContent only.
zoom-math.js is pure core with tests, test-first. Approval required: short plan, wait
for "approved". No Chrome this lane (AIC blocks localhost); list manual checks for the
owner. Commit, push, report.
```

Plan approval:
```
approved, including:
1. The ~6-line wiring in shell/app.js. Wait to make that edit until Lane F is merged: build and test everything else first, then rebase on origin/main and add the wiring on top of F's version (no conflict that way).
2. Keep "Click to start" on return.
3. Follow the lane instructions (info-panel.js/.css, expanded paintings.js), as you proposed.
4. Hover material swap: yes.
Proceed.
```

After Lane F merged:
```
F is merged. Rebase on origin/main, add the app.js wiring, npm test, push, report.
```

### Owner feedback after manual testing on the live site

```
Owner UX feedback: after zooming out, the full start/instructions card reappears, which is annoying. Change:
1. Back button: call requestPointerLock in the Back click handler (it's a user gesture), so the visitor can walk again immediately after the tween. Ignore movement keys until the tween finishes.
2. Esc: browsers block re-locking after Esc, so instead of the full start card show a small "Click to continue" hint near the crosshair; one click on the canvas re-locks.
3. The full instructions card only shows on first entry and after "← Exit".
You may edit shell/hud.js, shell/zoom.js, shell/app.js and styles/gallery.css for this (lanes E and F are merged). npm test, commit "fix: lighter resume after zoom (owner feedback)", push, report.
```

```
Also in this branch: change PICK_DISTANCE in shell/zoom.js from 6 to 12 (rooms are 12 m wide; the 6 m spec value was a coordinator error). npm test, commit "fix: increase painting pick distance to 12 m", push.
```

---

## GPT Sol 6.2: diff review of Lane B (reasoning: high)

Sent after Part 1 of `reviewer-brief.md`:

```
DIFF REVIEW, reasoning high. Review branch feature/gallery-core in the repo
(https://github.com/raeyasse/art-timeline/tree/feature/gallery-core) against
docs/specs/01-gallery-core.md. Focus on scripts/gallery/core/ and tests/.
Check correctness (especially collision.js and layout.js), whether the tests can
actually fail, and the security/architecture rules. Use the output format from
the brief and list the files you actually read.

The implementer's report:
[Lane B report pasted here]
```

Result: 7 findings (F1–F7); decisions are logged in `docs/ai-log.md` (R1).
