# Architecture

## 1. Overview

A static, client-only, single-page web app:

```
index.html
   landing page (scripts/landing.js — v1 landing code, classic script, unchanged behavior)
      └── hold-to-enter completes ──► dispatches "landing:enter"
             └──► gallery (scripts/gallery/main.js — ES module)
                     dynamic import of three on first enter (landing stays light)

Browser ──HTTPS──► api.artic.edu        (artwork metadata, JSON)
        ──HTTPS──► www.artic.edu/iiif   (artwork images, IIIF)
        ──HTTPS──► cdn.jsdelivr.net     (three@0.187.0 + its addons — pinned)
```

No backend. Hosted on GitHub Pages straight from the repository.

## 2. Design principle: functional core, thin rendering shell

Unit tests run in Node, which has no WebGL. So the gallery is split into:

- **Core (pure, tested):** plain ES modules with no DOM and no Three.js imports. Input → output only. Covered by `node --test`.
- **Shell (rendering / DOM, manually tested):** creates Three.js objects and DOM elements from what the core computes. Kept as thin as possible.

If logic can be expressed as numbers in → numbers out, it belongs in the core.

## 3. Module map (as built)

```
index.html                    landing markup (v1) + #gallery-root (canvas, HUD, crosshair),
                              CSP meta, one-line import map (hashed in the CSP)
scripts/
  landing.js                  v1 landing code (classic script); fires "landing:enter",
                              listens for "gallery:exit" to show itself again
  gallery/
    main.js                   desktop/WebGL check → dynamic import of shell/app.js on first
                              enter; resume() on later entries; ?enter / ?debug dev flags
    core/                     ── PURE, tested (node --test) ─────────────────────────
      eras.js                 ERAS: v1's CENTURIES data + id
      aic-api.js              iiifUrl(imageId, size), detailUrl(id), normalizeArtwork(raw),
                              fetchEraArtworks(era, {fetchFn, cache, max}),
                              fetchArtworkDetail(id, {fetchFn, cache}); caches hold promises,
                              failures are not cached
      layout.js               ROOM, roomLayout(roomCount), hangingSlots(roomIndex, roomCount,
                              count), fitInSlot(aspect, slot)
      rooms-state.js          roomIndexAt(z, roomCount), roomsInRange(index, roomCount),
                              clampDt(dt, max)          (added in SPEC-02, see X6)
      collision.js            resolveMovement(from, to, walls, radius) — sub-stepped push-out
      movement.js             velocityFromKeys(keys, yaw, speed), stepPosition(pos, v, dt)
      zoom-math.js            zoomTarget(slot, distance), lerpPose(from, to, t)
      sanitize.js             escapeHTML(value)
    shell/                    ── RENDERING / DOM, manually tested ───────────────────
      app.js                  wires everything; render loop; era/detail caches; retry;
                              pause()/resume() for exit and re-entry
      scene.js                renderer, camera, lights, resize
      rooms.js                floor/ceiling/walls/doorway lintels, era labels (CanvasTexture)
      paintings.js            frames + picture planes, lazy loading, placeholder, 400/843 px swap
      controls.js             PointerLockControls + key Set → core movement/collision
      zoom.js                 center-screen raycast (12 m), hover, zoom tween state machine
      info-panel.js           artwork dialog (textContent only), detail loading/error states
      hud.js                  start card, resume hint, room chip, loading, errors, Exit, notice
styles/
  default.css                 v1 landing styles (timeline styles removed)
  gallery.css, info-panel.css gallery styles, all scoped under #gallery-root
tests/                        9 test files, 94 tests, fetch mocked, purity guard
```

## 4. Data flow

```
era room comes within range (lazy)
   → aic-api.fetchEraArtworks(era)          v1's fixed URL, 1 request, cached per session
   → normalizeArtwork() ×N                  drop missing image_id, max 12
   → layout.hangingSlots(walls)             fixed slots (pure)
   → paintings.js: frame + plane per slot   texture loads async (400px)
   → on texture load: fitInSlot(img.w/img.h) resizes plane + frame
   → click → zoom.js raycast → fetchArtworkDetail(id) → hud.showInfo + 843px image
```

**API calls are reused from v1 unchanged** (ADR-007):
- Era list: one search per room by `date_start` range, public domain, Painting or Drawing and Watercolor, highlights first, `limit=40` (SPEC-13, ADR-014); `core/artwork-selection.js` orders and trims to the room's capacity.
- Detail on zoom: v1's `/artworks/{id}?fields=id,title,date_start,artist_title,artist_id,image_id,medium_display,place_of_origin`.
- Images: v1's `IIIF(imageId, size)` helper.

