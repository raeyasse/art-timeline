# SPEC-08a — Architecture and materials (trim, millwork, era colours)

- **Branch:** `feature/architecture` · **Lane:** L · **Round:** 3 · **Wave:** 1 · **Model:** Opus
- **Requirements:** FR-22, FR-25, NFR-1
- **Depends on:** nothing (`v2.1-six-room-gallery` is the baseline)
- **Approval:** required
- **Status:** draft

## Goal
The rooms read as a classic, high-end picture gallery: deep era-coloured walls, ivory trim and millwork, herringbone parquet, and framed doorways. Lighting (SPEC-08b) and frames (SPEC-08c) build on this.

## Design (owner-approved defaults, ADR-011)

**Era styles** — pure data in a new `core/era-style.js` (tests: every era has a style; colours are valid hex; frame styles are known names). Values may be tuned later by the owner.

| Era | Wall colour | Frame style (used by SPEC-08c) |
|---|---|---|
| Early Renaissance | deep olive `#3f4632` | `gilt-classic` |
| High Renaissance | Prussian blue `#23324a` | `gilt-classic` |
| Baroque | oxblood `#5e1c20` | `gilt-ornate` |
| Rococo | dusty rose `#7a4a4e` | `gilt-ornate` |
| Romanticism | forest green `#233a2e` | `gilt-classic` |
| Impressionism | warm stone `#8c8576` | `slim` |

Shared: trim ivory `#ece3d0`, wainscot panel ivory `#e4dac4`, ceiling plaster `#efe8da`, threshold stone `#d9d3c7`.

**Millwork heights** (meters from floor; ceiling stays 4.5 m):

| Element | Height | Notes |
|---|---|---|
| Baseboard | 0 – 0.16 | stepped profile, ~0.02 m proud of the wall face |
| Wainscot + panels | 0 – 0.72 | ivory below the chair rail; raised rectangular panels ~1.1 m wide, spaced evenly per wall face |
| Chair rail | 0.72 – 0.78 | rounded profile, ~0.03 m proud |
| Wall colour | 0.78 – 3.55 | era colour above the chair rail |
| Picture rail | 3.55 – 3.60 | small rounded profile |
| Crown molding | 4.30 – 4.50 | cove profile, ~0.12 m deep at the top |

Paintings (center 1.6 m, max height 1.4 m plus frame) stay clear of the chair rail and the picture rail.

**Doorways:** an ivory casing (architrave) around each doorway on both sides, ~0.18 m wide, ~0.03 m proud; a stone threshold slab across the doorway floor.

**Floors:** herringbone oak parquet from a procedural `CanvasTexture` (no downloaded textures), repeated per room; satin finish.

**Ceilings:** plaster colour; keep `setCeilingOpacity` working (map view fades ceilings, and the crown molding with them).

## Behavior
1. Molding profiles (`Shape` cross-sections) live in `core/millwork.js` as pure point lists with tests (closed, sensible sizes). The shell turns them into geometry by extruding along each `wallFaces(i)` segment (`ExtrudeGeometry` or equivalent). Inside corners may overlap; ends at doorways are covered by the casings.
2. Per room, merge all trim of one material into one mesh (`three/addons/utils/BufferGeometryUtils.js` → `mergeGeometries`). Wainscot panels may be an `InstancedMesh`.
3. Materials move from Lambert to `MeshStandardMaterial` (walls roughness ~0.9; trim ~0.6; parquet ~0.45; stone ~0.5).
4. Renderer (`scene.js`): `toneMapping = ACESFilmicToneMapping` (or `AgXToneMapping` if it looks better), exposure tuned so walls aren't crushed; `scene.environment` from `RoomEnvironment` via `PMREMGenerator` (soft reflections, especially for gilt later), environment intensity low (~0.3–0.5).
5. **Artwork colours stay true:** painting planes keep `MeshBasicMaterial` and set `toneMapped: false`, so tone mapping never shifts the art. (One-line change in `paintings.js`, allowed in this lane.)
6. The current harsh lights stay for now (SPEC-08b replaces them); only adjust intensities if needed to judge the materials.
7. Collision, slots, picking, map view, HUD map: unchanged. Trim must not block picking (exclude it from `pickBlockers`, or include it only if it never sits in front of a painting).

## Acceptance criteria
- AC1 — `era-style.test.js`, `millwork.test.js`; `npm test` green; `purity.test.js` green.
- AC2 — 👤 Every room shows baseboard, wainscot with panels, chair rail, era wall colour, picture rail and crown molding; corners look clean from normal viewing distance.
- AC3 — 👤 Doorways have casings on both sides and a stone threshold; parquet reads as herringbone.
- AC4 — 👤 Artworks look exactly as colourful as before (no washed-out or darkened art).
- AC5 — 👤 ≥ 50 fps with `?debug`; report `renderer.info.render.calls` (draw calls) before and after in the report.
- AC6 — 👤 Map view: ceilings and crown fade together; labels unaffected.

## Files touched
New: `scripts/gallery/core/era-style.js`, `scripts/gallery/core/millwork.js`, `tests/era-style.test.js`, `tests/millwork.test.js`, `scripts/gallery/shell/millwork.js` (geometry builders), `scripts/gallery/shell/textures.js` (procedural parquet). Modified: `scripts/gallery/shell/rooms.js`, `scripts/gallery/shell/scene.js` (renderer settings, environment), `scripts/gallery/shell/paintings.js` (`toneMapped: false` only).

## Out of scope
New lights (SPEC-08b), frames and mats (SPEC-08c), benches/furniture, real-time shadows, post-processing.
