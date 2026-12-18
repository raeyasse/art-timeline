import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

test("Reverie omits cross-origin referrers before loading any scripts or assets", async () => {
  const html = await readFile(new URL("../index.html", import.meta.url), "utf8");
  const head = html.split(/<\/head>/i)[0].replace(/<!--[\s\S]*?-->/g, "");
  const policies = head.match(/<meta\b[^>]*\bname=["']referrer["'][^>]*>/gi) ?? [];
  assert.equal(policies.length, 1, "Use one document policy for API and Three.js image requests");
  assert.match(policies[0], /\bcontent=["'](?:same-origin|no-referrer)["']/i);
  assert.ok(head.indexOf(policies[0]) < head.search(/<(?:link|script)\b/i));
});