Because v1's search doesn't request image dimensions, aspect ratio comes from the loaded image. Slots are fixed size, so layout never needs to wait for images. Possible later iteration: add `thumbnail` to the fields to size frames before images load.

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
- **Zoom flow (round 5):** crosshair over painting → gold outline → click → camera slides (~600 ms) to a composed view with the painting left of centre, stepping back for tall frames → pointer lock released → the painting's wall label lifts into an ivory reading card in the free space (title, artist, date, medium, place, short description) → Esc/Back glides it back to the wall (ADR-013).
- **Onboarding (round 5):** no start card. The visitor can walk at once; a one-line glass controls bar at top centre (WASD move · M map · ESC release · H hide · CLICK inspect) fades after the first move and returns with H.

## 6. Architecture Decision Records (ADRs)

### ADR-001 — Three.js instead of raw WebGL
- **Context:** Need first-person 3D rooms with textured planes in < 1 day.
- **Options:** Raw WebGL; Three.js; Babylon.js; A-Frame.
- **Decision:** Three.js.
- **Why:** Raw WebGL would spend the time on shaders, matrices and texture plumbing that Three.js provides (PointerLockControls, TextureLoader, Raycaster). Babylon is heavier and more engine-like than needed. A-Frame hides most decisions, leaving less engineering to show.
- **Consequences:** ~150 KB dependency; must pin a version because AI tools often mix up APIs across Three.js versions.

### ADR-002 — Keep both views in one app — **SUPERSEDED by ADR-007**
- **Original decision (AI-proposed):** 2D timeline and 3D gallery live together on `main`, with 2D as the mobile/no-WebGL fallback.
- **Why superseded:** see ADR-007.

### ADR-003 — No bundler (no Vite); CDN import map + `node --test`
- **Context:** Vite and Vitest were considered.
- **Decision:** Ship plain ES modules with an import map pinning `three` (and `three/addons/`, which also provides stats) on jsDelivr; test pure modules with Node's built-in test runner.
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

### ADR-007 — Replace the 2D timeline; preserve it as a release; reuse v1's API calls
- **Context:** Claude recommended keeping the 2D timeline live as a fallback (ADR-002). The owner had already tagged and released v1.
- **Decision (owner):** Remove the 2D timeline code. Keep the landing page. Hold-to-enter now opens the 3D gallery. Reuse v1's fixed API queries, IIIF helper and detail request as-is; revisit them only when a feature needs it.
- **Why:** The tag + release already preserve v1 exactly, so keeping it live is duplicate code to maintain and test. Mobile is out of scope, so a notice replaces the fallback. Reusing proven API code removes risk from the critical path today.
- **Consequences:** Phones get a notice, not a working alternative. v1's era label/date mismatches (Renaissance, Rococo) carry over and are logged as a known issue. Aspect ratio comes from the loaded image (v1 queries have no size fields). The v1 XSS issue (BUG-01) leaves with the artist view, unless the artist bio is brought into the gallery.

### ADR-008 — Host on GitHub Pages from `main`; call AIC live
- **Context:** After the gallery was built, AIC requests failed from `localhost` and from a Vercel deployment (CORS errors), but worked when the same code was served from `raeyasse.github.io`. The coordinator (Claude) first generalized from a 2026 article that AIC blocks browsers everywhere and recommended shipping a static data snapshot. The owner pointed out the gallery had shown artwork on GitHub Pages, which disproved that generalization.
- **Options:** (1) static data snapshot in the repo; (2) server-side proxy (Vercel Function / AWS Lambda); (3) keep live browser calls and host where AIC accepts them.
- **Decision (owner):** Option 3. Serve the 3D gallery live from GitHub Pages (`main`, root), the same URL as the owner's resume link. v1 stays available as the `v1.0-2d-timeline` release and the `v1-site` branch.
- **Why:** The point of the site is live collection data; GitHub Pages works today with zero extra infrastructure.
- **Consequences / known risk:** We don't know why AIC accepts GitHub Pages but not other origins, so this can change without notice. Local development can't load artworks (all AIC calls fail from `localhost`), so paintings are verified on the live site after each merge. If AIC stops serving GitHub Pages, the fallback is option 1 (snapshot) or 2 (proxy).

