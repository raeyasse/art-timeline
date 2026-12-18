import { test } from "node:test";
import assert from "node:assert/strict";
import {
  benchRect,
  benchSeatAt,
  benchToWorld,
  benchWalls,
  furniturePlacements,
  rugColors,
  rugRect,
  seatDrop,
  tuftPoints,
  BENCH_LENGTH,
  BENCH_WIDTH,
  SEAT_TOP,
} from "../scripts/gallery/core/furniture.js";
import { resolveMovement } from "../scripts/gallery/core/collision.js";
import { ERAS } from "../scripts/gallery/core/eras.js";
import { ERA_STYLES } from "../scripts/gallery/core/era-style.js";
import {
  COLLISION_PADDING,
  DOOR_WIDTH,
  DOORWAYS,
  ROOMS,
  WALL_THICKNESS,
} from "../scripts/gallery/core/floor-plan.js";
import { roomEntryPose } from "../scripts/gallery/core/map-view-math.js";

const CLEARANCE = 2;
const DOORWAY_DEPTH = 1.2;
const VISITOR_RADIUS = 0.35;
const EPSILON = 1e-9;

const close = (actual, expected) => assert.ok(Math.abs(actual - expected) < 1e-6, `${actual} ≠ ${expected}`);
const overlaps = (a, b) => a.minX < b.maxX && a.maxX > b.minX && a.minZ < b.maxZ && a.maxZ > b.minZ;
const footprints = () => furniturePlacements().flatMap((p) => [
  { placement: p, rect: benchRect(p) },
  { placement: p, rect: rugRect(p) },
]);

/** Luminance-like sum of a "#rrggbb" colour's channels. */
const channels = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));

test("only rooms 1, 3 and 5 get furniture", () => {
  assert.deepEqual(furniturePlacements().map((p) => p.roomIndex), [1, 3, 5]);
});

test("furniture is centred, with the long axis along the room's longer side", () => {
  for (const placement of furniturePlacements()) {
    const room = ROOMS[placement.roomIndex];
    assert.deepEqual(placement.center, room.center);
    assert.equal(placement.axis, room.maxX - room.minX > room.maxZ - room.minZ ? "x" : "z");
    for (const rect of [benchRect(placement), rugRect(placement)]) {
      const longX = rect.maxX - rect.minX > rect.maxZ - rect.minZ;
      assert.equal(longX, placement.axis === "x");
    }
  }
});

test("bench and rug sizes match the plan", () => {
  const sizes = furniturePlacements().map((p) => {
    const rug = rugRect(p);
    const bench = benchRect(p);
    return [rug.maxX - rug.minX, rug.maxZ - rug.minZ, bench.maxX - bench.minX, bench.maxZ - bench.minZ]
      .map((n) => Math.round(n * 100) / 100);
  });
  assert.deepEqual(sizes, [[5.5, 3.5, 2, 0.6], [3.5, 5, 0.6, 2], [3.5, 5, 0.6, 2]]);
});

test("every footprint keeps 2 m clearance to every wall face", () => {
  const margin = WALL_THICKNESS / 2 + CLEARANCE;
  for (const { placement, rect } of footprints()) {
    const room = ROOMS[placement.roomIndex];
    assert.ok(rect.minX >= room.minX + margin);
    assert.ok(rect.maxX <= room.maxX - margin);
    assert.ok(rect.minZ >= room.minZ + margin);
    assert.ok(rect.maxZ <= room.maxZ - margin);
  }
});

test("no footprint overlaps a doorway or a map-view entry point", () => {
  const doorZones = DOORWAYS.map(({ center, axis }) => {
    const x = axis === "x" ? DOOR_WIDTH / 2 : DOORWAY_DEPTH;
    const z = axis === "z" ? DOOR_WIDTH / 2 : DOORWAY_DEPTH;
    return { minX: center.x - x, maxX: center.x + x, minZ: center.z - z, maxZ: center.z + z };
  });
  const entries = DOORWAYS.flatMap(({ rooms: [a, b] }) => [roomEntryPose(a, b), roomEntryPose(b, a)]);
  for (const { rect } of footprints()) {
    for (const zone of doorZones) assert.ok(!overlaps(rect, zone));
    for (const { position: { x, z } } of entries) {
      const around = { minX: x - VISITOR_RADIUS, maxX: x + VISITOR_RADIUS, minZ: z - VISITOR_RADIUS, maxZ: z + VISITOR_RADIUS };
      assert.ok(!overlaps(rect, around));
    }
  }
});

