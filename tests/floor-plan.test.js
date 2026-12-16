// SPEC-05a AC1–AC4, AC6: the six-room symmetric loop, its walls, slots and spawn point.
// Meters, +Y up. World coordinates = plan coordinates − (22, 15); north is −Z.
import { test } from "node:test";
import assert from "node:assert/strict";
import * as layout from "../scripts/gallery/core/layout.js";
import * as roomsState from "../scripts/gallery/core/rooms-state.js";
import {
  WALL_THICKNESS,
  DOOR_WIDTH,
  DOOR_HEIGHT,
  CEILING_HEIGHT,
  COLLISION_PADDING,
  ROOMS,
  DOORWAYS,
  wallFaces,
  collisionWalls,
  hangingSlots,
  slotCapacity,
  roomIndexAt,
  neighbours,
  spawnPoint,
  fitInSlot,
} from "../scripts/gallery/core/floor-plan.js";

const EPS = 1e-9;
const ROOM_INDEXES = [0, 1, 2, 3, 4, 5];
const HALF_THICKNESS = 0.15;
const HALF_DOOR = 1.2;
const SLOT_HALF_WIDTH = 1.0;
const MIN_GAP = 0.8;
const EDGE_MARGIN = 0.6;
const WALL_OFFSET = 0.05;
const CAPACITIES = [12, 16, 12, 15, 12, 15];
const BAD_INDEXES = [-1, 6, 1.5, NaN, undefined, "0"];

// The spec's tables in plan coordinates: [minX, maxX, minZ, maxZ].
const PLAN_ROOMS = [
  [0, 13, 0, 14],
  [13, 31, 0, 14],
  [31, 44, 0, 14],
  [29, 44, 14, 30],
  [15, 29, 18, 30],
  [0, 15, 14, 30],
];
const PLAN_DOORWAYS = [
  { rooms: [0, 1], x: 13, z: 7, axis: "z" },
  { rooms: [1, 2], x: 31, z: 7, axis: "z" },
  { rooms: [2, 3], x: 37.5, z: 14, axis: "x" },
  { rooms: [3, 4], x: 29, z: 24, axis: "z" },
  { rooms: [4, 5], x: 15, z: 24, axis: "z" },
  { rooms: [5, 0], x: 6.5, z: 14, axis: "x" },
];
const worldX = (planX) => planX - 22;
const worldZ = (planZ) => planZ - 15;

function near(actual, expected, message) {
  assert.ok(Math.abs(actual - expected) < EPS, `${message ?? "value"}: ${actual} ≠ ${expected}`);
}

function slotNormal(slot) {
  return { x: Math.sin(slot.rotationY), z: Math.cos(slot.rotationY) };
}

function length(segment) {
  return Math.hypot(segment.end.x - segment.start.x, segment.end.z - segment.start.z);
}

/** The room side a normal belongs to: its centerline coordinate and the axis it runs along. */
function sideOf(room, normal) {
  if (Math.abs(normal.x) > 0.5) {
    return { runs: "z", across: "x", line: normal.x > 0 ? room.minX : room.maxX, lo: room.minZ, hi: room.maxZ };
  }
  return { runs: "x", across: "z", line: normal.z > 0 ? room.minZ : room.maxZ, lo: room.minX, hi: room.maxX };
}

/** Doorways of room i that are on the given side. */
function doorsOnSide(i, side) {
  return DOORWAYS.filter(
    (d) => d.rooms.includes(i) && d.axis === side.runs && Math.abs(d.center[side.across] - side.line) < EPS
  );
}

test("constants match the spec", () => {
  assert.equal(WALL_THICKNESS, 0.3);
  assert.equal(DOOR_WIDTH, 2.4);
  assert.equal(DOOR_HEIGHT, 3.0);
  assert.equal(CEILING_HEIGHT, 4.5);
  assert.equal(COLLISION_PADDING, 0.15);
});

test("AC1: ROOMS match the plan table in world coordinates", () => {
  assert.equal(ROOMS.length, 6);
  PLAN_ROOMS.forEach(([minX, maxX, minZ, maxZ], index) => {
    assert.deepEqual(ROOMS[index], {
      index,
      minX: worldX(minX),
      maxX: worldX(maxX),
      minZ: worldZ(minZ),
      maxZ: worldZ(maxZ),
      center: { x: worldX((minX + maxX) / 2), z: worldZ((minZ + maxZ) / 2) },
    });
  });
});

test("AC1: DOORWAYS match the doorway table in world coordinates", () => {
  assert.deepEqual(
    DOORWAYS,
    PLAN_DOORWAYS.map(({ rooms, x, z, axis }) => ({
      rooms,
      center: { x: worldX(x), z: worldZ(z) },
      axis,
      width: 2.4,
    }))
  );
});

