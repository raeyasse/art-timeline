// Six continuous eras, 1400-1900 (SPEC-05b). Flat, public-domain works, highlights first
// (SPEC-13, ADR-014).
// `dates` is derived from startYear / endYear (BUG-02).

/**
 * @typedef {object} Era
 * @property {string} id         Stable key (cache key, room id).
 * @property {string} label      Display name.
 * @property {string} dates      Display date range (v1 text).
 * @property {number} startYear  First year queried.
 * @property {number} endYear    Last year queried.
 * @property {string} description One-line summary shown on the map.
 * @property {string} url        AIC search URL (limit=40).
 */

const SEARCH_BASE = "https://api.artic.edu/api/v1/artworks/search?params=";
const SEARCH_FIELDS =
  "&fields=id,title,date_start,artist_title,artist_display,image_id,artwork_type_title,is_boosted,short_description&limit=40";
/** AIC artwork type ids: Painting, Drawing and Watercolor. */
const FLAT_TYPE_IDS = Object.freeze([1, 14]);
/** AIC's highlighted works first, then its own relevance order. */
const SEARCH_SORT = Object.freeze([{ is_boosted: { order: "desc" } }, "_score"]);

/**
 * Build the AIC search URL for public-domain paintings, drawings and watercolours whose
 * date_start falls in a year range, highlighted works first.
 * @param {number} startYear First year (inclusive).
 * @param {number} endYear Last year (inclusive).
 * @returns {string} Search URL (v1's GET `params` form).
 */
export function eraSearchUrl(startYear, endYear) {
  const filter = [
    { range: { date_start: { gte: startYear, lte: endYear } } },
    { term: { is_public_domain: true } },
    { terms: { artwork_type_id: FLAT_TYPE_IDS } },
  ];
  const params = { query: { bool: { filter } }, sort: SEARCH_SORT };
  return SEARCH_BASE + encodeURIComponent(JSON.stringify(params)) + SEARCH_FIELDS;
}

/**
 * The search URL for one page of an era's ranked list (SPEC-15 rehang). Page 1 is era.url.
 * @param {{url:string}} era An entry of ERAS.
 * @param {number} page 1-based page.
 * @returns {string}
 */
export function eraPageUrl(era, page) {
  return page > 1 ? `${era.url}&page=${page}` : era.url;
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
