import { test } from "node:test";
import assert from "node:assert/strict";
import {
  bakedLight, bakeRoomIndex, LAYLIGHT_Y, laylightCorners, laylightFormFactor, polygonFormFactor,
} from "../scripts/gallery/core/laylight-bake.js";
import { DOORWAYS, ROOMS, WALL_THICKNESS } from "../scripts/gallery/core/floor-plan.js";
import { laylightRect } from "../scripts/gallery/core/picture-lights.js";

const UP = { x: 0, y: 1, z: 0 };
const DOWN = { x: 0, y: -1, z: 0 };

/** Square of side `size` centered above the origin at height `y`, facing down. */
function square(size, y) {
  return laylightCorners({ center: { x: 0, z: 0 }, width: size, depth: size }, y);
}

/** Closed form for a point under one corner of an X·c by Y·c rectangle, parallel at distance c. */
function cornerFormFactor(X, Y) {
  const a = Math.sqrt(1 + X * X);
  const b = Math.sqrt(1 + Y * Y);
  return (X / a * Math.atan(Y / a) + Y / b * Math.atan(X / b)) / (2 * Math.PI);
}

test("a small rectangle straight overhead gives A·cos/(π·d²)", () => {
  const size = 0.01;
  const d = 3;
  const expected = (size * size) / (Math.PI * d * d);
  const value = polygonFormFactor({ x: 0, y: 0, z: 0 }, UP, square(size, d));
  assert.ok(Math.abs(value - expected) / expected < 1e-4, `${value} vs ${expected}`);
});

test("a tilted surface under a small rectangle gets the cosine factor", () => {
  const size = 0.01;
  const d = 3;
  const angle = Math.PI / 3;
  const normal = { x: Math.sin(angle), y: Math.cos(angle), z: 0 };
  const expected = (size * size * Math.cos(angle)) / (Math.PI * d * d);
  const value = polygonFormFactor({ x: 0, y: 0, z: 0 }, normal, square(size, d));
  assert.ok(Math.abs(value - expected) / expected < 1e-3, `${value} vs ${expected}`);
});

test("a unit square 1 m above its centre matches the closed-form value", () => {
  const expected = 4 * cornerFormFactor(0.5, 0.5);
  const value = polygonFormFactor({ x: 0, y: 0, z: 0 }, UP, square(1, 1));
  assert.ok(Math.abs(value - expected) < 1e-9, `${value} vs ${expected}`);
  assert.ok(Math.abs(value - 0.23945) < 1e-4);
});

test("under one corner of a rectangle matches the closed-form value", () => {
  const corners = laylightCorners({ center: { x: 1, z: 1.5 }, width: 2, depth: 3 }, 2);
  const value = polygonFormFactor({ x: 0, y: 0, z: 0 }, UP, corners);
  assert.ok(Math.abs(value - cornerFormFactor(1, 1.5)) < 1e-9);
});

test("a huge rectangle close overhead approaches 1", () => {
  const value = polygonFormFactor({ x: 0, y: 0, z: 0 }, UP, square(1e4, 0.01));
  assert.ok(value > 0.999 && value <= 1);
});

test("a surface facing away from the light gets nothing", () => {
  assert.equal(polygonFormFactor({ x: 0, y: 0, z: 0 }, DOWN, square(1, 1)), 0);
});

test("a surface whose horizon cuts the light sees only the part in front", () => {
  const point = { x: 0, y: 0, z: 0 };
  const facingPlusX = polygonFormFactor(point, { x: 1, y: 0, z: 0 }, square(2, 1));
  const facingMinusX = polygonFormFactor(point, { x: -1, y: 0, z: 0 }, square(2, 1));
  assert.ok(facingPlusX > 0);
  assert.ok(Math.abs(facingPlusX - facingMinusX) < 1e-12);
  const half = laylightCorners({ center: { x: 0.5, z: 0 }, width: 1, depth: 2 }, 1);
  assert.ok(Math.abs(facingPlusX - polygonFormFactor(point, { x: 1, y: 0, z: 0 }, half)) < 1e-12);
});