test("each bench has 4 segments forming a closed rectangle, inset by the collision padding", () => {
  const walls = benchWalls();
  const placements = furniturePlacements();
  assert.equal(walls.length, placements.length * 4);
  placements.forEach((placement, i) => {
    const sides = walls.slice(i * 4, i * 4 + 4);
    sides.forEach((side, k) => {
      assert.deepEqual(side.end, sides[(k + 1) % 4].start);
      assert.ok(side.start.x === side.end.x || side.start.z === side.end.z);
    });
    const rect = benchRect(placement);
    const xs = sides.map((s) => s.start.x);
    const zs = sides.map((s) => s.start.z);
    close(Math.min(...xs), rect.minX + COLLISION_PADDING);
    close(Math.max(...xs), rect.maxX - COLLISION_PADDING);
    close(Math.min(...zs), rect.minZ + COLLISION_PADDING);
    close(Math.max(...zs), rect.maxZ - COLLISION_PADDING);
  });
});

test("the visitor stops the visitor radius from the bench's visible edge and slides along it", () => {
  const rect = benchRect(furniturePlacements()[0]);
  const radius = VISITOR_RADIUS + COLLISION_PADDING;
  const from = { x: 0, z: rect.maxZ + 1 };
  const stopped = resolveMovement(from, { x: 0, z: rect.maxZ }, benchWalls(), radius);
  close(stopped.z, rect.maxZ + VISITOR_RADIUS);
  const slid = resolveMovement(stopped, { x: 0.3, z: stopped.z - 0.3 }, benchWalls(), radius);
  close(slid.x, 0.3);
  close(slid.z, stopped.z);
});

test("benchToWorld maps the bench's length onto its room axis", () => {
  const [alongX, alongZ] = furniturePlacements();
  assert.deepEqual(benchToWorld(alongX, 1, 0.25), { x: alongX.center.x + 1, z: alongX.center.z + 0.25 });
  assert.deepEqual(benchToWorld(alongZ, 1, 0.25), { x: alongZ.center.x + 0.25, z: alongZ.center.z - 1 });
});

test("a bench seat faces the approach-side wall from either side of the cushion", () => {
  for (const placement of furniturePlacements()) {
    const hit = benchToWorld(placement, 0.5, 0);
    for (const side of [-1, 1]) {
      const visitor = benchToWorld(placement, 0.5, side);
      const { position: seat, yaw } = benchSeatAt(hit, visitor);
      const across = placement.axis === "x" ? "z" : "x";
      const along = placement.axis;
      close(seat[along], hit[along]);
      const offset = seat[across] - placement.center[across];
      assert.equal(Math.sign(offset), side);
      assert.ok(Math.abs(offset) < BENCH_WIDTH / 2);
      assert.ok(seat.y > SEAT_TOP && seat.y < 1.6);
      close(-Math.sin(yaw), across === "x" ? side : 0);
      close(-Math.cos(yaw), across === "z" ? side : 0);
    }
  }
});

test("bench seats stay inside the cushion ends and misses have no seat", () => {
  const placement = furniturePlacements()[0];
  const visitor = benchToWorld(placement, 0, 1);
  const end = benchToWorld(placement, BENCH_LENGTH / 2, 0);
  assert.ok(benchSeatAt(end, visitor).position.x < end.x);
  assert.equal(benchSeatAt(visitor, visitor), null);
});

test("rug colours derive from each era's wall colour", () => {
  for (const { roomIndex } of furniturePlacements()) {
    const wall = channels(ERA_STYLES[ERAS[roomIndex].id].wallColor);
    const colors = rugColors(roomIndex);
    channels(colors.field).forEach((value, i) => {
      assert.ok(Math.abs(value - wall[i] * 0.6) <= 0.5 + EPSILON);
    });
    channels(colors.pattern).forEach((value, i) => {
      assert.ok(value >= channels(colors.field)[i] && value - channels(colors.field)[i] <= 24);
    });
    assert.match(colors.border, /^#[0-9a-f]{6}$/);
    assert.match(colors.line, /^#[0-9a-f]{6}$/);
  }
  assert.throws(() => rugColors(0), RangeError);
});

test("tuft buttons sit in rows of 5, 4 and 5 on the seat", () => {
  const points = tuftPoints();
  assert.equal(points.length, 14);
  const rows = [...new Set(points.map((p) => p.v))].map((v) => points.filter((p) => p.v === v).length);
  assert.deepEqual(rows, [5, 4, 5]);
  for (const { u, v } of points) {
    assert.ok(Math.abs(u) < BENCH_LENGTH / 2 - 0.1);
    assert.ok(Math.abs(v) < BENCH_WIDTH / 2 - 0.1);
  }
});

test("the seat dips at each button, rounds off at its edges and stays above its frame", () => {
  assert.equal(SEAT_TOP, 0.45);
  for (const { u, v } of tuftPoints()) assert.ok(seatDrop(u, v) > seatDrop(u + 0.09, v));
  assert.ok(seatDrop(BENCH_LENGTH / 2, 0) > seatDrop(0.09, 0));
  for (let u = -1; u <= 1; u += 0.05) {
    for (let v = -0.3; v <= 0.3; v += 0.05) {
      const drop = seatDrop(u, v);
      assert.ok(drop >= 0 && drop <= 0.06, `drop ${drop} at ${u}, ${v}`);
    }
  }
});
