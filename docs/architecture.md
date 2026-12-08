# Architecture

## 1. Overview

A static, client-only web app. Two views share one landing page:

```
index.html (landing)
   ├── "Enter" (hold)  ──► 2D timeline   (scripts/artTimeline.js — existing, classic script)
   └── "Walk the gallery" ──► gallery.html (scripts/gallery/*.js — new, ES modules)

Browser ──HTTPS──► api.artic.edu        (artwork metadata, JSON)
        ──HTTPS──► www.artic.edu/iiif   (artwork images, IIIF)
        ──HTTPS──► cdn.jsdelivr.net     (three, stats.js — pinned versions)
```

No backend. Hosted on GitHub Pages straight from the repository.

## 2. Design principle: functional core, thin rendering shell

Unit tests run in Node, which has no WebGL. So the gallery is split into:

- **Core (pure, tested):** plain ES modules with no DOM and no Three.js imports. Input → output only. Covered by `node --test`.
- **Shell (rendering / DOM, manually tested):** creates Three.js objects and DOM elements from what the core computes. Kept as thin as possible.

If logic can be expressed as numbers in → numbers out, it belongs in the core.

## 3. Module map

```
gallery.html
scripts/
  artTimeline.js              existing 2D timeline (unchanged except security fix)
  gallery/
    core/                     ── PURE, tested ──────────────────────────────
      eras.js                 era config: id, label, dates, startYear, endYear
      aic-api.js              buildSearchUrl, iiifUrl, normalizeArtwork,
                              fetchEraArtworks(era, {fetchFn, cache})
      layout.js               roomLayout(eras) → room boxes + doorways
                              hangPaintings(artworks, walls) → positions/sizes
      collision.js            resolveMovement(from, to, walls, doorways) → pos
      movement.js             velocityFromKeys(keys, yaw, speed, dt) → delta
      sanitize.js             escapeHTML(text)
    shell/                    ── RENDERING / DOM, manual test ─────────────
      main.js                 bootstrap, WebGL check, render loop, stats (dev)
      scene.js                renderer, camera, lights
      rooms.js                builds floor/walls/doorways/labels from layout
      paintings.js            frames + textured planes, lazy texture loading
      controls.js             PointerLockControls + keyboard state
      zoom.js                 raycast pick, camera tween in/out
      hud.js                  hint, loading, error, info panel (HTML overlay)
tests/
  *.test.js                   node:test + node:assert, fetch mocked
```

## 4. Data flow

```
era enters view (lazy)
   → aic-api.fetchEraArtworks(era)          1 request, cached per session
   → normalizeArtwork() ×N                  drop missing image_id, keep aspect ratio
   → layout.hangPaintings(artworks, walls)  positions + sizes (pure)
   → paintings.js creates meshes            texture loads async (400px)
   → click → zoom.js raycast → hud.showInfo(artwork) + load 843px image
```

AIC request (per era):
`/api/v1/artworks/search?query[range][date_start][gte]=…&[lte]=…&fields=id,title,date_start,date_display,artist_title,image_id,medium_display,thumbnail&limit=20`
`thumbnail.width/height` give the aspect ratio before the image is downloaded.

## 5. Gallery layout (UI/UX)

Five rooms in a straight line along −Z, entered from the Renaissance end:

```
 ┌───────────┬───────────┬───────────┬───────────┬───────────┐
 │Renaissance│  Baroque  │  Rococo   │Romanticism│Impression.│
 │ 1400-1499 │ 1600-1699 │ 1700-1799 │ 1800-1849 │ 1860-1900 │
 │     ★     ▯           ▯           ▯           ▯           │
 └───────────┴───────────┴───────────┴───────────┴───────────┘
   ★ spawn        ▯ doorway (centered in shared wall)
```

- Room: 12 m wide × 12 m deep × 4.5 m high. Paintings hung at eye level (1.6 m center) on side walls and end walls (not on doorway segments).
- Visitor eye height 1.6 m, collision radius 0.35 m, walk speed 3 m/s.
- Era label: large text on the wall above each doorway + small HUD chip "Room 2 of 5 — Baroque".
- Neutral gallery palette (warm white walls, dark wood floor) so the art carries the color; matches the existing site's tone.
- **Zoom flow:** crosshair over painting → painting gets a subtle highlight → click → camera tweens (~600 ms) to 1.2 m in front of it → pointer lock released → HTML info panel slides in on the right with title, artist, date, medium and a "Back" button → Esc/Back tweens back to the saved position.
- **Onboarding:** first screen is a centered card: "Click to enter · WASD to move · Mouse to look · Click a painting · Esc to release".

## 6. Architecture Decision Records (ADRs)

### ADR-001 — Three.js instead of raw WebGL
- **Context:** Need first-person 3D rooms with textured planes in < 1 day.
- **Options:** Raw WebGL; Three.js; Babylon.js; A-Frame.
- **Decision:** Three.js.
- **Why:** Raw WebGL would spend the time on shaders, matrices and texture plumbing that Three.js provides (PointerLockControls, TextureLoader, Raycaster). Babylon is heavier and more engine-like than needed. A-Frame hides most decisions, leaving less engineering to show.
- **Consequences:** ~150 KB dependency; must pin a version because AI tools often mix up APIs across Three.js versions.

### ADR-002 — Keep both views in one app (not a long-lived separate branch)
- **Decision:** 2D timeline and 3D gallery live together on `main`; original tagged `v1.0-2d-timeline`.
- **Why:** Grader sees everything on the default branch; one Pages deployment; 2D doubles as the fallback for phones / no WebGL.

### ADR-003 — No bundler (no Vite); CDN import map + `node --test`
- **Context:** Vite and Vitest were considered.
- **Decision:** Ship plain ES modules with an import map pinning `three` and `stats.js` on jsDelivr; test pure modules with Node's built-in test runner.
- **Why:** Zero config, zero installs, GitHub Pages serves the repo as-is, nothing to break on deploy (e.g. Vite's `base` path issue). The deadline makes setup time expensive. Tests still run automatically.
- **Consequences:** Runtime depends on the CDN; no tree-shaking; need a local static server for development (`npx serve` / VS Code Live Server) because ES modules don't load from `file://`.

### ADR-004 — No Playwright; functional core + manual test plan
- **Decision:** Automate tests for the pure core only; verify rendering with a written manual test plan and recorded results.
- **Why:** Canvas content is opaque to DOM-based E2E tools; reliable 3D E2E would need test hooks and visual diffs that cost more time than they save at this size.

### ADR-005 — HTML overlay for text, not 3D text
- **Decision:** Info panel, HUD and hints are HTML over the canvas. Era wall labels are a `CanvasTexture`.
- **Why:** Accessible, selectable, styled with existing CSS, easy to test; no font-loading for 3D text.

### ADR-006 — Lazy per-room loading with small textures
- **Decision:** Fetch an era only when the visitor is within one room of it; wall textures 400 px; zoom loads 843 px.
- **Why:** Respects AIC rate limit (NFR-4) and GPU memory (NFR-3).

## 7. Technologies

| Tech | Version | Purpose |
|---|---|---|
| HTML/CSS/JS (ES2022 modules) | — | App |
| Three.js | pinned in `gallery.html` import map | 3D rendering, PointerLockControls, Raycaster |
| stats.js | pinned | FPS panel, dev only (`?debug` URL flag) |
| Node.js built-in test runner | Node ≥ 20 | Unit tests (`node --test`) |
| AIC Public API + IIIF Image API 2.0 | v1 | Data and images |
| GitHub Pages | — | Hosting |
