// SPEC-13: which search results hang in a room, in which order, and the card's plain-text description.
import { test } from "node:test";
import assert from "node:assert/strict";
import { selectArtworks, plainText } from "../scripts/gallery/core/artwork-selection.js";

const PAINTING = "Painting";
const DRAWING = "Drawing and Watercolor";

function work(id, artworkType, isBoosted = false, imageId = `img-${id}`) {
  return { id, artworkType, isBoosted, imageId };
}

const ids = (works) => works.map(({ id }) => id);

test("selectArtworks orders boosted paintings, paintings, boosted drawings, drawings", () => {
  const works = [
    work(1, DRAWING),
    work(2, PAINTING),
    work(3, DRAWING, true),
    work(4, PAINTING, true),
    work(5, DRAWING),
    work(6, PAINTING),
    work(7, DRAWING, true),
    work(8, PAINTING, true),
  ];
  assert.deepEqual(ids(selectArtworks(works, 8)), [4, 8, 2, 6, 3, 7, 1, 5]);
});

test("selectArtworks fills the capacity with paintings before any work on paper", () => {
  const works = [work(1, DRAWING, true), work(2, PAINTING), work(3, PAINTING), work(4, PAINTING)];
  assert.deepEqual(ids(selectArtworks(works, 3)), [2, 3, 4]);
  assert.deepEqual(ids(selectArtworks(works, 4)), [2, 3, 4, 1]);
});

test("selectArtworks drops records without an image before counting the capacity", () => {
  const works = [work(1, PAINTING, true, null), work(2, PAINTING, false, ""), work(3, PAINTING), work(4, DRAWING)];
  assert.deepEqual(ids(selectArtworks(works, 2)), [3, 4]);
});

test("selectArtworks drops other artwork types and empty entries", () => {
  const works = [work(1, "Sculpture", true), null, work(2, "Print"), work(3, ""), work(4, PAINTING)];
  assert.deepEqual(ids(selectArtworks(works, 5)), [4]);
});

test("selectArtworks does not change its input", () => {
  const works = [work(1, DRAWING), work(2, PAINTING)];
  selectArtworks(works, 1);
  assert.deepEqual(ids(works), [1, 2]);
});

test("plainText removes tags and keeps their text", () => {
  assert.equal(plainText("a <em>bodegón</em> (still life)"), "a bodegón (still life)");
  assert.equal(plainText('<p class="x">One.</p><p>Two<br/>three.</p>'), "One. Two three.");
  assert.equal(plainText('See <a href="https://example.test">this</a>.'), "See this.");
});

test("plainText keeps a less-than sign that is not a tag", () => {
  assert.equal(plainText("3 < 4 and 5 > 2"), "3 < 4 and 5 > 2");
});

test("plainText decodes named and numeric entities once", () => {
  assert.equal(plainText("Tom &amp; Jerry &quot;x&quot; &#39;y&#x27; a&nbsp;b"), "Tom & Jerry \"x\" 'y' a b");
  assert.equal(plainText("&amp;lt;"), "&lt;");
  assert.equal(plainText("&lt;em&gt;"), "<em>");
});

test("plainText leaves unknown or invalid entities as they are", () => {
  assert.equal(plainText("&bogus; &#99999999; &constructor;"), "&bogus; &#99999999; &constructor;");
});

test("plainText returns an empty string for missing or markup-only values", () => {
  for (const value of [null, undefined, 42, {}, "", "   ", "<p> </p>", "&nbsp;"]) {
    assert.equal(plainText(value), "", String(value));
  }
});
