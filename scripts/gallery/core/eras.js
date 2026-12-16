// Six continuous eras, 1400-1900 (SPEC-05b). Query shape is v1's (ADR-007).
// `dates` is derived from startYear / endYear (BUG-02).

/**
 * @typedef {object} Era
 * @property {string} id         Stable key (cache key, room id).
 * @property {string} label      Display name.
 * @property {string} dates      Display date range (v1 text).
 * @property {number} startYear  First year queried.
 * @property {number} endYear    Last year queried.
 * @property {string} description One-line summary shown on the map.
 * @property {string} url        AIC search URL (limit=20).
 */

const SEARCH_BASE = "https://api.artic.edu/api/v1/artworks/search?params=";
const SEARCH_FIELDS = "&fields=id,title,date_start,artist_title,image_id,artwork_type_title,dimensions_detail&limit=20";

/**
 * Build the AIC search URL for artworks whose date_start falls in a year range.
 * @param {number} startYear First year (inclusive).
 * @param {number} endYear Last year (inclusive).
 * @returns {string} Search URL, same shape as v1's.
 */
export function eraSearchUrl(startYear, endYear) {
  const params = { query: { range: { date_start: { gte: startYear, lte: endYear } } } };
  return SEARCH_BASE + encodeURIComponent(JSON.stringify(params)) + SEARCH_FIELDS;
}

/** @param {string} id @param {string} label @param {number} startYear @param {number} endYear @param {string} description @returns {Readonly<Era>} */
function makeEra(id, label, startYear, endYear, description) {
  return Object.freeze({
    id,
    label,
    dates: `${startYear} - ${endYear}`,
    startYear,
    endYear,
    description,
    url: eraSearchUrl(startYear, endYear)
  });
}

/** @type {ReadonlyArray<Readonly<Era>>} The six eras in chronological (room) order. */
export const ERAS = Object.freeze([
  makeEra("early-renaissance", "Early Renaissance", 1400, 1499, "Artists rediscover perspective and the human figure, mostly in religious works."),
  makeEra("high-renaissance", "High Renaissance", 1500, 1599, "The age of Leonardo, Raphael and Titian, followed by Mannerism's elongated, expressive figures."),
  makeEra("baroque", "Baroque", 1600, 1699, "Dramatic contrasts of light and shadow, movement and emotion."),
  makeEra("rococo", "Rococo", 1700, 1799, "Light, playful and ornate, with soft pastels and scenes of leisure."),
  makeEra("romanticism", "Romanticism", 1800, 1859, "Emotion, nature and the sublime, moving toward Realism by the 1850s."),
  makeEra("impressionism", "Impressionism", 1860, 1900, "Painting light and everyday modern life in quick, visible brushstrokes.")
]);
