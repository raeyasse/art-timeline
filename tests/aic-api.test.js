// SPEC-01 AC1: API helpers reproduce v1's URLs; mapping, caching and errors. fetch is always mocked.
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  iiifUrl,
  detailUrl,
  normalizeArtwork,
  fetchEraArtworks,
  fetchEraPage,
  fetchArtworkDetail,
} from "../scripts/gallery/core/aic-api.js";

// v1's helpers, copied from `git show v1.0-2d-timeline:scripts/artTimeline.js`.
const V1_IIIF = (imageId, size = "400,") =>
  `https://www.artic.edu/iiif/2/${imageId}/full/${size}/0/default.jpg`;
const V1_DETAIL = (id) =>
  `https://api.artic.edu/api/v1/artworks/${id}?fields=id,title,date_start,artist_title,artist_id,image_id,medium_display,place_of_origin`;

const IMAGE_ID = "2d484387-2509-5e8e-2c43-22f9981972eb";
const ERA = { id: "baroque", url: "https://example.test/era-baroque" };

function jsonResponse(body, status = 200) {
  return { ok: status >= 200 && status < 300, status, json: async () => body };
}

function mockFetch(responses) {
  const calls = [];
  const queue = [...responses];
  const fn = async (url) => {
    calls.push(url);
    const next = queue.length > 1 ? queue.shift() : queue[0];
    return typeof next === "function" ? next() : next;
  };
  fn.calls = calls;
  return fn;
}

function rawArtwork(i, overrides = {}) {
  return {
    id: 1000 + i,
    title: `Work ${i}`,
    date_start: 1650,
    artist_title: `Artist ${i}`,
    image_id: `img-${i}`,
    artwork_type_title: "Painting",
    ...overrides,
  };
}

// iiifUrl / detailUrl

test("iiifUrl matches v1's IIIF() for default and explicit sizes", () => {
  assert.equal(iiifUrl(IMAGE_ID), V1_IIIF(IMAGE_ID));
  for (const size of ["400,", "600,", "800,", "843,"]) {
    assert.equal(iiifUrl(IMAGE_ID, size), V1_IIIF(IMAGE_ID, size));
  }
});

test("iiifUrl matches a literal v1 string", () => {
  assert.equal(
    iiifUrl(IMAGE_ID, "843,"),
    "https://www.artic.edu/iiif/2/2d484387-2509-5e8e-2c43-22f9981972eb/full/843,/0/default.jpg"
  );
});

test("detailUrl matches v1's detail request", () => {
  for (const id of [1, 27992, 111628]) {
    assert.equal(detailUrl(id), V1_DETAIL(id));
  }
  assert.equal(
    detailUrl(27992),
    "https://api.artic.edu/api/v1/artworks/27992?fields=id,title,date_start,artist_title,artist_id,image_id,medium_display,place_of_origin"
  );
});

test("detailUrl rejects ids that are not positive integers", () => {
  for (const bad of [0, -1, 1.5, NaN, Infinity, "27992", "../agents/1", null, undefined, {}]) {
    assert.throws(() => detailUrl(bad), TypeError, `expected TypeError for ${String(bad)}`);
  }
});

// normalizeArtwork

test("normalizeArtwork maps a full record", () => {
  assert.deepEqual(normalizeArtwork(rawArtwork(1)), {
    id: 1001,
    title: "Work 1",
    artist: "Artist 1",
    nationality: "",
    date: "1650",
    imageId: "img-1",
    artworkType: "Painting",
    isBoosted: false,
    description: "",
  });
});

test("normalizeArtwork keeps the highlight flag and strips markup from the description (SPEC-13)", () => {
  const result = normalizeArtwork(rawArtwork(1, { is_boosted: true, short_description: "A <em>bodegón</em> &amp; more." }));
  assert.equal(result.isBoosted, true);
  assert.equal(result.description, "A bodegón & more.");
  assert.equal(normalizeArtwork(rawArtwork(1, { short_description: null })).description, "");
});

test("fetchEraArtworks hangs highlighted paintings first and works on paper last (SPEC-13)", async () => {
  const data = [
    rawArtwork(1, { artwork_type_title: "Drawing and Watercolor", is_boosted: true }),
    rawArtwork(2),
    rawArtwork(3, { is_boosted: true }),
  ];
  const fetchFn = mockFetch([jsonResponse({ data })]);
  const result = await fetchEraArtworks(ERA, { fetchFn, cache: new Map(), max: 2 });
  assert.deepEqual(result.map((a) => a.id), [1003, 1002]);
});

test("normalizeArtwork keeps artwork_type_title and defaults it to an empty string", () => {
  assert.equal(normalizeArtwork(rawArtwork(1, { artwork_type_title: "Print" })).artworkType, "Print");
  assert.equal(normalizeArtwork(rawArtwork(1, { artwork_type_title: null })).artworkType, "");
  assert.equal(normalizeArtwork({ id: 7, image_id: "x" }).artworkType, "");
});

