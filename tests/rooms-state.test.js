// SPEC-02 (owner-approved core addition): which room the visitor is in, which rooms to
// load lazily (FR-15), and frame-time clamping. Rooms along −Z, 12 m deep, room 0 at z ∈ [−12, 0].
import { test } from "node:test";
import assert from "node:assert/strict";
import { roomIndexAt, roomsInRange, clampDt } from "../scripts/gallery/core/rooms-state.js";

const ROOM_COUNT = 5;

test("roomIndexAt returns the room containing z", () => {
  assert.equal(roomIndexAt(-6, ROOM_COUNT), 0);
  assert.equal(roomIndexAt(-18, ROOM_COUNT), 1);
  assert.equal(roomIndexAt(-30, ROOM_COUNT), 2);
  assert.equal(roomIndexAt(-42, ROOM_COUNT), 3);
  assert.equal(roomIndexAt(-54, ROOM_COUNT), 4);
});

test("roomIndexAt puts a shared wall line in the farther room", () => {
  assert.equal(roomIndexAt(0, ROOM_COUNT), 0);
  assert.equal(roomIndexAt(-12, ROOM_COUNT), 1);
  assert.equal(roomIndexAt(-11.999, ROOM_COUNT), 0);
});

test("roomIndexAt clamps positions before room 0 and past the last room", () => {
  assert.equal(roomIndexAt(5, ROOM_COUNT), 0);
  assert.equal(roomIndexAt(-60, ROOM_COUNT), 4);
  assert.equal(roomIndexAt(-1000, ROOM_COUNT), 4);
});

test("roomIndexAt returns 0 for a non-finite z", () => {
  assert.equal(roomIndexAt(Number.NaN, ROOM_COUNT), 0);
  assert.equal(roomIndexAt(Number.POSITIVE_INFINITY, ROOM_COUNT), 0);
});

test("roomIndexAt never returns -0", () => {
  assert.ok(Object.is(roomIndexAt(0, ROOM_COUNT), 0));
  assert.ok(Object.is(roomIndexAt(-0, ROOM_COUNT), 0));
});

test("roomIndexAt rejects an invalid roomCount", () => {
  assert.throws(() => roomIndexAt(-6, 0), RangeError);
  assert.throws(() => roomIndexAt(-6, 2.5), RangeError);
});

test("roomsInRange returns i-1, i, i+1 in ascending order", () => {
  assert.deepEqual(roomsInRange(2, ROOM_COUNT), [1, 2, 3]);
});

test("roomsInRange drops neighbors outside 0..roomCount-1", () => {
  assert.deepEqual(roomsInRange(0, ROOM_COUNT), [0, 1]);
  assert.deepEqual(roomsInRange(4, ROOM_COUNT), [3, 4]);
  assert.deepEqual(roomsInRange(0, 1), [0]);
});

test("roomsInRange rejects an out-of-range index or invalid roomCount", () => {
  assert.throws(() => roomsInRange(-1, ROOM_COUNT), RangeError);
  assert.throws(() => roomsInRange(5, ROOM_COUNT), RangeError);
  assert.throws(() => roomsInRange(1.5, ROOM_COUNT), RangeError);
  assert.throws(() => roomsInRange(0, 0), RangeError);
});

test("clampDt passes normal frame times through", () => {
  assert.equal(clampDt(0.016), 0.016);
  assert.equal(clampDt(0.1), 0.1);
});

test("clampDt caps long frames at max (default 0.1 s)", () => {
  assert.equal(clampDt(2), 0.1);
  assert.equal(clampDt(0.5, 0.05), 0.05);
});

test("clampDt returns 0 for negative or non-finite dt", () => {
  assert.equal(clampDt(-0.01), 0);
  assert.equal(clampDt(Number.NaN), 0);
  assert.equal(clampDt(Number.POSITIVE_INFINITY), 0);
});
