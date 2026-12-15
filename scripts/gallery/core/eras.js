// v1's CENTURIES data from the v1.0-2d-timeline tag (ADR-007), plus an `id`.
// `dates` follows v1's format but is corrected to match startYear / endYear (BUG-02).

/**
 * @typedef {object} Era
 * @property {string} id         Stable key (cache key, room id).
 * @property {string} label      Display name.
 * @property {string} dates      Display date range (v1 text).
 * @property {number} startYear  First year queried.
 * @property {number} endYear    Last year queried.
 * @property {string} url        v1's fixed AIC search URL (limit=20).
 */

/** @type {ReadonlyArray<Readonly<Era>>} The five eras in chronological (room) order. */
export const ERAS = Object.freeze([
  {
    id: "renaissance",
    label: "Renaissance",
    dates: "1400 - 1499",
    startYear: 1400,
    endYear: 1499,
    url: "https://api.artic.edu/api/v1/artworks/search?params=%7B%22query%22%3A%7B%22range%22%3A%7B%22date_start%22%3A%7B%22gte%22%3A1400%2C%22lte%22%3A1499%7D%7D%7D%7D&fields=id,title,date_start,artist_title,image_id&limit=20"
  },
  {
    id: "baroque",
    label: "Baroque",
    dates: "1600 - 1699",
    startYear: 1600,
    endYear: 1699,
    url: "https://api.artic.edu/api/v1/artworks/search?params=%7B%22query%22%3A%7B%22range%22%3A%7B%22date_start%22%3A%7B%22gte%22%3A1600%2C%22lte%22%3A1699%7D%7D%7D%7D&fields=id,title,date_start,artist_title,image_id&limit=20"
  },
  {
    id: "rococo",
    label: "Rococo",
    dates: "1700 - 1799",
    startYear: 1700,
    endYear: 1799,
    url: "https://api.artic.edu/api/v1/artworks/search?params=%7B%22query%22%3A%7B%22range%22%3A%7B%22date_start%22%3A%7B%22gte%22%3A1700%2C%22lte%22%3A1799%7D%7D%7D%7D&fields=id,title,date_start,artist_title,image_id&limit=20"
  },
  {
    id: "romanticism",
    label: "Romanticism",
    dates: "1800 - 1849",
    startYear: 1800,
    endYear: 1849,
    url: "https://api.artic.edu/api/v1/artworks/search?params=%7B%22query%22%3A%7B%22range%22%3A%7B%22date_start%22%3A%7B%22gte%22%3A1800%2C%22lte%22%3A1849%7D%7D%7D%7D&fields=id,title,date_start,artist_title,image_id&limit=20"
  },
  {
    id: "impressionism",
    label: "Impressionism",
    dates: "1860 - 1900",
    startYear: 1860,
    endYear: 1900,
    url: "https://api.artic.edu/api/v1/artworks/search?params=%7B%22query%22%3A%7B%22range%22%3A%7B%22date_start%22%3A%7B%22gte%22%3A1860%2C%22lte%22%3A1900%7D%7D%7D%7D&fields=id,title,date_start,artist_title,image_id&limit=20"
  }
].map((era) => Object.freeze(era)));