test("normalizeArtwork returns null without image_id", () => {
  assert.equal(normalizeArtwork(rawArtwork(1, { image_id: null })), null);
  assert.equal(normalizeArtwork(rawArtwork(1, { image_id: "" })), null);
  const { image_id, ...noImage } = rawArtwork(1);
  assert.equal(normalizeArtwork(noImage), null);
  assert.equal(normalizeArtwork(null), null);
  assert.equal(normalizeArtwork(undefined), null);
});

test("normalizeArtwork fills defaults for missing artist, title and date", () => {
  const result = normalizeArtwork({ id: 7, image_id: "x" });
  assert.equal(result.artist, "Unknown artist");
  assert.equal(result.title, "Untitled");
  assert.equal(result.date, "Date unknown");
  assert.equal(normalizeArtwork(rawArtwork(1, { artist_title: null })).artist, "Unknown artist");
  assert.equal(normalizeArtwork(rawArtwork(1, { title: "" })).title, "Untitled");
  assert.equal(normalizeArtwork(rawArtwork(1, { date_start: null })).date, "Date unknown");
});

test("normalizeArtwork keeps date_start 0 and negative years", () => {
  assert.equal(normalizeArtwork(rawArtwork(1, { date_start: 0 })).date, "0");
  assert.equal(normalizeArtwork(rawArtwork(1, { date_start: -500 })).date, "-500");
});

// fetchEraArtworks

test("fetchEraArtworks requests era.url once and normalizes results", async () => {
  const fetchFn = mockFetch([jsonResponse({ data: [rawArtwork(1), rawArtwork(2)] })]);
  const result = await fetchEraArtworks(ERA, { fetchFn, cache: new Map() });
  assert.deepEqual(fetchFn.calls, [ERA.url]);
  assert.equal(result.length, 2);
  assert.equal(result[0].imageId, "img-1");
});

test("fetchEraArtworks drops artworks without image_id", async () => {
  const data = [rawArtwork(1), rawArtwork(2, { image_id: null }), rawArtwork(3)];
  const fetchFn = mockFetch([jsonResponse({ data })]);
  const result = await fetchEraArtworks(ERA, { fetchFn, cache: new Map() });
  assert.deepEqual(result.map((a) => a.id), [1001, 1003]);
});

test("fetchEraArtworks returns at most max artworks (default 20)", async () => {
  const data = Array.from({ length: 25 }, (_, i) => rawArtwork(i));
  const fetchFn = mockFetch([jsonResponse({ data })]);
  assert.equal((await fetchEraArtworks(ERA, { fetchFn, cache: new Map() })).length, 20);
  assert.equal((await fetchEraArtworks(ERA, { fetchFn, cache: new Map(), max: 5 })).length, 5);
});

test("fetchEraArtworks returns [] when data is missing", async () => {
  const fetchFn = mockFetch([jsonResponse({})]);
  assert.deepEqual(await fetchEraArtworks(ERA, { fetchFn, cache: new Map() }), []);
});

test("fetchEraArtworks cache prevents a second fetch", async () => {
  const fetchFn = mockFetch([jsonResponse({ data: [rawArtwork(1)] })]);
  const cache = new Map();
  const first = await fetchEraArtworks(ERA, { fetchFn, cache });
  const second = await fetchEraArtworks(ERA, { fetchFn, cache });
  assert.equal(fetchFn.calls.length, 1);
  assert.equal(second, first);
});

test("fetchEraArtworks shares one request between concurrent calls", async () => {
  const fetchFn = mockFetch([jsonResponse({ data: [rawArtwork(1)] })]);
  const cache = new Map();
  const [a, b] = await Promise.all([
    fetchEraArtworks(ERA, { fetchFn, cache }),
    fetchEraArtworks(ERA, { fetchFn, cache }),
  ]);
  assert.equal(fetchFn.calls.length, 1);
  assert.equal(a, b);
});

test("fetchEraArtworks caches per era id", async () => {
  const fetchFn = mockFetch([jsonResponse({ data: [rawArtwork(1)] })]);
  const cache = new Map();
  await fetchEraArtworks(ERA, { fetchFn, cache });
  await fetchEraArtworks({ id: "rococo", url: "https://example.test/era-rococo" }, { fetchFn, cache });
  assert.deepEqual(fetchFn.calls, [ERA.url, "https://example.test/era-rococo"]);
});

test("fetchEraArtworks throws on non-2xx and does not cache the failure", async () => {
  const fetchFn = mockFetch([jsonResponse({}, 503), jsonResponse({ data: [rawArtwork(1)] })]);
  const cache = new Map();
  await assert.rejects(fetchEraArtworks(ERA, { fetchFn, cache }), {
    message: "AIC request failed: 503",
  });
  const retry = await fetchEraArtworks(ERA, { fetchFn, cache });
  assert.equal(fetchFn.calls.length, 2);
  assert.equal(retry.length, 1);
});

