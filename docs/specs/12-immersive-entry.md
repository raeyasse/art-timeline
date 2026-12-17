# SPEC-12 — Immersive entry and an icon controls strip

- **Branch:** `feature/immersive-entry` · **Lane:** T · **Round:** 5 · **Model:** Sonnet
- **Requirements:** FR-33
- **Depends on:** SPEC-10 merged first (Lane R owns `app.js`); can be built in parallel and rebased
- **Approval:** required
- **Status:** draft

## Goal
Owner feedback: the "Reverie" start card greets the visitor right after the landing page and breaks the mood. The visitor should be immersed straight away, with the controls available but out of the way, shown as icons instead of a line of text.

**Constraint:** browsers only allow mouse-look (pointer lock) after a click, so one click is still needed. It's made invisible, not removed.

## Behavior
1. **No start card:** remove the card, its title and its text line, on first entry and after Exit. The spawn point and starting view stay exactly as they are now.
2. **Click anywhere:** a click on the canvas starts mouse-look (same as the card's click today). Clicks on HUD controls (Exit, corner map, the controls strip) never start it.
3. **Arrival hint:** a faint one-line "Click to look around", low-centre near the crosshair, no panel behind it. After Esc or leaving zoom it reads "Click to continue" (as the resume hint does today). It hides while locked.
4. **Controls strip, top centre:** a small translucent pill on the same top line and margin as the corner map (top-left) and the room chip (top-right), so the three read as one HUD row. Icons, each with a short word: **W A S D** keycaps, *move*; a mouse, *look*; a mouse click, *inspect*; **M** keycap, *map*; **Esc** keycap, *release*. Keycaps are drawn in HTML/CSS (or inline SVG); no icon font or image downloads.
5. **Tuck away:** the strip is fully visible on arrival; after the visitor first moves (or after about 8 s while locked), it collapses in place to a small keyboard icon at top centre. Hovering or focusing the icon, or pressing **H**, expands it again; it collapses again when released (H toggles).
6. **Collision with other UI (pure rule in core, tested):** given the window width and the widths of the corner map and room chip, the strip must keep a minimum gap from both. If it doesn't fit, drop the words and show icons only; if it still doesn't fit, show only the keyboard icon. It never overlaps the corner map, room chip, Exit button, the wall-label card from SPEC-10, or the `?debug` stats panel.
7. **Hidden when not walking:** hide the strip and the hint in zoom and in the map view (those views have their own controls).
8. Accessibility: the strip is a labelled region (`aria-label="Controls"`), the keyboard icon is a button with an accessible name, H is announced in its title; visible focus ring; respects `prefers-reduced-motion` (no collapse animation).

## Acceptance criteria
- AC1 — `npm test` green. Core tests first: layout rule (full, icons only, icon only) for window widths from 1024 to 2560 px; minimum gaps to map and chip; collapse trigger (first move or timeout).
- AC2 — 👤 Arriving from the landing page: no card, same spawn and view as before, a faint hint, the strip at top centre.
- AC3 — 👤 One click anywhere starts mouse-look; clicking Exit or the strip doesn't.
- AC4 — 👤 The strip collapses after you start moving; H or hovering brings it back.
- AC5 — 👤 At a narrow window, nothing overlaps at the top; strip hidden in zoom and map view.
- AC6 — 👤 Keyboard-only: the icon is reachable with Tab and expands the strip.

## Files touched (Lane T owns)
New: `scripts/gallery/core/hud-layout.js` + test. Modified: `scripts/gallery/shell/hud.js`, `styles/gallery.css`, `scripts/gallery/shell/app.js` (wiring only, after Lane R is merged and rebased). Stop and report if you need any other file.

## Out of scope
Changing the spawn point or starting view, the landing page, touch controls, tutorials.

## Revision (owner, after merge)
- No keyboard icon: the controls show on arrival, fade out fully after the first move (or 8 s), and only H brings them back (PR #41).
- Walking works on arrival and after the map view without a click; mouse lock is attempted on entry and when the map closes; "Click to continue · H for controls" appears only after Esc. An unlocked click never opens a painting (PR #41; also touched controls.js, map-view.js and zoom.js with owner approval).
- Look: one-line glass bar matching the room chip, gold key letters (no keycaps), Jost words: WASD move · M map · ESC release · H hide · CLICK inspect (PR #42).
