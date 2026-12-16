import { test } from "node:test";
import assert from "node:assert/strict";
import { headingDegrees, horizontalFovDegrees, mapSize, planBounds, toMap, visibleConePolygon } from "../scripts/gallery/core/map-projection.js";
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

const ORIGIN = { x: 0, z: 0 };
const FOV = Math.PI / 2;
const LENGTH = 8;
const WALL_AHEAD = { start: { x: -20, z: -3 }, end: { x: 20, z: -3 } };
const near = (a, b) => Math.abs(a - b) < 1e-9;
const distance = (point) => Math.hypot(point.x - ORIGIN.x, point.z - ORIGIN.z);

test("visibleConePolygon with no walls is the full wedge on an arc of the given length", () => {
  const points = visibleConePolygon(ORIGIN, 0, FOV, LENGTH, []);
  assert.equal(points.length, 33);
  for (const point of points) assert.ok(near(distance(point), LENGTH));
  assert.ok(near(points[16].x, 0) && near(points[16].z, -LENGTH));
  assert.ok(near(points[0].x, LENGTH * Math.sin(Math.PI / 4)) && near(points[0].z, -LENGTH * Math.cos(Math.PI / 4)));
  assert.ok(near(points[32].x, -points[0].x) && near(points[32].z, points[0].z));
});

test("visibleConePolygon always returns rays + 1 points", () => {
  for (const rays of [1, 8, 32, 64]) {
    assert.equal(visibleConePolygon(ORIGIN, 1.2, FOV, LENGTH, [WALL_AHEAD], rays).length, rays + 1);
  }
});

test("visibleConePolygon: a wall in front clips the middle of the cone", () => {
  const points = visibleConePolygon(ORIGIN, 0, FOV, LENGTH, [WALL_AHEAD]);
  assert.ok(near(points[16].z, -3) && near(points[16].x, 0));
  for (const point of points) assert.ok(point.z >= -3 - 1e-9 || near(point.z, -3));
  assert.ok(points.every((point) => distance(point) <= LENGTH + 1e-9));
});

test("visibleConePolygon: a wall that is too far away does not clip", () => {
  const far = { start: { x: -20, z: -12 }, end: { x: 20, z: -12 } };
  const points = visibleConePolygon(ORIGIN, 0, FOV, LENGTH, [far]);
  for (const point of points) assert.ok(near(distance(point), LENGTH));
});

test("visibleConePolygon: a doorway gap lets rays pass while the wall clips the rest", () => {
  const walls = [
    { start: { x: -20, z: -3 }, end: { x: -1, z: -3 } },
    { start: { x: 1, z: -3 }, end: { x: 20, z: -3 } },
  ];
  const points = visibleConePolygon(ORIGIN, 0, FOV, LENGTH, walls);
  assert.ok(near(distance(points[16]), LENGTH));
  assert.ok(distance(points[0]) < LENGTH);
});

test("visibleConePolygon rotates with yaw (π/2 faces west, −x)", () => {
  const points = visibleConePolygon(ORIGIN, Math.PI / 2, FOV, LENGTH, []);
  assert.ok(near(points[16].x, -LENGTH) && near(points[16].z, 0));
});

test("visibleConePolygon starts from the given position", () => {
  const points = visibleConePolygon({ x: 5, z: 5 }, 0, FOV, LENGTH, []);
  assert.ok(near(points[16].x, 5) && near(points[16].z, 5 - LENGTH));
});

test("visibleConePolygon: a wall parallel to a ray never produces NaN", () => {
  const along = { start: { x: 0, z: 0 }, end: { x: 0, z: -10 } };
  const points = visibleConePolygon(ORIGIN, 0, FOV, LENGTH, [along]);
  for (const point of points) assert.ok(Number.isFinite(point.x) && Number.isFinite(point.z));
});
