# Reverie: a walkable 3D art gallery

**Live site:** https://raeyasse.github.io/art-timeline/ (desktop browser)
**Original 2D version:** [`v1.0-2d-timeline` release](https://github.com/raeyasse/art-timeline/releases/tag/v1.0-2d-timeline)

Final project for *AI-Assisted Software Engineering*. The application was designed and built with AI tools as engineering collaborators; this README explains the system, which AI did what, and where the AI helped, failed, and was overruled.

---

## 1. Project overview

**Reverie** turns the Art Institute of Chicago's open collection into a museum you can walk through. After the landing page, you enter a gallery of five rooms, one per art era, with real paintings from that era hung on the walls. Walk up to a painting, click it, and the camera glides in while a panel shows its details.

**Main features**
- **Five era rooms in chronological order:** Renaissance → Baroque → Rococo → Romanticism → Impressionism, connected by doorways, each labeled on the wall and in the HUD ("Room 2 of 5 — Baroque").
- **Live collection data:** up to 12 paintings per room, fetched from the AIC API when you get near the room (lazy loading, one request per room per visit).
- **First-person movement:** mouse look and WASD/arrow keys, with wall collision and sliding.
- **Zoom and inspect:** aim at a painting (the frame lightens), click to glide in; the panel shows title, artist, date, medium, place of origin and an AIC credit, and the image swaps to a sharper version. Esc or Back returns you exactly where you were.
- **Fails gracefully:** loading indicator, "Image unavailable" frames, per-room error with Retry, a desktop-only notice for phones and browsers without WebGL, and an Exit button back to the landing page.
- **The v1 landing page is kept as it was:** background video, ambient audio, About panel and the hold-to-enter control.

**Controls:** click to start · W/A/S/D or arrows to move · mouse to look · click a painting to inspect · Esc to release the mouse or leave a painting.

### Screenshots

| Landing | Room | Zoomed painting |
|---|---|---|
| ![Landing page](screenshots/final-app/01-landing.png) | ![Gallery room](screenshots/final-app/02-room-1.png) | ![Zoomed painting with info panel](screenshots/final-app/03-zoom.png) |
| ![Room 4: Romanticism](screenshots/final-app/04-room-4.png) | ![Room 5: Impressionism](screenshots/final-app/05-room-5.png) | ![About panel](screenshots/final-app/06-about-panel.png) |

All screenshots, including every AI prompt, are in [`/screenshots`](screenshots/), organized by SDLC phase.

---

## 2. Architecture summary

A static, client-only single-page app on GitHub Pages: no backend, no build step.

```
index.html ─ landing page (scripts/landing.js, v1 code)
     │  hold-to-enter → "landing:enter" event
     ▼
scripts/gallery/main.js ─ desktop/WebGL check → dynamic import of Three.js (only now)
     ▼
shell/  (Three.js + DOM, thin)          core/  (pure logic, unit tested)
  app · scene · rooms · paintings  ───►   eras · aic-api · layout · rooms-state
  controls · zoom · info-panel · hud      collision · movement · zoom-math · sanitize
     │
     └──HTTPS──► api.artic.edu (JSON) · www.artic.edu/iiif (images) · cdn.jsdelivr.net (three@0.187.0)
```

**Key design decisions** (full records in [`docs/architecture.md`](docs/architecture.md)):

| Decision | Why |
|---|---|
| **Three.js, not raw WebGL** (ADR-001) | A day's deadline; raw WebGL would have spent it on shaders and matrix code instead of the gallery |
| **Functional core, thin rendering shell** | Node can't render WebGL, so every piece of logic (API mapping, room layout, collision, movement, zoom math) lives in pure modules with 94 unit tests; the shell only draws what the core returns. A test enforces that core never imports Three.js or touches the DOM |
| **No bundler** (ADR-003) | Plain ES modules plus a pinned import map: nothing to configure, and GitHub Pages serves the repo as-is. Tests use Node's built-in runner with zero installs |
| **No browser E2E framework** (ADR-004) | Canvas content is invisible to DOM-based test tools; manual test plan + Claude in Chrome for console/network checks instead |
| **Replace the 2D timeline, preserve it as a release** (ADR-007) | The tag/release keeps v1 exact; keeping it live would be duplicate code |
| **Live API, hosted on GitHub Pages** (ADR-008) | AIC requests fail from localhost and Vercel but work from GitHub Pages; live data is the point of the site. The static-snapshot fallback is documented |
| **Lazy loading + small textures** (ADR-006) | Respects AIC's rate limit and GPU memory: 400 px images on the walls, 843 px only when zoomed |
| **HTML overlays for text** (ADR-005) | The info panel and HUD are real, accessible HTML, always set with `textContent` (no XSS) |

**Technologies:** HTML/CSS/JavaScript (ES2022 modules), Three.js 0.187.0 (PointerLockControls, Raycaster, CanvasTexture), Node.js built-in test runner, Art Institute of Chicago Public API + IIIF Image API, GitHub Pages. Security: Content Security Policy with a hashed import map, no `innerHTML` with API data ([`docs/security.md`](docs/security.md)).

**Run locally:** `npm start` (serves on http://localhost:5173) · `npm test` (94 tests, no install needed). Note: AIC currently refuses requests from `localhost`, so locally the rooms load without paintings; use the live site to see the art.

---

## 3. AI models and tools used

| Tool / model | Role | What it did |
|---|---|---|
| **Claude Opus 5.5** (claude.ai) | Coordinator / planner | Broke down the assignment; wrote the plan, requirements, personas, user stories, architecture + ADRs, security doc, test plan, all specs, `CLAUDE.md`, the orchestration plan and kickoff prompts; triaged every agent report |
| **Claude Code** (terminal) with **Claude Opus 5.5** | Implementer, math-heavy lane | Lane B: the pure core (API client, layout, collision, movement) with 71 tests written first |
| **Claude Code** (terminal) with **Claude Sonnet 5.5** | Implementer, routine lanes | Lanes A, C, D, E, F: spike, landing extraction, rooms, zoom + info panel, fallbacks/CSP, owner-feedback fixes |
| **Claude in Chrome** (`claude --chrome`) | Browser checker | Before/after screenshots of the landing page, console and network checks, one Chrome session at a time |
| **GPT Sol 6.2** (ChatGPT) | Independent reviewer | Reviewed the core logic branch against its spec, using a standing reviewer brief ([`docs/handoff/reviewer-brief.md`](docs/handoff/reviewer-brief.md)). A different model family has different blind spots than Claude |
| **Suno AI** | Asset generation (v1) | The landing page's ambient audio |

**How they were coordinated** ([`docs/ai-workflow.md`](docs/ai-workflow.md), [`docs/orchestration.md`](docs/orchestration.md)):
- **Spec engineering:** each feature had a spec with fixed function signatures, acceptance criteria tied to requirement IDs, files touched and out-of-scope items. The spec *was* the prompt.
- **Context engineering:** agents coordinated only through files (`CLAUDE.md`, specs, the reviewer brief), not chat memory.
- **Loop engineering:** an 11-step working loop in `CLAUDE.md`: orient → plan → wait for approval → tests first → implement → `npm test` with at most 3 fix attempts → scoped browser check → self-check → commit → push → fixed-format report.
- **Parallel lanes:** six lanes in three waves, each a Claude Code session in its own **git worktree** on its own branch, with a written list of the files it may edit. Merge order followed dependencies.
- **Model selection:** Opus for planning and the geometry-heavy core; Sonnet once the math existed and the work was wiring. Two lanes were moved from Opus to Sonnet mid-project to stay within the session usage limit.
- **Human gate:** I approved every plan, read every diff in VS Code, ran the manual tests on the live site, and did every merge. A GitHub ruleset blocks direct pushes to `main` for everyone, AI included. <!-- Owner: confirm the ruleset was created -->

---

## 4. AI engineering analysis

### What AI did particularly well
- **Turning decisions into structure.** From a few answers (desktop only, room per era, zoom, keep landing), Claude produced a consistent set of requirements, ADRs and specs with IDs that cross-reference each other, which would have taken me a day by hand.
- **Test-first core logic.** Lane B wrote 71 tests before any implementation, including a 5,000-step random walk proving the visitor can never end up inside a wall.
- **Agents stopping instead of guessing.** Lane A refused to force a yes/no answer on an inconclusive spike; Lane D refused to start before its dependencies were merged; Lane D also refused to put logic in the rendering layer when the spec was missing a core function. The bounded loop and "stop and report" rules made this happen.
- **Catching problems in my and each other's plans:** the old Escape-key listener mixing landing and timeline code, a CSP that would have blocked our own fonts, CRLF vs LF line endings breaking a CSP hash, and docs that disagreed with a spec.

### Where AI struggled or failed
Full list with how each was caught: [`docs/ai-log.md`](docs/ai-log.md) → "AI mistakes".
- **Wrong numbers in specs.** The coordinator set the painting pick distance to 6 m in 12 m rooms, so most paintings weren't clickable from the middle of a room. Only manual testing found it (X7).
- **Incomplete specs.** The rooms spec required lazy loading and a room indicator but defined no core function to compute them (X6).
- **Plausible but wrong technical facts.** A pinned stats.js file that doesn't exist (X3); a test command that fails on Node 22 (X4). Both were caught only by actually running things.
- **Over-generalizing from a source.** When AIC requests failed, the coordinator concluded from one article that AIC blocks *all* browsers and recommended rebuilding around a static snapshot. My own observation that the gallery had shown art on GitHub Pages disproved it (X9).
- **Missing real-world context.** It told me to deploy `main` to GitHub Pages without asking whether Pages already served my resume link (X8).
- **Browser automation limits.** Claude in Chrome couldn't load AIC resources from localhost, so it couldn't verify anything involving paintings; those checks fell back to me.

### Tradeoffs and challenges
- **Control vs speed:** plan approvals and reviews added round-trips, but they're where most mistakes were caught before they became code.
- **Parallelism vs review load:** three lanes at once were fast, but I became the bottleneck. More lanes would have meant less careful reviews.
- **Usage limits:** Opus planning and long context are expensive. I moved routine lanes to Sonnet and did screenshots myself to stay within the session limit.
- **Live API vs reliability:** live data is the point of the site, but it depends on AIC continuing to serve GitHub Pages (ADR-008).
- **Local vs live testing:** because AIC refuses localhost, paintings could only be tested after merging to the live site, so every merge had a revert plan.

### Prompting strategies that worked, and ones that didn't
**Worked**
- Specs as prompts, with exact signatures and testable acceptance criteria.
- "Post a plan and wait for 'approved'": most valuable corrections happened at the plan stage.
- Explicit file ownership per lane, plus "if you need another file, stop and ask".
- A fixed report format with ✅ / ❌ / 👤 per acceptance criterion and an "unsure about" section.
- Pointing agents at the exact source of truth (`git show v1.0-2d-timeline:…`) instead of describing it.
- Telling agents what *not* to do (don't weaken tests, don't touch other lanes' files, don't merge).

**Didn't work**
- Long, everything-at-once prompts for the reviewer: too heavy to use under time pressure; a two-paste version worked.
- Trusting spec numbers that "sounded right" without checking them against the room size.
- Asking the browser agent to take screenshots that needed precise camera placement: token-heavy, so I took them myself.
- A spike with a strictly binary success criterion, which pushed toward a wrong decision when the result was inconclusive.

---

## 5. Engineering reflection

**Without AI,** I would have built this the way I built v1: one branch, learning Three.js from its docs and examples as I went, and testing by clicking around. I probably wouldn't have written formal requirements, ADRs or a security review, and the collision and layout math would have been tested only by walking into walls. It would have taken days, not one day.

**What AI helped me do more effectively:** plan and document the whole SDLC in hours; write rigorous tests for the math first; run several pieces of work in parallel; and get a second set of eyes from a different model. It also found real issues I hadn't noticed, like the unescaped HTML in my v1 artist view.

**What AI made harder, or potentially worse:** it's easy to accept confident output. Several of its mistakes looked completely reasonable on paper and were only caught by running code or testing in a real browser. Coordinating multiple agents also takes real overhead: merge order, file ownership, usage limits, and keeping docs in sync with what was actually built.

**What I learned about engineering software with AI:** the AI is only as good as the context and constraints it's given. Clear specs, small tasks, automated tests and a human review gate turned it from a code generator into a reliable collaborator. The most important decisions (replacing v1, where to host, when to trust a test result) still needed my own judgment and knowledge of my situation.

---

## 6. Supporting documentation and context files

| File | Purpose |
|---|---|
| [`CLAUDE.md`](CLAUDE.md) | Instructions for AI coding agents: stack, architecture and security rules, the 11-step working loop, definition of done |
| [`docs/01-project-plan.md`](docs/01-project-plan.md) | Purpose, scope, constraints, assumptions, risk register, milestones |
| [`docs/02-requirements.md`](docs/02-requirements.md) | Functional and non-functional requirements, personas, user stories, traceability |
| [`docs/architecture.md`](docs/architecture.md) | System architecture, module map, data flow, UI/UX layout, ADR-001 to ADR-008 |
| [`docs/security.md`](docs/security.md) | Threat model, CSP, the v1 XSS finding, rules for AI-generated code, licensing |
| [`docs/test-plan.md`](docs/test-plan.md) | Testing strategy, manual test cases MT-01 to MT-16, results, bug log |
| [`docs/specs/`](docs/specs/) | Feature specs 00–04b and the spec template |
| [`docs/orchestration.md`](docs/orchestration.md) | Lanes, worktrees, file ownership, merge order, final status board |
| [`docs/ai-workflow.md`](docs/ai-workflow.md) | Tool roles, flow per spec, spec/loop engineering, review protocol |
| [`docs/handoff/`](docs/handoff/) | GPT reviewer brief, reviewer calibration diff, Wave 1 kickoff prompts |
| [`docs/spikes/00-findings.md`](docs/spikes/00-findings.md) | Texture/CORS spike results and decision |
| [`docs/ai-log.md`](docs/ai-log.md) | Every prompt phase, AI mistakes and corrections, prompt iterations |
| [`screenshots/01-planning/00-prompt-log.pdf`](screenshots/01-planning/00-prompt-log.pdf) | Key prompts, cleaned up, with outcomes and where all other prompts live |
| [`docs/handoff/kickoff-waves2-3.md`](docs/handoff/kickoff-waves2-3.md) | Claude Code prompts for Lanes D, E, F, approvals and fixes, and the GPT review prompt |

---

## Known issues
- **Desktop only.** Phones and touch-only devices see a notice instead of the gallery.
- **Era labels from v1** (BUG-02): Renaissance is labeled "1400 – 1600" but shows works from 1400–1499; Rococo is labeled "1700 – 1780" but shows 1700–1799.
- **AIC availability:** artworks depend on AIC continuing to accept requests from GitHub Pages; locally (`localhost`) they don't load.

## Credits
- Artwork data and images: **Art Institute of Chicago** Public API and IIIF Image API; public-domain images are CC0.
- `videos/grass.mp4`: created by the author in Adobe After Effects.
- `audio/ambient.mp3`: generated with Suno AI.
- Fonts: Jost and Cormorant Garamond (Google Fonts); Tomarik Introvert.
- 3D rendering: [Three.js](https://threejs.org) (MIT).

&copy; 2026 rassefa
