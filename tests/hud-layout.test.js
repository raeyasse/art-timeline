// SPEC-12 and its owner fixes: walking and the "Click to continue" hint, and what a canvas
// click may do. The contextual hints are tested in hints.test.js.
import { test } from "node:test";
import assert from "node:assert/strict";
import { canOpenPainting, initialEntry, nextEntry } from "../scripts/gallery/core/hud-layout.js";

const entry = (...events) => events.reduce(nextEntry, initialEntry());

test("walking works at once on arrival, with no hint", () => {
  assert.deepEqual(entry(), { walking: false, hint: false });
  assert.deepEqual(entry("arrive"), { walking: true, hint: false });
});

test("losing the pointer lock pauses walking and offers to continue", () => {
  assert.deepEqual(entry("arrive", "lock"), { walking: true, hint: false });
  assert.deepEqual(entry("arrive", "lock", "unlock"), { walking: false, hint: true });
  assert.deepEqual(entry("arrive", "lock", "unlock", "lock"), { walking: true, hint: false });
});

test("leaving the map view walks at once, with no hint", () => {
  assert.deepEqual(entry("arrive", "lock", "unlock", "leaveMap"), { walking: true, hint: false });
});

test("a paused gallery neither walks nor hints", () => {
  assert.deepEqual(entry("arrive", "pause"), { walking: false, hint: false });
});

test("an unlocked click only starts mouse-look; it never opens a painting", () => {
  const click = { locked: true, idle: true, hovering: true, inMapView: false };
  assert.equal(canOpenPainting(click), true);
  assert.equal(canOpenPainting({ ...click, locked: false }), false);
  assert.equal(canOpenPainting({ ...click, idle: false }), false);
  assert.equal(canOpenPainting({ ...click, hovering: false }), false);
  assert.equal(canOpenPainting({ ...click, inMapView: true }), false);
});

test("back from a painting: walking at once, no Click to continue (owner)", () => {
  assert.deepEqual(entry("arrive", "lock", "unlock", "leaveZoom"), { walking: true, hint: false });
});
