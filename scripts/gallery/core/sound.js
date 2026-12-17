// Ambient sound in the gallery: the landing page's audio element owns playback
// (scripts/landing.js); the gallery asks it to toggle and follows its state. Pure.

/** Key that turns the sound on or off inside the gallery. */
export const SOUND_KEY = "n";
/** Dispatched on document to ask scripts/landing.js to toggle the sound. */
export const SOUND_TOGGLE_EVENT = "sound:toggle";
/** Dispatched on document by scripts/landing.js after the sound changes. */
export const SOUND_CHANGE_EVENT = "sound:change";

/**
 * Whether the sound is on, from the page root's data-sound attribute (set by landing.js).
 * @param {string|undefined} value "on", "off" or unset (on).
 * @returns {boolean}
 */
export function isSoundOn(value) {
  return value !== "off";
}

/**
 * Accessible name of the sound button: what pressing it will do.
 * @param {boolean} on Whether the sound is on now.
 * @returns {string}
 */
export function soundLabel(on) {
  return on ? "Turn sound off (N)" : "Turn sound on (N)";
}
