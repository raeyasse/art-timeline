// Contextual hints (owner revision of SPEC-12): instead of a controls bar, one short line at the
// moment it's useful — how to walk on arrival, how to look closer when a painting is first in
// sight, the map on reaching another room. One at a time, each once per visit. Pure.

/** The hints, in the order a visitor usually meets them. */
export const HINTS = Object.freeze({
  walk: Object.freeze({ key: "WASD", text: "to walk" }),
  inspect: Object.freeze({ key: "CLICK", text: "to look closer" }),
  map: Object.freeze({ key: "M", text: "for the map" }),
  sit: Object.freeze({ key: "CLICK", text: "to sit" }),
});

/** How long a hint stays if its action isn't done. */
export const HINT_SHOW_MS = 6000;
/** Shortest time a hint stays up, even if its action is done at once (no abrupt vanishing). */
export const HINT_MIN_MS = 2500;
/** Fade out, then in, when one hint gives way to the next (matches styles/gallery.css). */
export const HINT_FADE_MS = 700;
/** The controls list (H) fades by itself after this long (owner). */
export const CONTROLS_SHOW_MS = 8000;

/**
 * How long to wait before an action may end the hint on screen.
 * @param {number} visibleForMs How long the hint has been showing.
 * @returns {number} Milliseconds, 0 when it may go now.
 */
export function doneDelay(visibleForMs) {
  return Math.max(0, HINT_MIN_MS - visibleForMs);
}

/** Event that brings up a hint, and event that means its action has been done. */
const TRIGGERS = { arrive: "walk", paintingInSight: "inspect", roomChanged: "map", benchInSight: "sit" };
const DONE = { moved: "walk", zoomed: "inspect", mapOpened: "map", sat: "sit" };

/**
 * Before arrival: nothing shown, nothing done.
 * @returns {{current:string|null, queue:string[], shown:string[], done:string[]}}
 */
export function initialHints() {
  return { current: null, queue: [], shown: [], done: [] };
}

/** The next waiting hint that still matters, or null. */
function advance(state) {
  const queue = state.queue.filter((id) => !state.done.includes(id));
  const current = queue.shift() ?? null;
  return { ...state, current, queue, shown: current ? [...state.shown, current] : state.shown };
}

/**
 * Next hint state.
 * @param {{current:string|null, queue:string[], shown:string[], done:string[]}} state
 * @param {"arrive"|"moved"|"paintingInSight"|"zoomed"|"roomChanged"|"mapOpened"|"benchInSight"|"sat"|"expire"} event
 *   `expire`: the current hint's time is up.
 * @returns {{current:string|null, queue:string[], shown:string[], done:string[]}}
 */
export function nextHints(state, event) {
  if (event === "expire") return advance({ ...state, current: null });
  if (DONE[event]) {
    const id = DONE[event];
    const done = state.done.includes(id) ? state.done : [...state.done, id];
    if (state.current === id) return advance({ ...state, current: null, done });
    return { ...state, done };
  }
  const id = TRIGGERS[event];
  if (!id || state.shown.includes(id) || state.done.includes(id) || state.queue.includes(id)) return state;
  if (state.current === null) return { ...state, current: id, shown: [...state.shown, id] };
  return { ...state, queue: [...state.queue, id] };
}
