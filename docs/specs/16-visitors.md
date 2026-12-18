# SPEC-16 — Visitors (low-poly NPCs)

- **Branch:** `feature/visitors` · **Lane:** Y · **Round:** 8 · **Wave:** 1 · **Model:** Opus
- **Requirements:** FR-38
- **Approval:** required (plan, then a first look before populating every room) · **Status:** draft

## Goal
The rooms feel empty. Add visitors who wander and admire the art: **refined low-poly** figures with Sims-like variety in the **gallery palette**, built in code (no model files), calm and never in the way. ADR-016.

## Look
- Faceted low-poly bodies (`flatShading`), **natural slender proportions** (no big heads), simple head with no face or minimal features; variety in hair shape, height, build, outfit (coat, dress, trousers, skirt).
- Palette only from the gallery: ivory, charcoal, stone, deep olive, oxblood, navy, camel, muted skin tones across a realistic range. Matte, no shine.
- Lit like the furniture: baked laylight value at their room plus the fill (they don't use live area lights).

## Behaviour
- **2–3 visitors per room, 12–18 in total.** Each belongs to a room and walks between **viewing spots** about 1.6–2.2 m in front of paintings (pure core: spots from `hangingSlots`), stops 6–20 s, small head turns, moves on. Occasionally sits on a bench where there is one (rooms 1, 3, 5), using the existing bench seat positions.
- Walking: ~0.9 m/s with procedural walk (leg and arm swing, gentle bob). Calm, never bouncy.
- **Never in the way:** they avoid the player (keep ≥ 1.2 m; slide around), avoid walls and benches (existing collision segments), never stand at the viewing spot of the painting the player is hovering or zoomed on (they leave it), and give way at doorways. The player can't walk through them (add moving circles to collision).
- They stay in their own room (no doorway crossing in this version).
- Hidden in the map view (fade with ceilings like furniture); visible but frozen while zoomed.

## Performance
- One shared set of part geometries; **instanced** per body part across all visitors (aim ≤ 12 extra draw calls). Rooms not visible from the player's room skip animation updates (they can still be drawn).
- M1 must stay at 60 fps (owner measures with ?debug).

## Acceptance criteria
- AC1 — npm test green. Tests first: viewing spots inside the room and clear of walls and benches; path step never enters collision; spot choice skips the player's painting; spacing between visitors; deterministic spawn with a seed.
- AC2 — 👤 First look: one room with visitors, owner approves the style and palette before the rest is populated (put this behind `?debug&visitors=one` or similar for the review build).
- AC3 — 👤 They never block the painting you are looking at and never trap you.
- AC4 — 👤 60 fps on the M1; draw calls reported.

## Files (Lane Y owns)
New `core/visitors.js` + test, new `shell/visitors.js`; `shell/app.js` (wiring only), `shell/controls.js` (dynamic collision circles only), `core/collision.js` + test (circles only, if needed).
