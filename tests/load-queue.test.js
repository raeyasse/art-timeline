// SPEC-05b: progressive load order.
import { test } from "node:test";
import assert from "node:assert/strict";
import { loadOrder, prioritize } from "../scripts/gallery/core/load-queue.js";

const ring = (n) => (i) => (n === 1 ? [] : n === 2 ? [1 - i] : [(i + 1) % n, (i + n - 1) % n]);
const line = (n) => (i) => [i - 1, i + 1].filter((j) => j >= 0 && j < n);
const isPermutation = (order, n) =>
  assert.deepEqual([...order].sort((a, b) => a - b), Array.from({ length: n }, (_, i) => i));

test("loop of six from room 0", () => {
  assert.deepEqual(loadOrder(0, 6, ring(6)), [0, 1, 5, 2, 4, 3]);
});

test("loop of six from room 3", () => {
  assert.deepEqual(loadOrder(3, 6, ring(6)), [3, 2, 4, 1, 5, 0]);
});

test("line of rooms from the middle and the end", () => {
  assert.deepEqual(loadOrder(2, 5, line(5)), [2, 1, 3, 0, 4]);
  assert.deepEqual(loadOrder(0, 4, line(4)), [0, 1, 2, 3]);
});

test("single room", () => {
  assert.deepEqual(loadOrder(0, 1, ring(1)), [0]);
});

test("unreachable rooms are appended ascending", () => {
  assert.deepEqual(loadOrder(0, 4, () => []), [0, 1, 2, 3]);
});

test("loadOrder is always a permutation", () => {
  for (let n = 1; n <= 8; n++) {
    for (let c = 0; c < n; c++) isPermutation(loadOrder(c, n, ring(n)), n);
  }
});

test("prioritize moves an index to the front", () => {
  assert.deepEqual(prioritize([0, 1, 5, 2, 4, 3], 4), [4, 0, 1, 5, 2, 3]);
});

test("prioritize keeps the order when already first and does not mutate", () => {
  const order = [2, 0, 1];
  assert.deepEqual(prioritize(order, 2), [2, 0, 1]);
  prioritize(order, 1);
  assert.deepEqual(order, [2, 0, 1]);
});

test("prioritize never duplicates or drops an index", () => {
  const order = [0, 1, 5, 2, 4, 3];
  for (const i of order) isPermutation(prioritize(order, i), 6);
});
