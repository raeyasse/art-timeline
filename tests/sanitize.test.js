// SPEC-01 AC5: escapeHTML behaves like v1's escapeHTML.
import { test } from "node:test";
import assert from "node:assert/strict";
import { escapeHTML } from "../scripts/gallery/core/sanitize.js";

test("escapeHTML escapes each of & < > \" '", () => {
  assert.equal(escapeHTML("&"), "&amp;");
  assert.equal(escapeHTML("<"), "&lt;");
  assert.equal(escapeHTML(">"), "&gt;");
  assert.equal(escapeHTML('"'), "&quot;");
  assert.equal(escapeHTML("'"), "&#039;");
  assert.equal(escapeHTML(`a & b < c > d "e" 'f'`), "a &amp; b &lt; c &gt; d &quot;e&quot; &#039;f&#039;");
});

test("escapeHTML turns an XSS payload into inert text", () => {
  const out = escapeHTML("<img src=x onerror=alert(1)>");
  assert.equal(out, "&lt;img src=x onerror=alert(1)&gt;");
  assert.ok(!/[<>]/.test(out));
});

test("escapeHTML does not double-escape differently from v1", () => {
  assert.equal(escapeHTML("&amp;"), "&amp;amp;");
});

test("escapeHTML handles non-strings like v1", () => {
  assert.equal(escapeHTML(), "");
  assert.equal(escapeHTML(undefined), "");
  assert.equal(escapeHTML(1884), "1884");
  assert.equal(escapeHTML(null), "null");
});
