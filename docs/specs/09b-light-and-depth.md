# SPEC-09b — Warm picture light, neutral room light, wall depth

- **Branch:** `feature/light-depth` · **Lane:** P · **Round:** 4 · **Wave:** 1 · **Model:** Opus
- **Requirements:** FR-23 (revised), FR-27
- **Depends on:** round 3 merged (it is); runs in parallel with SPEC-09a and SPEC-09c
- **Approval:** required
- **Status:** draft

## Goal
Owner feedback on the live site: the light is harsh and bunched in one bright spot above each painting, the spots look cold on dark walls, and the wainscot and frieze are a flat white block with no definition. Make the room feel warm and cosy without looking fake.

**Lighting principle (owner decision):** room light stays **neutral**, as in real museums; warmth comes from **contrast**: warm picture light on the art in a calmer, slightly dimmer room, plus the warm materials (brass, gilt, parquet, rugs).

## Diagnosis (current main)
- `shell/lighting.js` glow: a round radial spot centred on the frame's **top edge**, `AdditiveBlending`, opacity 0.3, colour 50% tinted with the wall colour (`POOL_WALL_TINT`). Half of it lights bare wall *above* the fixture, and on blue walls it turns blue-white.
- `shell/scene.js`: `EXPOSURE = 1.5` clips the ivory trim to white.
- `core/era-style.js`: trim `#ece3d0` and panel `#e4dac4` are almost the same value; nothing darkens recesses, so the panel mouldings disappear.
- `core/millwork.js`: the picture rail is a 5 cm half-round projecting ~2 cm, the same colour as the frieze, so the frieze meets the wall with no line.
- The temporary `?lights=soft` path from SPEC-08b is still in `lighting.js`.

## Behavior
1. **Clean-up first:** remove `?lights=soft` and its fallback code (owner chose the laylights). Separate commit.
2. **Room light, neutral and calmer:** keep the laylight colour near-neutral (current `#fff1dc` or slightly cooler; never amber). Lower `EXPOSURE` from 1.5 to about **1.1** and retune laylight and fill intensity so the room is a little dimmer than today but no corner goes black. Fill stays a warm-neutral hemisphere.
3. **Picture light, warm and falling down:** replace the round glow with a **downward fan**:
   - It starts at the brass fixture and nothing lights above it.
   - On the wall it spreads a little wider than the frame (about +0.15 m each side) and fades by roughly the lower third of the painting, with a soft, wide falloff (no visible edge, no hotspot).
   - Colour: warm amber (~2700K look, starting point `#ffcf8a`), **no wall tint**; peak opacity about 0.12–0.15 (tune by eye).
   - **Canvas and frame wash:** a second, very faint warm gradient (≤ 10% peak) in front of the frame's top part, so the painting and gilt read as lit by the fixture. It must not catch raycasts (picking, hover outline) and must stay below 10% so colours stay true.
   - Sizes come from each painting's final outer rect (`onSized`/`getPlacement` from SPEC-08c), so they follow SPEC-09c's new sizes automatically. One `InstancedMesh` per decal kind, shared textures.
4. **Wainscot definition:** warm ivory trim, a **darker** panel field and a slightly warmer frieze so the parts separate (starting points: trim `#e6dcc6`, panel `#cfc3aa`, frieze `#ebe0c9`; tune against the lower exposure).
5. **Baked contact shadows (no post-processing, no real-time shadows):** soft darkening where surfaces meet: inside the wainscot panel recesses, under the chair rail, above the baseboard, under the crown, and under the architrave (item 6). Approach is your choice in the plan: per-profile-point occlusion stored as vertex colours on the merged millwork, and/or one shared gradient texture on thin strips with multiply blending. Keep the per-room merge.
6. **Architrave (classical entablature):** upgrade the picture-rail profile into an architrave: about **12 cm** tall, a stepped fillet + ogee + flat face, projecting about **4 cm**. Keep its **bottom at 3.55 m** and grow it upward (the brass fixtures sit just below 3.55 m). Result, top to bottom: crown (cornice), frieze, architrave, coloured wall, chair rail, wainscot, baseboard. `POOL_TOP_LIMIT` already derives from the profile; keep it that way.
7. Artworks stay `toneMapped: false`. Laylights, emissive panels and any new ceiling-level pieces keep fading with the ceilings in map view.

## Acceptance criteria
- AC1 — `npm test` green. Core tests: fan rect starts at the fixture and never extends above it; fan stays between chair rail and architrave and never reaches a neighbouring slot; wash peak ≤ 0.10; architrave bottom = 3.55 m, height ≈ 0.12 m, projection ≈ 0.04 m; occlusion values (if in core) are within [0, 1].
- AC2 — 👤 No bright spot above any painting; each painting looks lit from its fixture, light fading downward; warm on every wall colour (check the Prussian blue room).
- AC3 — 👤 Wainscot panels, chair rail, architrave and crown are clearly readable; trim is ivory, not pure white.
- AC4 — 👤 The room reads neutral and calm, the art reads warm. Artwork colours unchanged below the top third.
- AC5 — 👤 Map view: everything at ceiling height still fades; nothing new floats.
- AC6 — 👤 ≥ 50 fps with `?debug`; report draw calls before and after.

## Files touched (Lane P owns)
`scripts/gallery/shell/lighting.js`, `scripts/gallery/core/picture-lights.js` + test, `scripts/gallery/shell/scene.js` (exposure only), `scripts/gallery/core/era-style.js` + test (trim, panel, frieze colours only), `scripts/gallery/core/millwork.js` + test (profiles), `scripts/gallery/shell/millwork.js`, `scripts/gallery/shell/rooms.js` (materials, vertex colours). Stop and report if you need any other file.

## Out of scope
Frame drop shadows and hanging heights (SPEC-09c), furniture (SPEC-09a), SSAO or any post-processing, real-time shadow maps, per-era light colours.
