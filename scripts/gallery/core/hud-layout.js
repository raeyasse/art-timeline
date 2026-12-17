// HUD rules (SPEC-12, FR-33 and owner fixes): the controls bar's layout and visibility, when the
// visitor can walk or is asked to continue, and when a click may open a painting. Pure.

/** Smallest space kept between the controls bar and each side of the window, in pixels. */
export const SIDE_MARGIN = 48;
/** Time after arrival at which the controls fade away without a move. */
export const TUCK_DELAY_MS = 8000;

/**
 * Widest the controls bar can be. It sits centred under the crosshair, clear of the corner HUD,
 * so only the window's sides limit it.
 * @param {{windowWidth:number}} widths Pixels.
 * @returns {number} Pixels, never negative.
 */
export function availableWidth({ windowWidth }) {
  return Math.max(0, windowWidth - 2 * SIDE_MARGIN);
}

/**
 * The widest form of the controls bar that fits.
 * @param {{windowWidth:number, fullWidth:number, keysWidth:number}} widths Pixels: the window,
 *   and the bar on one line with words and with keys only.
 * @returns {"full"|"keys"|"stacked"} `"stacked"`: keys only, one above another.
 */
export function stripLayout({ windowWidth, fullWidth, keysWidth }) {
  const available = availableWidth({ windowWidth });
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
