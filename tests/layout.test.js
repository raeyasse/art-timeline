// SPEC-01 AC2: rooms, doorways, hanging slots and painting fit.
// Meters, +Y up, rooms along −Z; room i spans z ∈ [−(i+1)·12, −i·12], x ∈ [−6, 6].
import { test } from "node:test";
import assert from "node:assert/strict";
import { ROOM, roomLayout, hangingSlots, fitInSlot } from "../scripts/gallery/core/layout.js";

const EPS = 1e-9;
const ROOM_COUNT = 5;
const SLOT_HALF_WIDTH = 1.0;
const MIN_GAP = 0.8;
const EDGE_MARGIN = 0.6;
const WALL_OFFSET = 0.02;

/** Unit normal the slot faces, from rotationY (+Z plane rotated about +Y). */
function slotNormal(slot) {
  return { x: Math.sin(slot.rotationY), z: Math.cos(slot.rotationY) };
}

/** Position along the wall (tangent axis) for a slot. */
function along(slot) {
  const n = slotNormal(slot);
  return -n.z * slot.x + n.x * slot.z;
}

function wallKey(slot) {
  const n = slotNormal(slot);
  return `${Math.round(n.x)},${Math.round(n.z)}`;
}

function roomBounds(i) {
  return { minX: -6, maxX: 6, minZ: -(i + 1) * 12, maxZ: -i * 12 };
}

test("ROOM constants match the spec", () => {
  assert.deepEqual({ ...ROOM }, { width: 12, depth: 12, height: 4.5, doorWidth: 2.4 });
  assert.ok(Object.isFrozen(ROOM));
});

test("roomLayout(5): five rooms along −Z centered on x = 0", () => {
  const { rooms } = roomLayout(ROOM_COUNT);
  assert.equal(rooms.length, 5);
  rooms.forEach((room, i) => {
    assert.deepEqual(room, { x: 0, z: -(i * 12) - 6, w: 12, d: 12 });
  });
});

test("roomLayout(5): four doorways centered in the shared walls", () => {
  const { doorways } = roomLayout(ROOM_COUNT);
  assert.equal(doorways.length, 4);
  doorways.forEach((door, i) => {
    assert.deepEqual(door, { x: 0, z: -(i + 1) * 12, w: 2.4, d: 0 });
  });
});

test("roomLayout(1): no doorways", () => {
  const { rooms, doorways } = roomLayout(1);
  assert.equal(rooms.length, 1);
  assert.equal(doorways.length, 0);
});

test("roomLayout: outer end walls are closed (one full-width segment)", () => {
  const { walls } = roomLayout(ROOM_COUNT);
  for (const z of [0, -60]) {
    const atZ = walls.filter((w) => Math.abs(w.start.z - z) < EPS && Math.abs(w.end.z - z) < EPS);
    assert.equal(atZ.length, 1, `wall at z=${z}`);
    assert.equal(Math.abs(atZ[0].end.x - atZ[0].start.x), 12);
  }
});

test("roomLayout: shared walls appear once per room with opposite normals and a doorway gap", () => {
  const { walls } = roomLayout(ROOM_COUNT);
  for (let i = 1; i < ROOM_COUNT; i++) {
    const z = -i * 12;
    const atZ = walls.filter((w) => Math.abs(w.start.z - z) < EPS && Math.abs(w.end.z - z) < EPS);
    assert.equal(atZ.length, 4, `segments at z=${z}`);
    assert.equal(atZ.filter((w) => w.normal.z === 1).length, 2);
    assert.equal(atZ.filter((w) => w.normal.z === -1).length, 2);
    for (const w of atZ) {
      const lo = Math.min(w.start.x, w.end.x);
      const hi = Math.max(w.start.x, w.end.x);
      assert.ok(hi <= -1.2 + EPS || lo >= 1.2 - EPS, "segment must not cover the doorway");
      assert.ok(Math.abs(hi - lo - 4.8) < EPS);
    }
  }
});

test("roomLayout: every wall normal is a unit vector pointing into a room", () => {
  const { walls, rooms } = roomLayout(ROOM_COUNT);
  for (const w of walls) {
    assert.equal(Math.hypot(w.normal.x, w.normal.z), 1);
    const mid = { x: (w.start.x + w.end.x) / 2, z: (w.start.z + w.end.z) / 2 };
    const probe = { x: mid.x + w.normal.x * 0.1, z: mid.z + w.normal.z * 0.1 };
    const inside = rooms.some(
      (r) => Math.abs(probe.x - r.x) < r.w / 2 && Math.abs(probe.z - r.z) < r.d / 2
    );
    assert.ok(inside, `normal of wall at ${JSON.stringify(mid)} points outside`);
  }
});

test("hangingSlots: 12 slots per room in a 5-room gallery", () => {
  for (let i = 0; i < ROOM_COUNT; i++) {
    assert.equal(hangingSlots(i, ROOM_COUNT).length, 12, `room ${i}`);
  }
});

test("hangingSlots: slot size, height and wall offset", () => {
  for (let i = 0; i < ROOM_COUNT; i++) {
    const b = roomBounds(i);
    for (const s of hangingSlots(i, ROOM_COUNT)) {
      assert.equal(s.maxWidth, 2.0);
      assert.equal(s.maxHeight, 1.4);
      assert.equal(s.y, 1.6);
      const distToWall = Math.min(s.x - b.minX, b.maxX - s.x, s.z - b.minZ, b.maxZ - s.z);
      assert.ok(Math.abs(distToWall - WALL_OFFSET) < EPS, `offset ${distToWall}`);
    }
  }
});

