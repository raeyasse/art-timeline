// SPEC-02: frame-time clamping. Room lookup: floor-plan.test.js.
import { test } from "node:test";
import assert from "node:assert/strict";
import { clampDt } from "../scripts/gallery/core/rooms-state.js";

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