test("fetchEraArtworks does not cache a network rejection", async () => {
  const fetchFn = mockFetch([
    () => Promise.reject(new TypeError("Failed to fetch")),
    jsonResponse({ data: [rawArtwork(1)] }),
  ]);
  const cache = new Map();
  await assert.rejects(fetchEraArtworks(ERA, { fetchFn, cache }), TypeError);
  assert.equal((await fetchEraArtworks(ERA, { fetchFn, cache })).length, 1);
  assert.equal(fetchFn.calls.length, 2);
});

// fetchArtworkDetail

const RAW_DETAIL = {
  id: 27992,
  title: "A Sunday on La Grande Jatte",
  date_start: 1884,
  artist_title: "Georges Seurat",
  artist_id: 40610,
  image_id: IMAGE_ID,
  medium_display: "Oil on canvas",
  place_of_origin: "France",
};

test("fetchArtworkDetail requests detailUrl(id) and maps fields", async () => {
  const fetchFn = mockFetch([jsonResponse({ data: RAW_DETAIL })]);
  const detail = await fetchArtworkDetail(27992, { fetchFn, cache: new Map() });
  assert.deepEqual(fetchFn.calls, [detailUrl(27992)]);
  assert.deepEqual(detail, {
    title: "A Sunday on La Grande Jatte",
    artist: "Georges Seurat",
    date: "1884",
    medium: "Oil on canvas",
    origin: "France",
  });
});

test("fetchArtworkDetail uses defaults for missing fields", async () => {
  const fetchFn = mockFetch([jsonResponse({ data: { id: 5 } })]);
  const detail = await fetchArtworkDetail(5, { fetchFn, cache: new Map() });
  assert.deepEqual(detail, {
    title: "Untitled",
    artist: "Unknown artist",
    date: "Date unknown",
    medium: "Unknown",
    origin: "Unknown",
  });
});

test("fetchArtworkDetail is cached by id", async () => {
  const fetchFn = mockFetch([jsonResponse({ data: RAW_DETAIL })]);
  const cache = new Map();
  const first = await fetchArtworkDetail(27992, { fetchFn, cache });
  const second = await fetchArtworkDetail(27992, { fetchFn, cache });
  assert.equal(fetchFn.calls.length, 1);
  assert.equal(second, first);
});

test("fetchArtworkDetail throws on non-2xx and does not cache the failure", async () => {
  const fetchFn = mockFetch([jsonResponse({}, 404), jsonResponse({ data: RAW_DETAIL })]);
  const cache = new Map();
  await assert.rejects(fetchArtworkDetail(27992, { fetchFn, cache }), {
    message: "AIC request failed: 404",
  });
  assert.equal((await fetchArtworkDetail(27992, { fetchFn, cache })).medium, "Oil on canvas");
  assert.equal(fetchFn.calls.length, 2);
});

test("fetchArtworkDetail throws on a 2xx without data and does not cache it", async () => {
  const fetchFn = mockFetch([jsonResponse({}), jsonResponse({ data: RAW_DETAIL })]);
  const cache = new Map();
  await assert.rejects(fetchArtworkDetail(27992, { fetchFn, cache }), {
    message: "AIC response missing data",
  });
  assert.equal((await fetchArtworkDetail(27992, { fetchFn, cache })).title, RAW_DETAIL.title);
});

test("fetchArtworkDetail rejects invalid ids without fetching", async () => {
  const fetchFn = mockFetch([jsonResponse({ data: RAW_DETAIL })]);
  await assert.rejects(fetchArtworkDetail("1/../x", { fetchFn, cache: new Map() }), TypeError);
  assert.equal(fetchFn.calls.length, 0);
});

// SPEC-15: nationality and pages for the rehang control

test("normalizeArtwork takes the nationality line from artist_display", () => {
  const result = normalizeArtwork(rawArtwork(1, { artist_display: "Artist 1\nDutch, 1606–1669" }));
  assert.equal(result.nationality, "Dutch, 1606–1669");
});

test("fetchEraPage asks for the page and reports the total pages", async () => {
  const urls = [];
  const fetchFn = async (url) => {
    urls.push(url);
    return jsonResponse({ data: [rawArtwork(1)], pagination: { total_pages: 7 } });
  };
  const cache = new Map();
  const first = await fetchEraPage(ERA, { fetchFn, cache });
  const third = await fetchEraPage(ERA, { fetchFn, cache, page: 3 });
  assert.equal(first.totalPages, 7);
  assert.equal(third.artworks.length, 1);
  assert.deepEqual(urls, [ERA.url, `${ERA.url}&page=3`]);
  await fetchEraPage(ERA, { fetchFn, cache, page: 3 });
  assert.equal(urls.length, 2, "pages are cached separately");
});

test("fetchEraPage treats a missing total as one page", async () => {
  const fetchFn = async () => jsonResponse({ data: [] });
  assert.equal((await fetchEraPage(ERA, { fetchFn, cache: new Map() })).totalPages, 1);
});
