// SPEC-01 AC2: paintings keep their aspect ratio inside a slot. Room geometry: floor-plan.test.js.
import { test } from "node:test";
import assert from "node:assert/strict";
import { fitInSlot } from "../scripts/gallery/core/layout.js";

const EPS = 1e-9;

test("fitInSlot preserves aspect within 1% and never exceeds the slot", () => {
  const slot = { maxWidth: 2, maxHeight: 1.4 };
  for (const aspect of [0.3, 0.5, 0.75, 1, 1.4286, 1.5, 2.5, 3]) {
    const { width, height } = fitInSlot(aspect, slot);
    assert.ok(Math.abs(width / height - aspect) / aspect < 0.01, `aspect ${aspect}`);
    assert.ok(width <= slot.maxWidth + EPS && height <= slot.maxHeight + EPS);
    const touches = Math.abs(width - slot.maxWidth) < EPS || Math.abs(height - slot.maxHeight) < EPS;
    assert.ok(touches, `aspect ${aspect} should fill one dimension`);
  }
});

test("fitInSlot never changes the aspect, however extreme (F7)", () => {
  const slot = { maxWidth: 2, maxHeight: 1.4 };
  for (const aspect of [0.1, 0.2, 5, 10]) {
    const { width, height } = fitInSlot(aspect, slot);
    assert.ok(Math.abs(width / height - aspect) / aspect < EPS, `aspect ${aspect}`);
    assert.ok(width <= slot.maxWidth + EPS && height <= slot.maxHeight + EPS);
  }
});

test("fitInSlot treats NaN, 0 and negative aspects as 1", () => {
  const slot = { maxWidth: 2, maxHeight: 1.4 };
  for (const bad of [NaN, 0, -2, Infinity, undefined]) {
    assert.deepEqual(fitInSlot(bad, slot), { width: 1.4, height: 1.4 }, `aspect ${bad}`);
  }
});
