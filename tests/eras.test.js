// SPEC-05b: six continuous eras (1400-1900) with descriptions; URLs built by eraSearchUrl.
import { test } from "node:test";
import assert from "node:assert/strict";
import { ERAS, eraSearchUrl } from "../scripts/gallery/core/eras.js";

const TABLE = [
  ["early-renaissance", "Early Renaissance", "1400 - 1499", 1400, 1499, "Artists rediscover perspective and the human figure, mostly in religious works."],
  ["high-renaissance", "High Renaissance", "1500 - 1599", 1500, 1599, "The age of Leonardo, Raphael and Titian, followed by Mannerism's elongated, expressive figures."],
  ["baroque", "Baroque", "1600 - 1699", 1600, 1699, "Dramatic contrasts of light and shadow, movement and emotion."],
  ["rococo", "Rococo", "1700 - 1799", 1700, 1799, "Light, playful and ornate, with soft pastels and scenes of leisure."],
  ["romanticism", "Romanticism", "1800 - 1859", 1800, 1859, "Emotion, nature and the sublime, moving toward Realism by the 1850s."],
  ["impressionism", "Impressionism", "1860 - 1900", 1860, 1900, "Painting light and everyday modern life in quick, visible brushstrokes."],
];

test("ERAS matches the owner-approved table exactly", () => {
  assert.equal(ERAS.length, 6);
  ERAS.forEach((era, i) => {
    const [id, label, dates, startYear, endYear, description] = TABLE[i];
    assert.deepEqual(
      { id, label, dates, startYear, endYear, description, url: eraSearchUrl(startYear, endYear) },
      { ...era }
    );
  });
});

test("eras are continuous from 1400 to 1900", () => {
  assert.equal(ERAS[0].startYear, 1400);
  assert.equal(ERAS[5].endYear, 1900);
  for (let i = 1; i < ERAS.length; i++) {
    assert.equal(ERAS[i].startYear, ERAS[i - 1].endYear + 1);
  }
});

test("each era's dates label matches its years (BUG-02)", () => {
  ERAS.forEach((era) => assert.equal(era.dates, `${era.startYear} - ${era.endYear}`, era.label));
});

test("era URLs request the artwork fields the gallery uses, 40 at a time (SPEC-13)", () => {
  const suffix = "&fields=id,title,date_start,artist_title,artist_display,image_id,artwork_type_title,is_boosted,short_description&limit=40";
  ERAS.forEach((era) => assert.ok(era.url.endsWith(suffix), era.id));
});

test("era queries filter by range, public domain and flat types, highlights first (SPEC-13)", () => {
  ERAS.forEach((era) => {
    const params = JSON.parse(new URL(era.url).searchParams.get("params"));
    assert.deepEqual(params, {
      query: {
        bool: {
          filter: [
            { range: { date_start: { gte: era.startYear, lte: era.endYear } } },
            { term: { is_public_domain: true } },
            { terms: { artwork_type_id: [1, 14] } },
          ],
        },
      },
      sort: [{ is_boosted: { order: "desc" } }, "_score"],
    });
  });
});

test("era URLs encode their own range", () => {
  ERAS.forEach((era) => {
    assert.equal(era.url, eraSearchUrl(era.startYear, era.endYear));
    assert.ok(era.url.includes(`%3A${era.startYear}%2C`));
    assert.ok(era.url.includes(`%3A${era.endYear}%7D`));
  });
});

test("descriptions are non-empty and under 120 characters", () => {
  ERAS.forEach((era) => {
    assert.ok(era.description.length > 0);
    assert.ok(era.description.length < 120, era.id);
  });
});

test("ERAS ids are unique", () => {
  assert.equal(new Set(ERAS.map((e) => e.id)).size, ERAS.length);
});

test("ERAS is frozen", () => {
  assert.ok(Object.isFrozen(ERAS));
  ERAS.forEach((era) => assert.ok(Object.isFrozen(era)));
});
