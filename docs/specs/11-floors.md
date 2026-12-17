# SPEC-11 — Floors, frieze inscriptions and overdoor cornices

- **Branch:** `feature/floors` · **Lane:** S · **Round:** 5 · **Model:** Opus
- **Requirements:** FR-31, FR-32
- **Depends on:** round 4 merged (it is); runs in parallel with SPEC-10
- **Approval:** required
- **Status:** draft

## Goal
Owner choice (option B): replace the herringbone everywhere with a floor hierarchy. The three large rooms (indices **1, 3, 5**, the ones with bench and rug) get **Versailles panel parquet**; the three smaller rooms (**0, 2, 4**) get **plain oak planks**. Same symmetric pattern as the furniture. Also fixes the white haze where the laylight reflects off the floor. Second part (owner feedback): the black era plaques over the doorways look out of place; replace them with gilt lettering inscribed in the frieze, and give every doorway an overdoor cornice.

## Behavior
1. **Versailles panels:** large square panels (about 1.0–1.1 m) with the classic woven lattice: a square frame, diagonal straps crossing in the centre and small woven squares, plus the straight boards that separate panels. Warm natural oak, slight per-board tone variation. Procedural canvas texture, tiling seamlessly; panels aligned to the room's walls and centred on the room so the rug sits centred on the pattern.
2. **Oak planks:** long boards, about 14 cm wide, random lengths, staggered joints (no repeating ladder pattern), subtle grain and tone variation, thin dark seams. Boards run along each room's longer side. Procedural canvas texture.
3. **Per-room floors:** split the single floor mesh into the two floor types (two merged meshes or one mesh with two groups). Pattern layout (panel size, offsets, board directions, which room gets which) is pure core with tests.
4. **Less gloss:** raise floor roughness (start around 0.7, from 0.45) so the laylight no longer leaves a white haze; keep a soft sheen. Remove the herringbone texture and its code if unused (nothing unused left).
5. Doorways keep the stone thresholds, which hide the change of floor. Rugs keep sitting flush (no z-fighting).
6. Texture budget: at most 2 floor textures in total (NFR-3).

### Doorways
7. **Frieze inscription (replaces the black plaques):** remove the plaques. Above both sides of every doorway, the name of the room the doorway leads to (unchanged meaning) is set **in the frieze band (3.67–4.30 m)**, centred on the doorway: era name in **gilt Cormorant Garamond capitals**, wide letter-spacing, letters about 18–20 cm tall; the years below in small gilt Jost. No background panel: transparent lettering on the frieze, slightly in front of it.
   - Gilt look: lit `MeshStandardMaterial` (gold colour matching the frames, metallic, moderately rough) with the letters as an alpha map, so it catches the light like the frames. Not `MeshBasicMaterial`.
   - Readability on ivory: a thin darker inner shadow on each letter (painted into the texture) so it reads as carved and gilded; check legibility from across the room.
   - Text width: the longest name ("HIGH RENAISSANCE", "EARLY RENAISSANCE") must fit within the doorway casing's width plus a margin, or scale the letters down evenly; never touch a picture light or a corner.
   - Ceilings fading in map view is unaffected; inscriptions stay hidden from above as the plaques were (or fade with ceilings, whichever the current labels do).
8. **Overdoor cornice:** above each doorway casing, a flat **frieze board** capped by a small **crown cornice** that projects about 6–8 cm and runs slightly wider than the casing on both sides, on both faces of the wall. Height from the top of the casing up to about 3.4 m, below the wall architrave (3.55 m). Profile is pure data in `core/millwork.js` like the other mouldings, swept and merged per room with the trim, with the same baked contact shading.

## Acceptance criteria
- AC1 — `npm test` green. Core tests first: rooms 1, 3, 5 → Versailles, 0, 2, 4 → planks; Versailles centred on each large room; plank direction follows each room's longer side; plank lengths vary and joints don't line up on neighbouring rows; the old herringbone function removed or still used.
- AC2 — 👤 Large rooms read as palatial and calm, small rooms as quiet; no visible tiling repeats at normal walking distance.
- AC3 — 👤 No white haze on the floor; the rug and bench sit cleanly on the Versailles pattern.
- AC4 — 👤 Doorways: the change of floor sits on the stone threshold, no gaps or flicker.
- AC5 — 👤 No black plaques; each doorway shows its room name in gilt in the frieze, readable from mid-room, matching the frames.
- AC6 — 👤 Every doorway has the overdoor cornice on both faces; no gap with the casing, no clash with the architrave.
- AC7 — 👤 ≥ 50 fps with `?debug`; report draw calls.
- AC1 also covers: inscription rect inside the frieze band and centred on the doorway; longest name fits; overdoor profile top below 3.55 m and wider than the casing.

## Files touched (Lane S owns)
New: `scripts/gallery/core/floors.js` + test. Modified: `scripts/gallery/shell/textures.js`, `scripts/gallery/shell/rooms.js` (floor meshes and materials, era labels), `scripts/gallery/shell/millwork.js` (floor geometry, overdoor cornice), `scripts/gallery/core/millwork.js` + test (overdoor profile; remove `parquetPlanks` if unused). Stop and report if you need any other file.

## Out of scope
Wall labels and zoom (SPEC-10), rugs and furniture, stone floors, pediments or carved ornament on the overdoors.

## Revision (owner, after merge)
Versailles parquet in all six rooms; the oak planks were removed (PR #38).
