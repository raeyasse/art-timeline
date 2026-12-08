// Architecture guard (NFR-6, SPEC-01 AC6):
// everything in scripts/gallery/core must stay pure so it can be unit tested in Node.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readdir, readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import path from "node:path";

const CORE_DIR = fileURLToPath(new URL("../scripts/gallery/core/", import.meta.url));

const FORBIDDEN = [
  { pattern: /from\s+["']three/, reason: "imports three" },
  { pattern: /import\(\s*["']three/, reason: "dynamically imports three" },
  { pattern: /\bdocument\./, reason: "uses document" },
  { pattern: /\bwindow\./, reason: "uses window" },
];

async function coreFiles() {
  const entries = await readdir(CORE_DIR);
  return entries.filter((name) => name.endsWith(".js"));
}

test("core modules do not depend on the DOM or Three.js", async () => {
  const files = await coreFiles();
  const violations = [];

  for (const name of files) {
    const source = await readFile(path.join(CORE_DIR, name), "utf8");
    for (const { pattern, reason } of FORBIDDEN) {
      if (pattern.test(source)) violations.push(`${name} ${reason}`);
    }
  }

  assert.deepEqual(violations, []);
});
