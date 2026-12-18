// All network access to the Art Institute of Chicago API (CLAUDE.md rule 3).
// Detail and image URLs are v1's (ADR-007); the search URL is built in eras.js (SPEC-13).
// fetch is injected so tests can mock it.

import { plainText, selectArtworks } from "./artwork-selection.js";
import { eraPageUrl } from "./eras.js";
import { nationalityLine } from "./rehang.js";

const IIIF_BASE = "https://www.artic.edu/iiif/2";
const API_BASE = "https://api.artic.edu/api/v1";
const DETAIL_FIELDS = "id,title,date_start,artist_title,artist_id,image_id,medium_display,place_of_origin";
const DEFAULT_IMAGE_SIZE = "400,";
const DEFAULT_MAX_ARTWORKS = 20;
const UNKNOWN_TITLE = "Untitled";
const UNKNOWN_ARTIST = "Unknown artist";
const UNKNOWN_DATE = "Date unknown";
const UNKNOWN_DETAIL = "Unknown";

/** @typedef {{id:number,title:string,artist:string,date:string,imageId:string,artworkType:string,isBoosted:boolean,description:string}} Artwork */
/** @typedef {{title:string,artist:string,date:string,medium:string,origin:string}} ArtworkDetail */

/**
 * IIIF image URL, identical to v1's `IIIF()` helper.
 * @param {string} imageId AIC `image_id`.
 * @param {string} [size="400,"] IIIF size parameter, e.g. "400," or "843,".
 * @returns {string} Image URL.
 */
export function iiifUrl(imageId, size = DEFAULT_IMAGE_SIZE) {
  return `${IIIF_BASE}/${imageId}/full/${size}/0/default.jpg`;
}

/**
 * v1's artwork detail request URL (same fields).
 * @param {number} id AIC artwork id; must be a positive integer.
 * @returns {string} Detail URL.
 * @throws {TypeError} If `id` is not a positive integer.
 */
export function detailUrl(id) {
  if (!Number.isInteger(id) || id <= 0) {
    throw new TypeError(`Invalid artwork id: ${String(id)}`);
  }
  return `${API_BASE}/artworks/${id}?fields=${DETAIL_FIELDS}`;
}

function textOr(value, fallback) {
  return value === null || value === undefined || value === "" ? fallback : String(value);
}

/**
 * Map a raw AIC search record to an Artwork.
 * @param {object|null|undefined} raw Search record with the fields listed in eras.js.
 * @returns {Artwork|null} `null` when there is no `image_id`.
 */
export function normalizeArtwork(raw) {
  if (!raw || !raw.image_id) return null;
  return {
    id: raw.id,
    title: textOr(raw.title, UNKNOWN_TITLE),
    artist: textOr(raw.artist_title, UNKNOWN_ARTIST),
    nationality: nationalityLine(raw.artist_display),
    date: textOr(raw.date_start, UNKNOWN_DATE),
    imageId: raw.image_id,
    artworkType: typeof raw.artwork_type_title === "string" ? raw.artwork_type_title : "",
    isBoosted: raw.is_boosted === true,
    description: plainText(raw.short_description),
  };
}

async function fetchJson(url, fetchFn) {
  const response = await fetchFn(url);
  if (!response.ok) throw new Error(`AIC request failed: ${response.status}`);
  return response.json();
}

/**
 * Run `load` once per key: the cache stores the in-flight promise so concurrent callers
 * share one request; a rejected promise is removed so the next call retries.
 */
function cachedRequest(cache, key, load) {
  if (cache.has(key)) return cache.get(key);
  const promise = load();
  cache.set(key, promise);
  promise.catch(() => {
    if (cache.get(key) === promise) cache.delete(key);
  });
  return promise;
}

/**
 * One page of an era's ranked list (SPEC-15 rehang), cached per era and page.
 * @param {{id:string,url:string}} era An entry of ERAS.
 * @param {{page?:number, fetchFn?:typeof fetch, cache?:Map<string, Promise<object>>, max?:number}} [options]
 * @returns {Promise<{artworks:Artwork[], totalPages:number}>}
 */
export function fetchEraPage(era, { page = 1, fetchFn = fetch, cache = new Map(), max = DEFAULT_MAX_ARTWORKS } = {}) {
  const key = page > 1 ? `${era.id}:${page}` : era.id;
  return cachedRequest(cache, key, async () => {
    const body = await fetchJson(eraPageUrl(era, page), fetchFn);
    const records = Array.isArray(body?.data) ? body.data : [];
    const totalPages = Number.isInteger(body?.pagination?.total_pages) ? body.pagination.total_pages : 1;
    return { artworks: selectArtworks(records.map(normalizeArtwork), max), totalPages };
  });
}

/**
 * Fetch an era's artworks with its search URL (one request per era id per session).
 * @param {{id:string,url:string}} era An entry of ERAS.
 * @param {object} [options]
 * @param {typeof fetch} [options.fetchFn=fetch] fetch implementation.
 * @param {Map<string, Promise<Artwork[]>>} [options.cache] Keyed by `era.id`; holds **promises**
 *   (in-flight or resolved). Failed requests are removed. Pass the same Map on every call
 *   to get session caching; the cached array was cut with the first call's `max`.
 * @param {number} [options.max=20] Maximum artworks returned.
 * @returns {Promise<Artwork[]>} The room's selection (see selectArtworks), at most `max`.
 * @throws {Error} "AIC request failed: <status>" on a non-2xx response.
 */
export async function fetchEraArtworks(era, options = {}) {
  return (await fetchEraPage(era, options)).artworks;
}

/**
 * Fetch one artwork's details with v1's detail request.
 * @param {number} id AIC artwork id (positive integer).
 * @param {object} [options]
 * @param {typeof fetch} [options.fetchFn=fetch] fetch implementation.
 * @param {Map<number, Promise<ArtworkDetail>>} [options.cache] Keyed by id; holds **promises**.
 *   Failed requests are removed. Pass the same Map on every call to get session caching.
 * @returns {Promise<ArtworkDetail>} Detail with "Unknown"-style defaults for missing fields.
 * @throws {TypeError} If `id` is not a positive integer.
 * @throws {Error} "AIC request failed: <status>" on non-2xx; "AIC response missing data" on a 2xx without data.
 */
export async function fetchArtworkDetail(id, { fetchFn = fetch, cache = new Map() } = {}) {
  const url = detailUrl(id);
  return cachedRequest(cache, id, async () => {
    const body = await fetchJson(url, fetchFn);
    const data = body?.data;
    if (!data) throw new Error("AIC response missing data");
    return {
      title: textOr(data.title, UNKNOWN_TITLE),
      artist: textOr(data.artist_title, UNKNOWN_ARTIST),
      date: textOr(data.date_start, UNKNOWN_DATE),
      medium: textOr(data.medium_display, UNKNOWN_DETAIL),
      origin: textOr(data.place_of_origin, UNKNOWN_DETAIL),
    };
  });
}
