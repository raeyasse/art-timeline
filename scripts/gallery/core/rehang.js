// SPEC-15 (ADR-016): text for the reading card, and paging for the rehang control. R hangs the
// next page of an era's ranked list (highlights first); the page per era is remembered. Pure.

/** localStorage key holding {eraId: page}. */
export const REHANG_STORAGE_KEY = "reverie-rehang";

const isPage = (value) => Number.isInteger(value) && value >= 1;

/**
 * The muted line under the artist: the second line of AIC's artist_display, usually nationality
 * and life dates ("American, 1774–1825").
 * @param {string|null|undefined} artistDisplay
 * @returns {string} Empty when there is no second line.
 */
export function nationalityLine(artistDisplay) {
  if (typeof artistDisplay !== "string") return "";
  const lines = artistDisplay.split("\n").map((line) => line.trim());
  return lines[1] ?? "";
}

/**
 * The date as it follows the title on the card (", 1822"), or nothing for a placeholder.
 * @param {string} date Normalised date from aic-api.js.
 * @returns {string}
 */
export function titleDate(date) {
  return /^-?\d+$/.test(date) ? `, ${date}` : "";
}

/**
 * The page a rehang moves to.
 * @param {number} page Current page (1-based).
 * @param {number} totalPages Pages AIC reports for the era's query.
 * @returns {number} The next page, or 1 past the last.
 */
export function nextPage(page, totalPages) {
  return page < totalPages ? page + 1 : 1;
}

function readStore(stored) {
  try {
    const value = JSON.parse(stored);
    return value && typeof value === "object" && !Array.isArray(value) ? value : {};
  } catch {
    return {};
  }
}

/**
 * The remembered page of an era.
 * @param {string|null} stored The localStorage value.
 * @param {string} eraId
 * @returns {number} 1 when missing or invalid.
 */
export function pageFromStore(stored, eraId) {
  const page = readStore(stored)[eraId];
  return isPage(page) ? page : 1;
}

/**
 * The localStorage value after remembering one era's page; invalid entries are dropped.
 * @param {string|null} stored
 * @param {string} eraId
 * @param {number} page
 * @returns {string} JSON.
 */
export function storeWithPage(stored, eraId, page) {
  const pages = Object.fromEntries(Object.entries(readStore(stored)).filter(([, value]) => isPage(value)));
  pages[eraId] = page;
  return JSON.stringify(pages);
}
