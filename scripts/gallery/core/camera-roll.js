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
