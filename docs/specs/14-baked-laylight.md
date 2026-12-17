# SPEC-14 — Bake the laylight instead of six live area lights

- **Branch:** `perf/baked-laylight` · **Lane:** W · **Round:** 7 · **Model:** Opus
- **Requirements:** NFR-1, FR-23
- **Depends on:** PR #48 (debug switches) merged (it is)
- **Approval:** required
- **Status:** draft

## Goal
On the owner's M1 the gallery runs at ~22 fps. Measured with the debug switches (same spot, live site): `?debug` ~22 fps, `?debug&area=0` a steady 60 fps; draw calls (68–109) and triangles (~55k) are low. The six `RectAreaLight`s are the cost: every lit pixel evaluates all six lights. The laylight never moves, so compute its light once at load and bake it into the static surfaces. ADR-015.

**The look must not change.** Soft, even laylight per room, the warm picture-light fans, the baked contact shadows, ivory trim, era wall colours, gilt frames.

## Behavior
1. **Math in core (pure, tested):** irradiance at a point with a normal from a rectangular emitter (the room's laylight rectangle from `core/picture-lights.js` `laylightRect`): the exact diffuse form factor of a polygon (Lambert's edge-sum formula), clamped to 0 for points behind the light or facing away. Each surface uses **only its own room's laylight** (walls block the others; doorway reveals and thresholds use the nearer room).
2. **Bake into static architecture:** walls/paint, frieze, trim and mouldings, wainscot panels, ceilings, floors, door casings, overdoors, thresholds. Choose and justify in the plan:
   - (a) a per-vertex baked-light attribute added to the material's irradiance via `onBeforeCompile` (no textures; needs enough vertices on large flat surfaces, about 0.3–0.5 m grid), or
   - (b) small `lightMap` textures per room (needs a second UV set and edge padding).
   The bake **adds light** (irradiance). It must not tint albedo, and must combine with the existing baked contact shadows.
3. **Remove the six `RectAreaLight`s** and `RectAreaLightUniformsLib`. Keep the hemisphere fill, the emissive laylight panels (still fading in map view), the environment reflections and the picture-light decals.
4. **Things that move or are instanced:** benches, rugs and frames get the baked irradiance at their position as a simple per-object (or per-instance) value. Gilt frames keep their shine from the environment map; tune its intensity on gilt only if frames look duller than before.
5. **Same exposure and colours.** Match today's brightness on walls, floor and trim within a small tolerance. Report the calibration (bake scale vs the old light intensity) in the plan.
6. **A/B switch for the owner:** `?debug&bake=0` brings back the six live area lights for side-by-side comparison on the live site. Remove it in a follow-up once the owner approves the look. Extend `core/perf-flags.js` + tests.
7. Bake time at load ≤ 300 ms on the M1 (report it under `?debug`). No new dependencies, no post-processing.

## Acceptance criteria
- AC1 — `npm test` green. Core tests first: form factor of a small rectangle straight overhead ≈ A·cos/(π·d²); 0 for a point above the light or facing away; symmetric points get equal values; a unit-sized rectangle at the closed-form reference value; each surface uses only its room's light.
- AC2 — 👤 Before/after screenshots from the same 3 spots (High Renaissance centre, Rococo near a doorway, Impressionism corner) at `?debug&bake=0` and `?debug`: owner judges the look unchanged.
- AC3 — 👤 M1, shipped settings (no switches): ≥ 55 fps average in a busy room.
- AC4 — 👤 Map view: rooms look the same from above; laylight panels still fade.
- AC5 — 👤 No seams or dark lines on walls, corners or floors.

## Files touched (Lane W owns)
New: `scripts/gallery/core/laylight-bake.js` + test. Modified: `scripts/gallery/shell/lighting.js`, `scripts/gallery/shell/rooms.js`, `scripts/gallery/shell/millwork.js`, `scripts/gallery/shell/furniture.js`, `scripts/gallery/shell/frames.js` (gilt env intensity only), `scripts/gallery/shell/scene.js`, `scripts/gallery/core/perf-flags.js` + test, `scripts/gallery/core/millwork.js` + test (only if a profile needs more vertices). Stop and report if you need any other file.

## Out of scope
Real-time shadows, bounce light between rooms, changing the picture lights, pixel-ratio or antialias changes.
