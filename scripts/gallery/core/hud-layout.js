// HUD rules (SPEC-12, FR-33 and owner fixes): when the visitor can walk or is asked to continue,
// and when a click may open a painting. The controls themselves are contextual hints (core/hints.js). Pure.

const ENTRY = {
  arrive: { walking: true, hint: false },
  lock: { walking: true, hint: false },
  unlock: { walking: false, hint: true },
  leaveMap: { walking: true, hint: false },
  // Owner: back from a painting (Esc or Back) the visitor walks on at once, with no
  // "Click to continue"; the first movement key or click captures the mouse again.
  leaveZoom: { walking: true, hint: false },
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
 * @param {"arrive"|"lock"|"unlock"|"leaveMap"|"leaveZoom"|"pause"} event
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