test("AC1: ROOMS and DOORWAYS are deeply frozen", () => {
  for (const list of [ROOMS, DOORWAYS]) {
    assert.ok(Object.isFrozen(list));
    for (const item of list) {
      assert.ok(Object.isFrozen(item));
      assert.ok(Object.isFrozen(item.center));
    }
  }
  for (const door of DOORWAYS) assert.ok(Object.isFrozen(door.rooms));
});

test("AC1: the plan is mirror-symmetric about x = 0", () => {
  const pairs = [[0, 2], [5, 3], [1, 1], [4, 4]];
  for (const [a, b] of pairs) {
    near(ROOMS[a].minX, -ROOMS[b].maxX, `rooms ${a}/${b} x`);
    near(ROOMS[a].maxX, -ROOMS[b].minX, `rooms ${a}/${b} x`);
    near(ROOMS[a].minZ, ROOMS[b].minZ, `rooms ${a}/${b} z`);
    near(ROOMS[a].maxZ, ROOMS[b].maxZ, `rooms ${a}/${b} z`);
  }
  for (const door of DOORWAYS) {
    const mirrored = DOORWAYS.some(
      (d) =>
        d.axis === door.axis &&
        Math.abs(d.center.x + door.center.x) < EPS &&
        Math.abs(d.center.z - door.center.z) < EPS
    );
    assert.ok(mirrored, `doorway ${door.rooms} has no mirror image`);
  }
});

test("AC2: every doorway lies on a wall both its rooms share", () => {
  for (const door of DOORWAYS) {
    const across = door.axis === "z" ? "X" : "Z";
    const runs = door.axis === "z" ? "Z" : "X";
    const line = door.center[across.toLowerCase()];
    const middle = door.center[door.axis];
    const [a, b] = door.rooms.map((i) => ROOMS[i]);
    const shared =
      (a[`max${across}`] === line && b[`min${across}`] === line) ||
      (b[`max${across}`] === line && a[`min${across}`] === line);
    assert.ok(shared, `doorway ${door.rooms} is not on a shared wall`);
    for (const room of [a, b]) {
      assert.ok(middle - HALF_DOOR > room[`min${runs}`] && middle + HALF_DOOR < room[`max${runs}`]);
    }
  }
});

test("AC2: neighbours form the single loop 0-1-2-3-4-5-0", () => {
  assert.deepEqual(ROOM_INDEXES.map(neighbours), [[1, 5], [0, 2], [1, 3], [2, 4], [3, 5], [0, 4]]);
  assert.ok(!neighbours(1).includes(4) && !neighbours(4).includes(1));
});

test("AC3: no room overlaps another", () => {
  for (const a of ROOMS) {
    for (const b of ROOMS.slice(a.index + 1)) {
      const overlapX = Math.min(a.maxX, b.maxX) - Math.max(a.minX, b.minX);
      const overlapZ = Math.min(a.maxZ, b.maxZ) - Math.max(a.minZ, b.minZ);
      assert.ok(overlapX <= 0 || overlapZ <= 0, `rooms ${a.index} and ${b.index} overlap`);
    }
  }
});

test("AC3: the gap between rooms 1 and 4 is in no room", () => {
  for (let x = 15; x <= 29; x += 0.5) {
    for (let z = 14; z <= 18; z += 0.5) {
      assert.equal(roomIndexAt(worldX(x), worldZ(z)), null, `plan (${x}, ${z})`);
    }
  }
});

test("roomIndexAt finds each room at its center and near its inner corners", () => {
  const inset = HALF_THICKNESS + 0.01;
  for (const room of ROOMS) {
    assert.equal(roomIndexAt(room.center.x, room.center.z), room.index);
    for (const x of [room.minX + inset, room.maxX - inset]) {
      for (const z of [room.minZ + inset, room.maxZ - inset]) {
        assert.equal(roomIndexAt(x, z), room.index);
      }
    }
  }
});

test("roomIndexAt is null in doorway gaps, inside walls, outside and for non-finite input", () => {
  for (const { center } of DOORWAYS) assert.equal(roomIndexAt(center.x, center.z), null);
  assert.equal(roomIndexAt(worldX(0.1), worldZ(7)), null);
  assert.equal(roomIndexAt(worldX(12.9), worldZ(3)), null);
  assert.equal(roomIndexAt(100, 0), null);
  assert.equal(roomIndexAt(NaN, 0), null);
  assert.equal(roomIndexAt(0, Infinity), null);
});

