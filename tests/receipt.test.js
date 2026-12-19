// Stars and the exit receipt (owner request): starring rules and the receipt's content. Pure.
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  QUOTES, STAR_TEXT, formatDuration, formatVisitDate, isStarred, pickQuote, receiptFileName,
  receiptModel, starButtonText, toggleStar,
} from "../scripts/gallery/core/receipt.js";

const art = (id, title = `Title ${id}`) => ({ id, title, artist: `Artist ${id}`, date: "1874" });

test("starring adds a painting once; starring again removes it", () => {
  let stars = [];
  stars = toggleStar(stars, art(1), "Impressionism");
  assert.equal(isStarred(stars, 1), true);
  assert.deepEqual(stars[0], { id: 1, title: "Title 1", artist: "Artist 1", date: "1874", era: "Impressionism" });
  assert.equal(starButtonText(stars, 1), STAR_TEXT.on);
  assert.equal(starButtonText(stars, 2), STAR_TEXT.off);
  stars = toggleStar(stars, art(2), "Baroque");
  stars = toggleStar(stars, art(1), "Impressionism");
  assert.deepEqual(stars.map((s) => s.id), [2]);
});

test("toggling never changes the list it was given", () => {
  const stars = [];
  toggleStar(stars, art(1), "x");
  assert.equal(stars.length, 0);
});

test("missing artist or title read as Unknown / Untitled", () => {
  const [star] = toggleStar([], { id: 3, title: "", artist: null, date: "" }, "Rococo");
  assert.equal(star.title, "Untitled");
  assert.equal(star.artist, "Unknown artist");
});

test("visit dates and durations read like a receipt", () => {
  const date = new Date(2026, 11, 19, 14, 5);
  assert.equal(formatVisitDate(date), "19 Dec 2026 · 14:05");
  assert.equal(formatDuration(30 * 1000), "1 min");
  assert.equal(formatDuration(12 * 60 * 1000 + 40 * 1000), "13 min");
  assert.equal(formatDuration(72 * 60 * 1000), "1 h 12 min");
  assert.equal(formatDuration(120 * 60 * 1000), "2 h 0 min");
});

test("the quote is one of the curated ones, the same for the same seed", () => {
  assert.ok(QUOTES.length >= 5);
  for (const quote of QUOTES) {
    assert.ok(quote.text.length > 0 && quote.text.length <= 90);
    assert.ok(quote.source.length > 0);
  }
  assert.deepEqual(pickQuote(7), pickQuote(7));
  assert.ok(QUOTES.includes(pickQuote(123456)));
  assert.ok(QUOTES.includes(pickQuote(-5)));
});

test("the receipt model: header, visit lines, starred works numbered, total", () => {
  const start = new Date(2026, 11, 19, 14, 0);
  const end = new Date(2026, 11, 19, 14, 42);
  const stars = toggleStar(toggleStar([], art(1), "Baroque"), art(2), "Impressionism");
  const model = receiptModel({ stars, startedAt: start, endedAt: end, roomsVisited: 4, roomCount: 6, visitNumber: 381 });
  assert.equal(model.title, "REVERIE");
  assert.equal(model.visit, "Visit No. 000381");
  assert.equal(model.date, "19 Dec 2026 · 14:42");
  assert.deepEqual(model.facts, [["Time in the gallery", "42 min"], ["Rooms visited", "4 of 6"], ["Works starred", "2"]]);
  assert.deepEqual(model.items.map((i) => i.number), ["01", "02"]);
  assert.equal(model.items[1].era, "Impressionism");
  assert.ok(QUOTES.includes(model.quote));
});

test("download names are safe and dated", () => {
  assert.equal(receiptFileName(new Date(2026, 11, 19)), "Reverie-receipt-2026-12-19.png");
});
