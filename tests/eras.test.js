// SPEC-01 behavior 1: ERAS must reproduce v1's CENTURIES (ADR-007), except that
// `dates` labels are corrected to match startYear / endYear (BUG-02).
import { test } from "node:test";
import assert from "node:assert/strict";
import { ERAS } from "../scripts/gallery/core/eras.js";

const v1Url = (gte, lte) =>
  "https://api.artic.edu/api/v1/artworks/search?params=%7B%22query%22%3A%7B%22range%22%3A%7B%22date_start%22%3A%7B%22gte%22%3A" +
  gte + "%2C%22lte%22%3A" + lte + "%7D%7D%7D%7D&fields=id,title,date_start,artist_title,image_id&limit=20";

// Values from `git show v1.0-2d-timeline:scripts/artTimeline.js` (CENTURIES), with `dates`
// corrected to match startYear / endYear (BUG-02). Labels, years and URLs are v1's.
const V1_CENTURIES = [
  { label: "Renaissance", dates: "1400 - 1499", startYear: 1400, endYear: 1499, url: v1Url(1400, 1499) },
  { label: "Baroque", dates: "1600 - 1699", startYear: 1600, endYear: 1699, url: v1Url(1600, 1699) },
  { label: "Rococo", dates: "1700 - 1799", startYear: 1700, endYear: 1799, url: v1Url(1700, 1799) },
  { label: "Romanticism", dates: "1800 - 1849", startYear: 1800, endYear: 1849, url: v1Url(1800, 1849) },
  { label: "Impressionism", dates: "1860 - 1900", startYear: 1860, endYear: 1900, url: v1Url(1860, 1900) },
];

test("ERAS has v1's five eras with identical values plus an id", () => {
  assert.equal(ERAS.length, 5);
  ERAS.forEach((era, i) => {
    const { id, ...rest } = era;
    assert.deepEqual(rest, V1_CENTURIES[i]);
    assert.equal(id, V1_CENTURIES[i].label.toLowerCase());
  });
});

test("each era's dates label matches its startYear and endYear (BUG-02)", () => {
  ERAS.forEach((era) => {
    assert.equal(era.dates, `${era.startYear} - ${era.endYear}`, era.label);
  });
});

test("ERAS first URL matches v1's literal string", () => {
  assert.equal(
    ERAS[0].url,
    "https://api.artic.edu/api/v1/artworks/search?params=%7B%22query%22%3A%7B%22range%22%3A%7B%22date_start%22%3A%7B%22gte%22%3A1400%2C%22lte%22%3A1499%7D%7D%7D%7D&fields=id,title,date_start,artist_title,image_id&limit=20"
  );
});

test("ERAS ids are unique and eras are in chronological order", () => {
  assert.equal(new Set(ERAS.map((e) => e.id)).size, ERAS.length);
  for (let i = 1; i < ERAS.length; i++) {
    assert.ok(ERAS[i].startYear > ERAS[i - 1].startYear);
  }
});

test("ERAS is frozen", () => {
  assert.ok(Object.isFrozen(ERAS));
  ERAS.forEach((era) => assert.ok(Object.isFrozen(era)));
});
