// SPEC-01 AC2: paintings keep their aspect ratio inside a slot. Room geometry: floor-plan.test.js.
import { test } from "node:test";
import assert from "node:assert/strict";
import { fitInSlot, pictureSize, sizeVariation } from "../scripts/gallery/core/layout.js";
import { MAX_OUTER_TOP, MIN_OUTER_BOTTOM } from "../scripts/gallery/core/frame-profiles.js";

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

// SPEC-09c: real sizes.

const SLOT = { maxWidth: 2, maxHeight: 1.4 };
const BAND = MAX_OUTER_TOP - MIN_OUTER_BOTTOM;
const longSide = ({ width, height }) => Math.max(width, height);
const sized = (aspect, longSideCm, id = 1) => pictureSize({ aspect, slot: SLOT, longSideCm, id });
const near = (actual, expected, label) => assert.ok(Math.abs(actual - expected) < EPS, `${label}: ${actual} ≠ ${expected}`);

test("works hang at 1.6 times their real size, on the image's longer side", () => {
  near(sized(50 / 64, 64).height, 1.024, "64 x 50 cm portrait height");
  near(sized(50 / 64, 64).width, 0.8, "64 x 50 cm portrait width");
  near(sized(64 / 50, 64).width, 1.024, "64 x 50 cm landscape width");
  near(sized(1.25, 100).width, 1.6, "landscape width");
  near(sized(1.25, 100).height, 1.28, "landscape height");
  near(sized(0.5, 110).height, 1.76, "may be taller than the slot");
});

test("small works are enlarged to a 0.9 m longest side", () => {
  near(longSide(sized(0.6, 17)), 0.9, "tiny portrait");
  near(longSide(sized(1.5, 3)), 0.9, "tiny landscape");
  near(longSide(sized(0.6, 56)), 0.9, "just under the limit");
  near(longSide(sized(0.6, 57)), 0.912, "just over the limit");
});

test("large works are capped at 2.0 m wide and the hanging band high", () => {
  near(sized(1.5, 600).width, 2, "wide");
  near(sized(0.6, 403).height, BAND, "tall");
});

test("the image aspect is never altered, including 0.1 and 10 (F7)", () => {
  for (const aspect of [0.1, 0.5, 1, 3, 10]) {
    for (const longSideCm of [5, 100, 900, null]) {
      const { width, height } = sized(aspect, longSideCm);
      near(width / height / aspect, 1, `aspect ${aspect}, ${longSideCm} cm`);
    }
  }
});

test("without dimensions the size is 75-100% of the slot fit, fixed per artwork id", () => {
  const fit = fitInSlot(1.2, SLOT);
  const factors = [];
  for (let id = 1; id <= 500; id += 1) {
    const factor = sizeVariation(id);
    factors.push(factor);
    assert.equal(sizeVariation(id), factor);
    assert.ok(factor >= 0.75 && factor <= 1, `id ${id}: ${factor}`);
    near(sized(1.2, null, id).width, fit.width * factor, `id ${id}`);
  }
  assert.ok(Math.min(...factors) < 0.78 && Math.max(...factors) > 0.97, "uses the whole range");
});

test("unusable dimensions use the fallback", () => {
  const fallback = sized(1, null, 7);
  for (const bad of [undefined, 0, -20, NaN, Infinity]) {
    assert.deepEqual(sized(1, bad, 7), fallback, String(bad));
  }
});