test("wallFaces: offset half the wall thickness into the room, with inward unit normals", () => {
  for (const i of ROOM_INDEXES) {
    const room = ROOMS[i];
    for (const face of wallFaces(i)) {
      assert.equal(face.roomIndex, i);
      assert.equal(Math.hypot(face.normal.x, face.normal.z), 1);
      const { across, line } = sideOf(room, face.normal);
      const expected = line + face.normal[across] * HALF_THICKNESS;
      near(face.start[across], expected, `room ${i} face start`);
      near(face.end[across], expected, `room ${i} face end`);
      assert.ok(length(face) > 0);
    }
  }
});

test("wallFaces: each side is covered from corner to corner except its doorways", () => {
  for (const i of ROOM_INDEXES) {
    const room = ROOMS[i];
    const faces = wallFaces(i);
    for (const normal of [{ x: 1, z: 0 }, { x: -1, z: 0 }, { x: 0, z: 1 }, { x: 0, z: -1 }]) {
      const side = sideOf(room, normal);
      const spans = faces
        .filter((f) => f.normal.x === normal.x && f.normal.z === normal.z)
        .map((f) => [f.start[side.runs], f.end[side.runs]].sort((a, b) => a - b))
        .sort((a, b) => a[0] - b[0]);
      const doors = doorsOnSide(i, side);
      // No extra split where another room's wall meets this one from behind.
      assert.equal(spans.length, doors.length + 1, `room ${i} side ${JSON.stringify(normal)}`);
      near(spans[0][0], side.lo + HALF_THICKNESS);
      near(spans.at(-1)[1], side.hi - HALF_THICKNESS);
      doors.forEach((door) => {
        near(spans[0][1], door.center[side.runs] - HALF_DOOR);
        near(spans[1][0], door.center[side.runs] + HALF_DOOR);
      });
    }
  }
});

test("collisionWalls: 16 axis-aligned segments, none overlapping another", () => {
  const walls = collisionWalls();
  assert.equal(walls.length, 16);
  const spans = walls.map(({ start, end }) => {
    assert.ok(start.x === end.x || start.z === end.z, "axis-aligned");
    const runs = start.x === end.x ? "z" : "x";
    const across = runs === "z" ? "x" : "z";
    return { runs, line: start[across], lo: Math.min(start[runs], end[runs]), hi: Math.max(start[runs], end[runs]) };
  });
  spans.forEach((a, k) => {
    assert.ok(a.hi > a.lo);
    for (const b of spans.slice(k + 1)) {
      if (a.runs !== b.runs || a.line !== b.line) continue;
      assert.ok(a.hi < b.lo || b.hi < a.lo, "collinear segments must not touch");
    }
  });
});

test("collisionWalls: every room side is walled on its centerline except in doorways", () => {
  const walls = collisionWalls();
  const covered = (x, z) =>
    walls.some(
      ({ start, end }) =>
        x >= Math.min(start.x, end.x) - EPS &&
        x <= Math.max(start.x, end.x) + EPS &&
        z >= Math.min(start.z, end.z) - EPS &&
        z <= Math.max(start.z, end.z) + EPS
    );
  for (const room of ROOMS) {
    for (const normal of [{ x: 1, z: 0 }, { x: -1, z: 0 }, { x: 0, z: 1 }, { x: 0, z: -1 }]) {
      const side = sideOf(room, normal);
      const doors = doorsOnSide(room.index, side);
      for (let s = side.lo + 0.05; s < side.hi; s += 0.1) {
        const inDoor = doors.some((d) => Math.abs(s - d.center[side.runs]) < HALF_DOOR);
        const point = side.runs === "z" ? [side.line, s] : [s, side.line];
        assert.equal(covered(...point), !inDoor, `room ${room.index} at ${point}`);
      }
    }
  }
});

test("AC4: slot size, height, offset from the face and facing", () => {
  for (const i of ROOM_INDEXES) {
    const room = ROOMS[i];
    for (const s of hangingSlots(i)) {
      assert.equal(s.maxWidth, 2.0);
      assert.equal(s.maxHeight, 1.4);
      assert.equal(s.y, 1.6);
      const n = slotNormal(s);
      const side = sideOf(room, n);
      const fromCenterline = (s[side.across] - side.line) * Math.round(n[side.across]);
      near(fromCenterline - HALF_THICKNESS, WALL_OFFSET, `room ${i} slot offset`);
      assert.equal(roomIndexAt(s.x + n.x, s.z + n.z), i, "slot must face into its room");
    }
  }
});