test("hangingSlots: every slot is inside its room and faces into it", () => {
  for (let i = 0; i < ROOM_COUNT; i++) {
    const b = roomBounds(i);
    const center = { x: 0, z: -(i * 12) - 6 };
    for (const s of hangingSlots(i, ROOM_COUNT)) {
      const n = slotNormal(s);
      const tx = -n.z;
      const tz = n.x;
      for (const sign of [-1, 1]) {
        const ex = s.x + sign * tx * SLOT_HALF_WIDTH;
        const ez = s.z + sign * tz * SLOT_HALF_WIDTH;
        // Inside the room on both axes; the corner margin applies along the wall only.
        const mx = Math.abs(tx) > 0.5 ? EDGE_MARGIN : 0;
        const mz = Math.abs(tz) > 0.5 ? EDGE_MARGIN : 0;
        assert.ok(ex >= b.minX + mx - EPS && ex <= b.maxX - mx + EPS, `x ${ex}`);
        assert.ok(ez >= b.minZ + mz - EPS && ez <= b.maxZ - mz + EPS, `z ${ez}`);
      }
      const toCenter = (center.x - s.x) * n.x + (center.z - s.z) * n.z;
      assert.ok(toCenter > 0, "slot must face into the room");
    }
  }
});

test("hangingSlots: no slot on or near a doorway", () => {
  for (let i = 0; i < ROOM_COUNT; i++) {
    const doorZs = [];
    if (i > 0) doorZs.push(-i * 12);
    if (i < ROOM_COUNT - 1) doorZs.push(-(i + 1) * 12);
    for (const s of hangingSlots(i, ROOM_COUNT)) {
      const onDoorWall = doorZs.some((z) => Math.abs(Math.abs(s.z - z) - WALL_OFFSET) < EPS);
      if (!onDoorWall) continue;
      const nearEdge = Math.abs(s.x) - SLOT_HALF_WIDTH;
      assert.ok(nearEdge >= ROOM.doorWidth / 2 + EDGE_MARGIN - EPS, `slot x=${s.x} too close to doorway`);
    }
  }
});

test("hangingSlots: no overlaps and at least 0.8 m between slots on a wall", () => {
  for (let i = 0; i < ROOM_COUNT; i++) {
    const byWall = new Map();
    for (const s of hangingSlots(i, ROOM_COUNT)) {
      const key = wallKey(s);
      if (!byWall.has(key)) byWall.set(key, []);
      byWall.get(key).push(along(s));
    }
    for (const positions of byWall.values()) {
      positions.sort((a, b) => a - b);
      for (let k = 1; k < positions.length; k++) {
        const gap = positions[k] - positions[k - 1] - 2 * SLOT_HALF_WIDTH;
        assert.ok(gap >= MIN_GAP - EPS, `gap ${gap} in room ${i}`);
      }
    }
  }
});

test("hangingSlots: count is capped at wall capacity", () => {
  assert.equal(hangingSlots(2, ROOM_COUNT, 50).length, 12);
  assert.equal(hangingSlots(0, ROOM_COUNT, 50).length, 14);
  assert.equal(hangingSlots(0, 1, 50).length, 16);
  assert.equal(hangingSlots(2, ROOM_COUNT, 0).length, 0);
});

test("hangingSlots: a small count is spread across walls", () => {
  const slots = hangingSlots(2, ROOM_COUNT, 4);
  assert.equal(slots.length, 4);
  assert.ok(new Set(slots.map(wallKey)).size >= 3);
});

test("roomLayout and hangingSlots reject out-of-range arguments", () => {
  for (const bad of [0, -1, 2.5, NaN]) {
    assert.throws(() => roomLayout(bad), RangeError);
    assert.throws(() => hangingSlots(0, bad), RangeError);
  }
  assert.throws(() => hangingSlots(5, ROOM_COUNT), RangeError);
  assert.throws(() => hangingSlots(-1, ROOM_COUNT), RangeError);
});

test("hangingSlots: deterministic", () => {
  assert.deepEqual(hangingSlots(3, ROOM_COUNT), hangingSlots(3, ROOM_COUNT));
});

test("fitInSlot preserves aspect within 1% and never exceeds the slot", () => {
  const slot = hangingSlots(1, ROOM_COUNT)[0];
  for (const aspect of [0.3, 0.5, 0.75, 1, 1.4286, 1.5, 2.5, 3]) {
    const { width, height } = fitInSlot(aspect, slot);
    assert.ok(Math.abs(width / height - aspect) / aspect < 0.01, `aspect ${aspect}`);
    assert.ok(width <= slot.maxWidth + EPS && height <= slot.maxHeight + EPS);
    const touches = Math.abs(width - slot.maxWidth) < EPS || Math.abs(height - slot.maxHeight) < EPS;
    assert.ok(touches, `aspect ${aspect} should fill one dimension`);
  }
});

test("fitInSlot clamps extreme aspects to [0.3, 3]", () => {
  const slot = { maxWidth: 2, maxHeight: 1.4 };
  const thin = fitInSlot(0.1, slot);
  assert.ok(Math.abs(thin.width / thin.height - 0.3) < 1e-6);
  const wide = fitInSlot(10, slot);
  assert.ok(Math.abs(wide.width / wide.height - 3) < 1e-6);
});

test("fitInSlot treats NaN, 0 and negative aspects as 1", () => {
  const slot = { maxWidth: 2, maxHeight: 1.4 };
  for (const bad of [NaN, 0, -2, Infinity, undefined]) {
    assert.deepEqual(fitInSlot(bad, slot), { width: 1.4, height: 1.4 }, `aspect ${bad}`);
  }
});
