// Camera mode (SPEC-17, ADR-016): the film roll's rules and file names. Pure; the photos
// themselves live in IndexedDB (shell/camera.js).

/** Exposures on a roll. */
export const ROLL_SIZE = 10;
/** IndexedDB database and store; bump the version if the stored shape changes. */
export const ROLL_DB = Object.freeze({ name: "reverie-film-roll", version: 1, store: "photos" });

/**
 * Whether another photo fits on the roll.
 * @param {number} count Photos on the roll.
 * @returns {boolean}
 */
export function canShoot(count) {
  return count < ROLL_SIZE;
}

/**
 * The viewfinder counter: exposures used, like a film camera.
 * @param {number} count
 * @returns {string} e.g. "7 / 10", or "Roll full".
 */
export function counterText(count) {
  return canShoot(count) ? `${count} / ${ROLL_SIZE}` : "Roll full";
}

/**
 * The download name of a photo.
 * @param {string} eraLabel e.g. "High Renaissance".
 * @param {Date} takenAt
 * @param {number} number 1-based position on the roll.
 * @returns {string} e.g. "Reverie-High-Renaissance-2026-12-18-3.jpg"; letters, digits and hyphens only.
 */
export function photoFileName(eraLabel, takenAt, number) {
  const era = eraLabel.normalize("NFKD").replace(/[\u0300-\u036f]/g, "").replace(/[^A-Za-z0-9]+/g, "-").replace(/^-+|-+$/g, "") || "Gallery";
  const pad = (n) => String(n).padStart(2, "0");
  const date = `${takenAt.getFullYear()}-${pad(takenAt.getMonth() + 1)}-${pad(takenAt.getDate())}`;
  return `Reverie-${era}-${date}-${number}.jpg`;
}

/** What the photo viewer is called (its accessible name and the button's label). */
export const ROLL_TITLE = "Camera Roll";

/**
 * The lightbox's next or previous photo, wrapping at both ends.
 * @param {number} index Current photo.
 * @param {number} delta +1 next, -1 previous.
 * @param {number} count Photos on the roll.
 * @returns {number} The new index, or -1 when the roll is empty.
 */
export function stepIndex(index, delta, count) {
  if (count <= 0) return -1;
  return (((index + delta) % count) + count) % count;
}

/**
 * Which photo the lightbox shows after the one at `index` is deleted.
 * @param {number} index The deleted photo's position.
 * @param {number} remaining Photos left on the roll.
 * @returns {number} The photo that slid into its place, the new last one, or -1 to close.
 */
export function indexAfterDelete(index, remaining) {
  if (remaining <= 0) return -1;
  return Math.min(index, remaining - 1);
}

/** The photo viewer's controls fade after this long without the mouse moving or a key (owner). */
export const QUIET_AFTER_MS = 2500;
/** A wheel or trackpad swipe steps one photo once it has travelled this far (pixels). */
export const WHEEL_STEP_DISTANCE = 60;

/**
 * Turn wheel / trackpad movement into single photo steps. Travel builds up in one direction; a
 * change of direction starts over; a step resets it.
 * @param {{travel:number}} state
 * @param {number} delta The event's dominant delta (deltaX, or deltaY for a plain wheel).
 * @returns {{step:-1|0|1, state:{travel:number}}}
 */
export function wheelStep(state, delta) {
  const travel = Math.sign(delta) === Math.sign(state.travel) ? state.travel + delta : delta;
  if (Math.abs(travel) < WHEEL_STEP_DISTANCE) return { step: 0, state: { travel } };
  return { step: travel > 0 ? 1 : -1, state: { travel: 0 } };
}
