# SPEC-08b — Elegant lighting (laylights, picture lights, soft fill)

- **Branch:** `feature/lighting` · **Lane:** M · **Round:** 3 · **Wave:** 2 · **Model:** Opus
- **Requirements:** FR-23, NFR-1
- **Depends on:** SPEC-08a merged; runs in parallel with SPEC-08c (wiring rule below)
- **Approval:** required
- **Status:** draft

## Goal
Replace the single harsh point light per room with soft, gallery-quality light: a glowing laylight (frosted glass ceiling panel) in each room, gentle fill, and a brass picture light with a soft pool of light above each painting.

## Behavior
1. **Remove** the per-room `PointLight` from `scene.js` (and the ceiling hotspot it caused).
2. **Laylight per room:** a frosted-glass panel set into the ceiling, about 60% of the room's floor area, centered, with a thin ivory surround; emissive warm white. Light from it:
   - First choice: one `RectAreaLight` per room, facing down, matching the panel (`three/addons/lights/RectAreaLightUniformsLib.js` initialised once).
   - If that drops below 50 fps (6 area lights evaluated everywhere), fall back to a `HemisphereLight` + one soft `PointLight` per room with long range and low intensity, and keep the emissive panel for the look. Report which one you shipped and the fps for both.
   - The laylight panels fade with the ceilings in map view.
3. **Soft fill:** a low `HemisphereLight` (warm ceiling, darker floor) so moldings and corners never go black; remove or lower the old `AmbientLight`.
4. **Picture lights:** for each hung painting, a small brass picture light (bar + arm) centered above the frame, its width ~60% of the painting width. Use one `InstancedMesh` for all fixtures (brass `MeshStandardMaterial`, metalness ~1, roughness ~0.3).
5. **Light pools (fake, cheap):** a soft radial glow on the wall above and around each painting, from one shared procedural `CanvasTexture`, additive blending, slightly in front of the wall face, sized from the painting. One `InstancedMesh` (or one merged mesh) for all pools. No real spotlight per painting.
6. Placement data comes from the paintings: build fixtures and pools from each painting's slot and final size. **Wiring rule:** until SPEC-08c is merged, use the slot's max size; after it merges, rebase and hook into the painting's final size (SPEC-08c exposes it).
7. Tone mapping and environment from SPEC-08a stay; tune exposure together with the new lights. Artworks stay `toneMapped: false`.

## Acceptance criteria
- AC1 — `npm test` green; any new math (fixture/pool sizing from a painting rect) in core with tests.
- AC2 — 👤 No harsh hotspot on any ceiling; each room has an even, soft light from its laylight.
- AC3 — 👤 Every painting has a brass picture light and a soft glow above it; glows don't spill onto other paintings or the chair rail.
- AC4 — 👤 Map view: laylights fade with ceilings; fixtures and glows look right from above.
- AC5 — 👤 ≥ 50 fps with `?debug`; report draw calls and fps.
- AC6 — 👤 Artworks keep their true colours.

## Files touched
New: `scripts/gallery/shell/lighting.js`, optional `scripts/gallery/core/picture-lights.js` + test. Modified: `scripts/gallery/shell/scene.js` (lights), `scripts/gallery/shell/rooms.js` (laylight panels in ceilings, fade), `scripts/gallery/shell/app.js` (wiring only, after SPEC-08c merges).

## Out of scope
Frames (SPEC-08c), shadows, post-processing, per-era light colour (later idea).