test("AC4: slots keep 0.6 m from corners and doorway edges", () => {
  for (const i of ROOM_INDEXES) {
    for (const s of hangingSlots(i)) {
      const side = sideOf(ROOMS[i], slotNormal(s));
      const lo = s[side.runs] - SLOT_HALF_WIDTH;
      const hi = s[side.runs] + SLOT_HALF_WIDTH;
      assert.ok(lo >= side.lo + HALF_THICKNESS + EDGE_MARGIN - EPS, `room ${i}: ${lo}`);
      assert.ok(hi <= side.hi - HALF_THICKNESS - EDGE_MARGIN + EPS, `room ${i}: ${hi}`);
      for (const door of doorsOnSide(i, side)) {
        const c = door.center[side.runs];
        const clear = lo >= c + HALF_DOOR + EDGE_MARGIN - EPS || hi <= c - HALF_DOOR - EDGE_MARGIN + EPS;
        assert.ok(clear, `room ${i}: slot too close to doorway ${door.rooms}`);
      }
    }
  }
});

test("AC4: slots on the same wall are at least 0.8 m apart", () => {
  for (const i of ROOM_INDEXES) {
    const byWall = new Map();
    for (const s of hangingSlots(i)) {
      const side = sideOf(ROOMS[i], slotNormal(s));
      const key = `${side.runs}${side.line}`;
      byWall.set(key, [...(byWall.get(key) ?? []), s[side.runs]]);
    }
    assert.equal(byWall.size, 4, `room ${i} uses all four walls`);
    for (const positions of byWall.values()) {
      positions.sort((a, b) => a - b);
      for (let k = 1; k < positions.length; k++) {
        assert.ok(positions[k] - positions[k - 1] - 2 * SLOT_HALF_WIDTH >= MIN_GAP - EPS, `room ${i}`);
      }
    }
  }
});

test("AC4: slotCapacity per room; bigger rooms hold more", () => {
  assert.deepEqual(ROOM_INDEXES.map(slotCapacity), CAPACITIES);
  assert.ok(slotCapacity(1) > slotCapacity(0));
});

test("hangingSlots: count defaults to capacity and is capped by it", () => {
  for (const i of ROOM_INDEXES) {
    assert.equal(hangingSlots(i).length, CAPACITIES[i]);
    assert.equal(hangingSlots(i, 50).length, CAPACITIES[i]);
    assert.equal(hangingSlots(i, 5).length, 5);
    assert.equal(hangingSlots(i, 0).length, 0);
    assert.equal(hangingSlots(i, -3).length, 0);
  }
});

test("hangingSlots: a small count is spread across walls", () => {
  for (const i of ROOM_INDEXES) {
    const walls = new Set(hangingSlots(i, 4).map((s) => s.rotationY));
    assert.ok(walls.size >= 3, `room ${i} uses ${walls.size} walls`);
  }
});

test("AC6: spawnPoint is inside room 0, 2 m from its west wall, facing the doorway to room 1", () => {
  const spawn = spawnPoint();
  assert.deepEqual(spawn, { x: -20, z: -8, yaw: -Math.PI / 2 });
  assert.equal(roomIndexAt(spawn.x, spawn.z), 0);
  const door = DOORWAYS.find((d) => d.rooms.includes(0) && d.rooms.includes(1));
  const dx = door.center.x - spawn.x;
  const dz = door.center.z - spawn.z;
  const distance = Math.hypot(dx, dz);
  near(-Math.sin(spawn.yaw), dx / distance, "forward x");
  near(-Math.cos(spawn.yaw), dz / distance, "forward z");
});

test("room functions reject an invalid room index", () => {
  for (const bad of BAD_INDEXES) {
    for (const fn of [wallFaces, hangingSlots, slotCapacity, neighbours]) {
      assert.throws(() => fn(bad), RangeError, `${fn.name}(${String(bad)})`);
    }
  }
});

test("returned data can be changed without affecting later calls", () => {
  wallFaces(0)[0].start.x = 999;
  collisionWalls()[0].start.x = 999;
  hangingSlots(0)[0].x = 999;
  neighbours(0).push(999);
  spawnPoint().x = 999;
  assert.ok(wallFaces(0).every((f) => f.start.x !== 999));
  assert.ok(collisionWalls().every((w) => w.start.x !== 999));
  assert.ok(hangingSlots(0).every((s) => s.x !== 999));
  assert.deepEqual(neighbours(0), [1, 5]);
  assert.equal(spawnPoint().x, -20);
});

test("fitInSlot is available from floor-plan.js", () => {
  assert.equal(fitInSlot, layout.fitInSlot);
});

test("the old straight-line layout is gone", () => {
  assert.deepEqual(Object.keys(layout), ["fitInSlot", "pictureSize", "sizeVariation"]);
  assert.deepEqual(Object.keys(roomsState), ["clampDt"]);
});
