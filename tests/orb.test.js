// SPEC-18: the orb's add/remove/full rules, its storage and the ring's slot positions.
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  ORB_SIZE, ORB_STORAGE_KEY, ORB_TEXT, RING_RADIUS,
  inOrb, orbButtonText, parseOrb, removeFromOrb, slotPosition, toggleOrb,
} from "../scripts/gallery/core/orb.js";

const art = (id) => ({ id, title: `T${id}`, artist: `A${id}`, date: "1800", imageId: `img${id}` });

test("adding, removing and a full orb", () => {
  let orb = [];
  assert.equal(orbButtonText(orb, 1), ORB_TEXT.add);
  orb = toggleOrb(orb, art(1), "baroque");
  assert.equal(inOrb(orb, 1), true);
  assert.equal(orb[0].eraId, "baroque");
  assert.equal(orbButtonText(orb, 1), ORB_TEXT.added);
  orb = toggleOrb(orb, art(1), "baroque");
  assert.equal(orb.length, 0);
  for (let id = 1; id <= ORB_SIZE + 2; id += 1) orb = toggleOrb(orb, art(id), "rococo");
  assert.equal(orb.length, ORB_SIZE);
  assert.equal(orbButtonText(orb, 99), ORB_TEXT.full);
  assert.equal(orbButtonText(orb, 3), ORB_TEXT.added);
  orb = removeFromOrb(orb, 3);
  assert.equal(orb.length, ORB_SIZE - 1);
  assert.equal(orbButtonText(orb, 99), ORB_TEXT.add);
});

test("toggling never changes the list it was given", () => {
  const orb = [];
  toggleOrb(orb, art(1), "x");
  assert.equal(orb.length, 0);
});

test("storage: missing, corrupt and wrong shapes give an empty orb", () => {
  assert.equal(ORB_STORAGE_KEY, "reverie-orb");
  assert.deepEqual(parseOrb(null), []);
  assert.deepEqual(parseOrb(undefined), []);
  assert.deepEqual(parseOrb("{oops"), []);
  assert.deepEqual(parseOrb('{"id":1}'), []);
});

test("storage: bad entries and duplicates are dropped, at most ORB_SIZE kept", () => {
  const stored = JSON.stringify([
    { ...art(1), eraId: "a" }, { ...art(1), eraId: "a" }, { id: "2", imageId: "x" }, { id: 3 }, null,
    ...Array.from({ length: 30 }, (_, i) => art(i + 4)),
  ]);
  const orb = parseOrb(stored);
  assert.equal(orb.length, ORB_SIZE);
  assert.deepEqual(orb.slice(0, 3).map((e) => e.id), [1, 4, 5]);
  assert.equal(orb[1].eraId, "");
});

test("twenty tiles sit evenly on v1's carousel ring, lower ones on top", () => {
  assert.equal(ORB_SIZE, 20);
  const all = Array.from({ length: ORB_SIZE }, (_, i) => slotPosition(i));
  for (const p of all) {
    assert.ok(Math.abs(Math.hypot(p.x, p.y) - RING_RADIUS) < 1e-9);
    assert.ok(p.scale >= 0.92 && p.scale <= 1.04 + 1e-9);
  }
  assert.ok(Math.abs(all.reduce((s, p) => s + p.x, 0)) < 1e-9);
  const bottom = all.reduce((a, b) => (b.y > a.y ? b : a));
  const top = all.reduce((a, b) => (b.y < a.y ? b : a));
  assert.ok(bottom.z > top.z);
});