test("a point above the laylight gets nothing from it (it shines down only)", () => {
  const room = ROOMS[0];
  const above = { x: room.center.x, y: LAYLIGHT_Y + 0.01, z: room.center.z };
  assert.equal(laylightFormFactor(above, DOWN, laylightRect(room)), 0);
  assert.equal(laylightFormFactor({ ...above, y: LAYLIGHT_Y }, DOWN, laylightRect(room)), 0);
  const below = { ...above, y: 0 };
  assert.ok(laylightFormFactor(below, UP, laylightRect(room)) > 0);
});

test("points symmetric about a room's centre get equal light", () => {
  const room = ROOMS[0];
  const { x, z } = room.center;
  const left = bakedLight({ x: x - 2, y: 0, z: z - 1 }, UP);
  const right = bakedLight({ x: x + 2, y: 0, z: z + 1 }, UP);
  assert.ok(Math.abs(left - right) < 1e-12);
  const wallW = bakedLight({ x: room.minX + WALL_THICKNESS / 2, y: 2, z }, { x: 1, y: 0, z: 0 });
  const wallE = bakedLight({ x: room.maxX - WALL_THICKNESS / 2, y: 2, z }, { x: -1, y: 0, z: 0 });
  assert.ok(Math.abs(wallW - wallE) < 1e-12);
});

test("the floor is brightest under the laylight's centre", () => {
  const room = ROOMS[1];
  const centre = bakedLight({ x: room.center.x, y: 0, z: room.center.z }, UP);
  const corner = bakedLight({ x: room.minX + 0.5, y: 0, z: room.minZ + 0.5 }, UP);
  assert.ok(centre > corner && corner > 0);
});

test("a surface in a room picks that room", () => {
  for (const room of ROOMS) assert.equal(bakeRoomIndex({ x: room.center.x, y: 1, z: room.center.z }, UP), room.index);
});

// Doorway 0 joins rooms 0 and 1 through the wall at x = wallX (its axis is "z": it opens along x).
const DOOR = DOORWAYS[0];
const wallX = DOOR.center.x;
const doorZ = DOOR.center.z;
const HALF = WALL_THICKNESS / 2;

test("doorway 0 is in the wall between rooms 0 and 1", () => {
  assert.equal(ROOMS[0].maxX, wallX);
  assert.equal(ROOMS[1].minX, wallX);
});

test("each surface uses only its own room's light, even facing a doorway", () => {
  const point = { x: wallX - 0.5, y: 1, z: doorZ };
  const normal = { x: 1, y: 0, z: 0 };
  assert.equal(bakeRoomIndex(point, normal), 0);
  const own = laylightFormFactor(point, normal, laylightRect(ROOMS[0]));
  const other = laylightFormFactor(point, normal, laylightRect(ROOMS[1]));
  assert.ok(other > 0);
  assert.equal(bakedLight(point, normal), own);
});

test("doorway reveals and thresholds use the nearer room", () => {
  const along = { x: 0, y: 0, z: 1 };
  assert.equal(bakeRoomIndex({ x: wallX - HALF + 0.05, y: 1, z: doorZ - 0.4 }, along), 0);
  assert.equal(bakeRoomIndex({ x: wallX + HALF - 0.05, y: 1, z: doorZ - 0.4 }, along), 1);
  assert.equal(bakeRoomIndex({ x: wallX - HALF, y: 0.01, z: doorZ }, UP), 0);
  assert.equal(bakeRoomIndex({ x: wallX + HALF, y: 0.01, z: doorZ }, UP), 1);
});

test("a wall face shared by two rooms belongs to the room it faces", () => {
  const z = ROOMS[0].minZ + 2;
  assert.equal(bakeRoomIndex({ x: wallX - HALF, y: 2, z }, { x: -1, y: 0, z: 0 }), 0);
  assert.equal(bakeRoomIndex({ x: wallX + HALF, y: 2, z }, { x: 1, y: 0, z: 0 }), 1);
});

test("laylightCorners spans the rectangle at the given height", () => {
  const corners = laylightCorners({ center: { x: 1, z: 2 }, width: 4, depth: 6 }, 3);
  assert.equal(corners.length, 4);
  assert.deepEqual(corners.map(({ x }) => x).sort((a, b) => a - b), [-1, -1, 3, 3]);
  assert.deepEqual(corners.map(({ z }) => z).sort((a, b) => a - b), [-1, -1, 5, 5]);
  assert.ok(corners.every(({ y }) => y === 3));
});
