// SPEC-15: the nationality line of the reading card, and paging for the rehang control.
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  REHANG_STORAGE_KEY, nationalityLine, nextPage, pageFromStore, storeWithPage, titleDate,
} from "../scripts/gallery/core/rehang.js";

test("nationality line is artist_display's second line", () => {
  assert.equal(nationalityLine("Raphaelle Peale\nAmerican, 1774–1825"), "American, 1774–1825");
  assert.equal(nationalityLine("  Claude Monet \n  French, 1840-1926  "), "French, 1840-1926");
});

test("no second line, or nothing, gives an empty line", () => {
  assert.equal(nationalityLine("Unknown artist"), "");
  assert.equal(nationalityLine(""), "");
  assert.equal(nationalityLine(null), "");
  assert.equal(nationalityLine(undefined), "");
});

test("only the second line is used, even with more lines", () => {
  assert.equal(nationalityLine("A\nItalian, active 1500s\nworkshop of B"), "Italian, active 1500s");
});

test("the title line carries a known date, not a placeholder", () => {
  assert.equal(titleDate("1822"), ", 1822");
  assert.equal(titleDate("Date unknown"), "");
  assert.equal(titleDate(""), "");
});

test("rehang goes to the next page and wraps past the last", () => {
  assert.equal(nextPage(1, 5), 2);
  assert.equal(nextPage(5, 5), 1);
  assert.equal(nextPage(9, 5), 1);
  assert.equal(nextPage(1, 1), 1);
  assert.equal(nextPage(1, 0), 1);
});

test("stored pages: missing, corrupt or out of range fall back to page 1", () => {
  assert.equal(pageFromStore(null, "baroque"), 1);
  assert.equal(pageFromStore("{not json", "baroque"), 1);
  assert.equal(pageFromStore('{"baroque":3}', "baroque"), 3);
  assert.equal(pageFromStore('{"baroque":0}', "baroque"), 1);
  assert.equal(pageFromStore('{"baroque":-2}', "baroque"), 1);
  assert.equal(pageFromStore('{"baroque":2.5}', "baroque"), 1);
  assert.equal(pageFromStore('{"baroque":"4"}', "baroque"), 1);
  assert.equal(pageFromStore('[3]', "baroque"), 1);
});

test("storing a page keeps the other eras and drops junk", () => {
  const stored = storeWithPage('{"rococo":2,"junk":"x"}', "baroque", 4);
  assert.deepEqual(JSON.parse(stored), { rococo: 2, baroque: 4 });
  assert.deepEqual(JSON.parse(storeWithPage("{bad", "baroque", 2)), { baroque: 2 });
  assert.equal(REHANG_STORAGE_KEY, "reverie-rehang");
});
