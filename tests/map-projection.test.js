import { test } from "node:test";
import assert from "node:assert/strict";
import { headingDegrees, horizontalFovDegrees, mapSize, planBounds, toMap, wedgePath } from "../scripts/gallery/core/map-projection.js";
import { ROOMS } from "../scripts/gallery/core/floor-plan.js";

const BOUNDS = { minX: -10, maxX: 10, minZ: -5, maxZ: 5 };
const PADDING = 4;

test("planBounds spans every room", () => {
  const bounds = planBounds([
    { minX: 0, maxX: 4, minZ: 1, maxZ: 3 },
    { minX: -2, maxX: 1, minZ: 2, maxZ: 9 },
  ]);
  assert.deepEqual(bounds, { minX: -2, maxX: 4, minZ: 1, maxZ: 9 });
});

test("planBounds of the real plan is the 44 × 30 m footprint", () => {
  const bounds = planBounds(ROOMS);
  assert.equal(bounds.maxX - bounds.minX, 44);
  assert.equal(bounds.maxZ - bounds.minZ, 30);
});

test("planBounds rejects an empty plan", () => {
  assert.throws(() => planBounds([]), RangeError);
});

test("mapSize keeps the plan's aspect ratio inside the padding", () => {
  const size = mapSize(BOUNDS, 180, PADDING);
  assert.equal(size.width, 180);
  assert.equal(size.height, (180 - 2 * PADDING) / 2 + 2 * PADDING);
});

test("toMap sends the plan corners to the padded corners", () => {
  const size = mapSize(BOUNDS, 180, PADDING);
  const topLeft = toMap({ x: -10, z: -5 }, BOUNDS, size, PADDING);
  const bottomRight = toMap({ x: 10, z: 5 }, BOUNDS, size, PADDING);
  assert.deepEqual(topLeft, { x: PADDING, y: PADDING });
  assert.deepEqual(bottomRight, { x: size.width - PADDING, y: size.height - PADDING });
});

test("toMap puts north (−z) up and east (+x) right", () => {
  const size = mapSize(BOUNDS, 180, PADDING);
  const origin = toMap({ x: 0, z: 0 }, BOUNDS, size, PADDING);
  assert.ok(toMap({ x: 0, z: -3 }, BOUNDS, size, PADDING).y < origin.y);
  assert.ok(toMap({ x: 3, z: 0 }, BOUNDS, size, PADDING).x > origin.x);
});

test("toMap uses one scale on both axes", () => {
  const size = mapSize(BOUNDS, 180, PADDING);
  const a = toMap({ x: 0, z: 0 }, BOUNDS, size, PADDING);
  const b = toMap({ x: 1, z: 1 }, BOUNDS, size, PADDING);
  assert.ok(Math.abs(b.x - a.x - (b.y - a.y)) < 1e-9);
});

test("headingDegrees: yaw 0 faces north, turning right goes clockwise", () => {
  assert.equal(headingDegrees(0), 0);
  assert.equal(headingDegrees(-Math.PI / 2), 90);
  assert.equal(headingDegrees(Math.PI), 180);
  assert.equal(headingDegrees(Math.PI / 2), 270);
});

test("headingDegrees stays within [0, 360) for any yaw", () => {
  for (const yaw of [-7, -Math.PI, 3 * Math.PI, 12.5]) {
    const degrees = headingDegrees(yaw);
    assert.ok(degrees >= 0 && degrees < 360, `yaw ${yaw} gave ${degrees}`);
  }
});

test("horizontalFovDegrees: a square view keeps the vertical angle", () => {
  assert.ok(Math.abs(horizontalFovDegrees(60, 1) - 60) < 1e-9);
});

test("horizontalFovDegrees: 16:9 at a 75° vertical FOV is about 107.5°", () => {
  assert.ok(Math.abs(horizontalFovDegrees(75, 16 / 9) - 107.5) < 0.1);
});

test("horizontalFovDegrees grows with aspect and stays below 180°", () => {
  assert.ok(horizontalFovDegrees(75, 2) > horizontalFovDegrees(75, 1));
  assert.ok(horizontalFovDegrees(75, 100) < 180);
});

test("wedgePath: a 90° wedge of length 10 points up with its corners at ±45°", () => {
  const half = 10 * Math.sin(Math.PI / 4);
  const tip = 10 * Math.cos(Math.PI / 4);
  const expected = `M0 0 L${-half.toFixed(2)} ${(-tip).toFixed(2)} A10 10 0 0 1 ${half.toFixed(2)} ${(-tip).toFixed(2)} Z`;
  assert.equal(wedgePath(10, 90), expected);
});

test("wedgePath: the arc flag is small below 180° and a wide FOV is clamped", () => {
  assert.match(wedgePath(30, 100), /A30 30 0 0 1 /);
  const wide = wedgePath(30, 250);
  assert.match(wide, /A30 30 0 0 1 /);
  assert.ok(!wide.includes("NaN"));
});