### ADR-009 — Six-room symmetric loop with an intentional gap
- **Context:** The five rooms in a straight line felt like a tunnel, and long sightlines exposed empty rooms. Options explored with the coordinator: U-turn, central rotunda, courtyard loop, timeline corridor, staggered doorways, baffle walls, and several six-room variants.
- **Decision (owner):** A mirror-symmetric loop of six rooms in two rows (top 13 × 14, 18 × 14, 13 × 14 m; bottom 15 × 16, 14 × 12, 15 × 16 m), centered doorways, walked clockwise, ending back beside room 1. The owner kept a 14 × 4 m gap between the two middle rooms **on purpose**, so the plan has a distinctive, readable shape on the corner map. The coordinator had suggested closing it; the owner overruled that for design reasons. The owner also rejected an entrance lobby and a return hall as unnecessary.
- **Consequences:** Rooms are no longer on a single axis, so "which room am I in" and "which rooms are next" become geometry and graph problems (SPEC-05a). Aligned doorways allow views two rooms deep, which is handled by progressive loading (ADR-010). Walls get thickness (0.3 m) and paintings hang 0.05 m off the wall face, fixing the frame flicker and the bleed-through between back-to-back paintings.

### ADR-010 — Progressive loading instead of neighbours-only lazy loading
- **Context:** The M map view shows all rooms at once, click-to-fly can jump to any room, and aligned doorways show two rooms ahead, so neighbours-only lazy loading would show empty rooms.
- **Decision:** Load all six rooms, in priority order: current room, its neighbours, then the rest (breadth-first over the doorway graph), at most 2 requests at a time; click-to-fly moves its target to the front.
- **Consequences:** 6 API requests per visit (well under AIC's 60 per minute per IP), about 75–100 textures at 400 px (roughly 5–8 MB download, about 100 MB of GPU memory, fine for a laptop). The fast start of lazy loading is kept, because the current room still loads first.

### ADR-011 — Classic picture-gallery design (round 3)
- **Context:** After round 2 the owner judged the rooms' colours and lighting as not elegant enough: flat walls, one harsh point light per room, plain box frames.
- **Options:** classic rich gallery (deep walls, ivory millwork, laylights, gilt frames) vs. a modern white-cube museum with minimal trim.
- **Decision (owner, from the coordinator's defaults):** classic and rich; a different deep wall colour per era; frames matched to each era; mats for works on paper.
- **How, within the performance budget:** millwork and frames are swept 2D profiles built in code (no model downloads) and merged per room; soft reflections from a static `RoomEnvironment`; one laylight per room instead of point lights; picture-light glows faked with one shared texture instead of 82 spotlights; artworks rendered unlit and not tone mapped, so their colours stay true. No real-time shadows or post-processing unless fps allows.
- **Consequences:** more geometry and draw calls (merged to stay low); a design baseline tag `v2.1-six-room-gallery` exists to compare against.

### ADR-012 — Warmth from contrast, depth without post-processing (round 4)
- **Context:** On the live site the owner found the light harsh and bunched in one cold spot above each painting, and the wainscot and frieze a flat white block. The owner wants a warm, cosy feeling that doesn't look fake.
- **Options:** warm the whole room light vs. keep the room light neutral and warm only the picture lights; screen-space ambient occlusion (post-processing) vs. baked contact shadows.
- **Decision (owner):** room light stays neutral, as in real museums; warmth comes from warm picture light falling downward onto the art, plus warm materials. Exposure lowered so the ivory trim isn't clipped. Depth from baked contact shadows, a darker wainscot panel field, and the picture rail upgraded to an architrave (cornice, frieze, architrave). A tufted bench on an era-coloured rug in the three largest rooms only (1, 3, 5), keeping the symmetry; they fade out in map view so the floor labels stay readable. Paintings sized from the artworks' real dimensions, hung clear of the wainscot.
- **Consequences:** no extra render passes; a few more instanced meshes; the floor labels in map view never compete with furniture; real sizes depend on AIC data quality, with a deterministic fallback.

### ADR-013 — Museum wall labels instead of an overlay panel (round 5)
- **Context:** The dark info panel covered the painting depending on frame and window size. Round 4 also tried real artwork sizes; uneven gaps and near-ceiling frames made the walls feel odd, so the owner reverted to uniform slot sizes.
- **Options:** keep the overlay and place it smartly; read a real label in 3D; a scribbled wall label that lifts into an HTML card beside a left-composed painting.
- **Decision (owner):** scribbled wall labels (15 × 10 cm, right of the frame, bottom-aligned), one shared texture; on click the label lifts into an ivory HTML card, vertically centred in free space; zoom composes the painting left of centre. Reading a real 3D label was rejected: at zoom distance its text would be a few pixels high. Floors: Versailles parquet in every room (planks in the small rooms were tried first and dropped). Doorways: the black era plaques are replaced by gilt lettering in the frieze and each doorway gets an overdoor cornice, echoing the wall's cornice, frieze and architrave. Entry: the start card is removed (one click on the canvas starts pointer lock, which browsers require); controls become a one-line glass bar at top centre (gold key letters, no keycaps) that fades after the first move and returns with H; walking works before the first click.
- **Consequences:** the painting is never covered; ≤ 3 extra draw calls and one live label texture; wide works shrink slightly in zoom; no new API data.

### ADR-014 — Curated artwork selection (round 6)
- **Context:** The only filter was the date range, so rooms mixed paintings with sculpture, vessels, armour and prints, in whatever order AIC returned. AIC's API guidelines also ask that only public-domain images be shown unless permission is confirmed.
- **Options considered:** type filter (flat works only); department filter (European only); highlights first (`is_boosted`) or a "hidden gems" mode (`has_not_been_viewed_much`); `/msearch` batching; blurred previews (`thumbnail.lqip`).
- **Decision (owner):** flat works only (paintings first, drawings and watercolours to top up), public domain, highlights first, short description on the card. `/msearch` rejected: it saves 5 small requests out of ~90 and can delay the first room. Department filter, hidden gems and previews deferred.
- **Consequences:** queries change for the first time since v1 (CLAUDE.md rule 3 allows it via SPEC-13); selection order is pure core and tested; same request count.

### ADR-015 — Performance: measure first, then bake the laylight (round 7)
- **Context:** ~16 fps on the owner's M1 MacBook (60 on an RTX 5080). A Gemini audit proposed nine safe optimisations plus room culling and a 3-light pool; ray-casting from every point in every room showed each room can see 5 of 6 rooms, so culling would leave voids and the pool would dim visible rooms. The nine were merged (PR #46; one shadow bug fixed in #47): ~22–25 fps. Dev-only switches (PR #48) then showed `?debug&area=0` at a steady 60 fps while draw calls (68–109) and triangles (~55k) were low.
- **Options:** fewer live area lights (visible rooms go dim); cheaper live lights (hotspots the owner rejected in round 3); bake the static laylight once at load.
- **Decision:** bake the laylight's diffuse light into the static surfaces with an exact rectangle form factor (SPEC-14); keep the fill, emissive panels, reflections and picture-light decals. `?debug&bake=0` keeps the old lights for an A/B check until the owner approves.
- **Consequences:** close to free per frame; a short bake at load; the laylight's glossy highlight on floors becomes the general environment reflection.

### ADR-016 — Round 8: a livelier gallery, still live and static
- **Context:** The owner wanted the gallery to feel alive and personal: visitors in the rooms, a camera, a personal collection (v1's orbit), a cleaner reading card, fresh art. Live AIC fetching stays the core idea (no snapshots, no scheduled jobs).
- **Data checks (live, Dec 18 2026):** a country dial was dropped. With public domain, paintings or drawings and an image, AIC has Ethiopia 1, Egypt 4, and Nigeria, Mexico, Kazakhstan, Canada and Lithuania 0. The Met's API was ruled out: its image server refuses cross-origin use (images can't be WebGL textures without a relay), its old search was retired on 2026-10-01, and the new search's filters didn't hold (non-public-domain objects without images came back). AIC highlights per era: 6, 9, 19, 17, 19, 47, so rehang goes down the whole ranked list rather than highlights only.
- **Decisions (owner):** rehang on demand (R, the room you're in, page remembered); visitors in refined low-poly with Sims-like variety in the gallery palette, built in code, 2–3 per room; camera in waist-level medium-format style with square photos and a 10-exposure roll in IndexedDB ("Roll full", delete in the contact sheet, download); the orb as a 5-slot personal collection without the blob; reading card regrouped like a museum label.
- **Consequences:** browser storage only (no accounts, per browser and device; downloads are the permanent copy); more HUD (bottom-right cluster: orb, camera, sound); visitors need instancing to keep 60 fps.

## 7. Technologies

| Tech | Version | Purpose |
|---|---|---|
| HTML/CSS/JS (ES2022 modules) | — | App |
| Three.js | **0.187.0**, pinned in `index.html` import map, dynamic import on enter | 3D rendering, PointerLockControls, Raycaster |
| stats.js | bundled with Three.js (`three/addons/libs/stats.module.js`) | FPS panel, dev only (`?debug` URL flag) |
| Node.js built-in test runner | Node ≥ 20 | Unit tests (`node --test`) |
| AIC Public API + IIIF Image API 2.0 | v1 | Data and images |
| GitHub Pages | — | Hosting (`main`, root); see ADR-008 |
