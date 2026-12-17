// HUD rules (SPEC-12, FR-33 and owner fixes): the controls bar's layout and visibility, when the
// visitor can walk or is asked to continue, and when a click may open a painting. Pure.

/** Pixels between the HUD and the window edge (matches styles/gallery.css). */
export const HUD_MARGIN = 16;
/** Smallest gap kept between the controls bar and its neighbours, in pixels. */
export const HUD_GAP = 16;
/** Time after arrival at which the controls fade away without a move. */
export const TUCK_DELAY_MS = 8000;

/**
 * Widest a centred bar can be while clearing both neighbours.
 * @param {{windowWidth:number, leftWidth:number, rightWidth:number}} widths Pixels: the window,
 *   the corner map and the chips column.
 * @returns {number} Pixels, never negative.
 */
export function availableWidth({ windowWidth, leftWidth, rightWidth }) {
  return Math.max(0, windowWidth - 2 * (HUD_MARGIN + Math.max(leftWidth, rightWidth) + HUD_GAP));
}

/**
 * The widest form of the controls bar that clears both neighbours.
 * @param {{windowWidth:number, leftWidth:number, rightWidth:number, fullWidth:number,
 *   keysWidth:number}} widths As for availableWidth, plus the bar on one line with words and
 *   with keys only.
 * @returns {"full"|"keys"|"stacked"} `"stacked"`: keys only, one above another.
 */
export function stripLayout({ fullWidth, keysWidth, ...widths }) {
  const available = availableWidth(widths);
  if (fullWidth <= available) return "full";
  return keysWidth <= available ? "keys" : "stacked";
}

/**
 * True once the visitor has moved, or the controls have been up long enough.
 * @param {{moved:boolean, elapsedMs:number}} progress
 * @returns {boolean}
 */
export function shouldTuck({ moved, elapsedMs }) {
  return moved || elapsedMs >= TUCK_DELAY_MS;
}

/**
 * Controls on arrival: visible, and still due to fade away by themselves.
 * @returns {{visible:boolean, auto:boolean}}
 */
export function initialStrip() {
  return { visible: true, auto: true };
}

/**
 * Next controls state. `"tuck"` (first move or timeout) only acts until it, or H, has happened
 * once; `"toggle"` is H; `"arrive"` starts over.
 * @param {{visible:boolean, auto:boolean}} state
 * @param {"arrive"|"tuck"|"toggle"} event
 * @returns {{visible:boolean, auto:boolean}}
 */
export function nextStrip(state, event) {
  if (event === "arrive") return initialStrip();
  if (event === "toggle") return { visible: !state.visible, auto: false };
  return state.auto ? { visible: false, auto: false } : state;
}

const ENTRY = {
  arrive: { walking: true, hint: false },
  lock: { walking: true, hint: false },
  unlock: { walking: false, hint: true },
  leaveMap: { walking: true, hint: false },
  pause: { walking: false, hint: false },
};

/**
 * Before the gallery is entered: not walking, no hint.
 * @returns {{walking:boolean, hint:boolean}}
 */
export function initialEntry() {
  return { ...ENTRY.pause };
}

/**
 * Whether WASD walks and "Click to continue" shows, after an event. Walking does not need the
 * pointer lock on arrival or after the map view; losing the lock otherwise (Esc) pauses it.
 * @param {{walking:boolean, hint:boolean}} state
 * @param {"arrive"|"lock"|"unlock"|"leaveMap"|"pause"} event
 * @returns {{walking:boolean, hint:boolean}}
 */
export function nextEntry(state, event) {
  return { ...(ENTRY[event] ?? state) };
}

/**
 * Whether a canvas click opens the hovered painting. An unlocked click only starts mouse-look.
 * @param {{locked:boolean, idle:boolean, hovering:boolean, inMapView:boolean}} click
 * @returns {boolean}
 */
export function canOpenPainting({ locked, idle, hovering, inMapView }) {
  return locked && idle && hovering && !inMapView;
}
