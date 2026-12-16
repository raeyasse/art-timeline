// Controls strip rules (SPEC-12, FR-33): which form of the strip fits between the corner map
// and the room chip, and when it is tucked away. Pure: numbers and objects in, out.

/** Pixels between the HUD and the window edge (matches styles/gallery.css). */
export const HUD_MARGIN = 16;
/** Smallest gap kept between the strip and its neighbours, in pixels. */
export const HUD_GAP = 16;
/** Time spent looking around after which the strip tucks away without a move. */
export const TUCK_DELAY_MS = 8000;

/**
 * Pick the widest form of the centred strip that clears both neighbours.
 * @param {{windowWidth:number, leftWidth:number, rightWidth:number, fullWidth:number,
 *   iconsWidth:number}} widths Pixels: the window, the corner map, the chips column, and the
 *   open strip with words and without.
 * @returns {"full"|"icons"|"button"} `"button"`: only the keyboard icon fits.
 */
export function stripLayout({ windowWidth, leftWidth, rightWidth, fullWidth, iconsWidth }) {
  const available = windowWidth - 2 * (HUD_MARGIN + Math.max(leftWidth, rightWidth) + HUD_GAP);
  if (fullWidth <= available) return "full";
  return iconsWidth <= available ? "icons" : "button";
}

/**
 * True once the visitor has moved, or has been looking around long enough.
 * @param {{moved:boolean, lockedMs:number}} progress
 * @returns {boolean}
 */
export function shouldTuck({ moved, lockedMs }) {
  return moved || lockedMs >= TUCK_DELAY_MS;
}

/**
 * Strip state on arrival: not tucked, and not held open by H, hover or focus.
 * @returns {{tucked:boolean, pinned:boolean, hovered:boolean, focused:boolean}}
 */
export function initialStrip() {
  return { tucked: false, pinned: false, hovered: false, focused: false };
}

/**
 * Whether the list of controls is showing.
 * @param {{tucked:boolean, pinned:boolean, hovered:boolean, focused:boolean}} state
 * @returns {boolean}
 */
export function isStripOpen({ tucked, pinned, hovered, focused }) {
  return !tucked || pinned || hovered || focused;
}

const CHANGES = {
  tuck: { tucked: true },
  hover: { hovered: true },
  unhover: { hovered: false },
  focus: { focused: true },
  blur: { focused: false },
  release: { hovered: false, focused: false },
};

/**
 * Next strip state. `"toggle"` (H or the button) closes an open strip and pins a closed one
 * open; `"release"` drops hover and focus (the pointer just locked).
 * @param {{tucked:boolean, pinned:boolean, hovered:boolean, focused:boolean}} state
 * @param {"tuck"|"hover"|"unhover"|"focus"|"blur"|"release"|"toggle"} event
 * @returns {{tucked:boolean, pinned:boolean, hovered:boolean, focused:boolean}} A new object.
 */
export function nextStrip(state, event) {
  if (event !== "toggle") return { ...state, ...CHANGES[event] };
  if (isStripOpen(state)) return { tucked: true, pinned: false, hovered: false, focused: false };
  return { ...state, pinned: true };
}
