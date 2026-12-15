// SPEC-01 AC3: the visitor (a circle on the XZ plane) can't pass walls, slides along
// them, passes doorways, and large steps don't tunnel. SPEC-05a AC5: the same on the six-room
// floor plan, where the radius is padded by half the wall thickness. Meters.
import { test } from "node:test";
import assert from "node:assert/strict";
import { resolveMovement } from "../scripts/gallery/core/collision.js";
import {
  COLLISION_PADDING,
  DOORWAYS,
  ROOMS,
  collisionWalls,
  roomIndexAt,
  spawnPoint,
  wallFaces,
} from "../scripts/gallery/core/floor-plan.js";

const EPS = 1e-9;
const RADIUS = 0.35;
const PADDED_RADIUS = RADIUS + COLLISION_PADDING;
const GALLERY_WALLS = collisionWalls();

function wall(x1, z1, x2, z2) {
  return { start: { x: x1, z: z1 }, end: { x: x2, z: z2 }, normal: { x: 0, z: 0 } };
}

/** Independent point-to-segment distance for checking results. */
function distanceToWall(p, w) {
  const dx = w.end.x - w.start.x;
  const dz = w.end.z - w.start.z;
  const t = Math.max(0, Math.min(1, ((p.x - w.start.x) * dx + (p.z - w.start.z) * dz) / (dx * dx + dz * dz)));
  return Math.hypot(p.x - (w.start.x + t * dx), p.z - (w.start.z + t * dz));
}

function minDistance(p, walls) {
  return Math.min(...walls.map((w) => distanceToWall(p, w)));
}

const EAST_WALL = wall(6, 0, 6, -12);

test("walking straight into a wall stops at radius", () => {
  const out = resolveMovement({ x: 5, z: -6 }, { x: 7, z: -6 }, [EAST_WALL]);
  assert.ok(Math.abs(out.x - (6 - RADIUS)) < EPS, `x=${out.x}`);
  assert.ok(Math.abs(out.z + 6) < EPS);
});

test("walking diagonally into a wall slides along it", () => {
  const out = resolveMovement({ x: 5, z: -6 }, { x: 6.5, z: -7 }, [EAST_WALL]);
  assert.ok(Math.abs(out.x - (6 - RADIUS)) < EPS, `x=${out.x}`);
  assert.ok(Math.abs(out.z + 7) < EPS, `z=${out.z}`);
});

test("moving freely away from walls is unchanged", () => {
  const out = resolveMovement({ x: 0, z: -8 }, { x: 1, z: -7 }, GALLERY_WALLS, PADDED_RADIUS);
  assert.deepEqual(out, { x: 1, z: -7 });
});

test("AC5: walking through every doorway's center succeeds in both directions", () => {
  for (const { rooms, center, axis } of DOORWAYS) {
    const [dx, dz] = axis === "z" ? [2, 0] : [0, 2];
    const a = { x: center.x - dx, z: center.z - dz };
    const b = { x: center.x + dx, z: center.z + dz };
    assert.deepEqual([roomIndexAt(a.x, a.z), roomIndexAt(b.x, b.z)].sort(), [...rooms].sort());
    assert.deepEqual(resolveMovement(a, b, GALLERY_WALLS, PADDED_RADIUS), b, `doorway ${rooms}`);
    assert.deepEqual(resolveMovement(b, a, GALLERY_WALLS, PADDED_RADIUS), a, `doorway ${rooms} back`);
  }
});

test("AC5: the whole loop 0-1-2-3-4-5-0 can be walked in small steps", () => {
  const { x, z } = spawnPoint();
  let pos = { x, z };
  const visited = [0];
  const targets = DOORWAYS.flatMap((door, i) => [door.center, ROOMS[(i + 1) % ROOMS.length].center]);
  for (const target of targets) {
    for (let n = 0; n < 1000 && Math.hypot(target.x - pos.x, target.z - pos.z) > EPS; n++) {
      const distance = Math.hypot(target.x - pos.x, target.z - pos.z);
      const k = Math.min(1, 0.05 / distance);
      const to = { x: pos.x + (target.x - pos.x) * k, z: pos.z + (target.z - pos.z) * k };
      pos = resolveMovement(pos, to, GALLERY_WALLS, PADDED_RADIUS);
      const room = roomIndexAt(pos.x, pos.z);
      if (room !== null && room !== visited.at(-1)) visited.push(room);
    }
    assert.ok(Math.hypot(target.x - pos.x, target.z - pos.z) <= EPS, `stuck at ${JSON.stringify(pos)}`);
  }
  assert.deepEqual(visited, [0, 1, 2, 3, 4, 5, 0]);
});

test("AC5: walking into any wall of any room stops 0.5 m from its centerline", () => {
  for (const { index } of ROOMS) {
    for (const { start, end, normal } of wallFaces(index)) {
      for (const t of [0.2, 0.5, 0.8]) {
        const face = { x: start.x + (end.x - start.x) * t, z: start.z + (end.z - start.z) * t };
        for (const step of [1, 4, 10]) {
          const from = { x: face.x + normal.x, z: face.z + normal.z };
          const to = { x: from.x - normal.x * step, z: from.z - normal.z * step };
          const out = resolveMovement(from, to, GALLERY_WALLS, PADDED_RADIUS);
          const label = `room ${index}, step ${step}: ${JSON.stringify(out)}`;
          assert.ok(Math.abs(minDistance(out, GALLERY_WALLS) - 0.5) < 1e-6, label);
          assert.equal(roomIndexAt(out.x, out.z), index, label);
        }
      }
    }
  }
});

test("a 2 m step toward a wall does not pass through it", () => {
  const out = resolveMovement({ x: 5.5, z: -6 }, { x: 7.5, z: -6 }, [EAST_WALL]);
  assert.ok(out.x <= 6 - RADIUS + EPS, `x=${out.x}`);
  assert.ok(distanceToWall(out, EAST_WALL) >= RADIUS - EPS);
});

test("pushing into a room corner stops at the padded radius from both walls", () => {
  const { minX, minZ } = ROOMS[0];
  const from = { x: minX + 1, z: minZ + 1 };
  const out = resolveMovement(from, { x: minX - 1, z: minZ - 1 }, GALLERY_WALLS, PADDED_RADIUS);
  assert.ok(Math.abs(out.x - (minX + 0.5)) < 1e-6, `x=${out.x}`);
  assert.ok(Math.abs(out.z - (minZ + 0.5)) < 1e-6, `z=${out.z}`);
});

test("custom radius is respected", () => {
  const out = resolveMovement({ x: 5, z: -6 }, { x: 7, z: -6 }, [EAST_WALL], 0.5);
  assert.ok(Math.abs(out.x - 5.5) < EPS);
});

test("random walk never ends closer than the padded radius to any wall or leaves the gallery", () => {
  let seed = 12345;
  const rand = () => {
    seed = (seed * 1103515245 + 12345) % 2147483648;
    return seed / 2147483648;
  };
  let pos = { x: -20, z: -8 };
  for (let i = 0; i < 5000; i++) {
    const angle = rand() * Math.PI * 2;
    const len = rand() < 0.1 ? rand() * 4 : rand() * 0.3;
    const to = { x: pos.x + Math.cos(angle) * len, z: pos.z + Math.sin(angle) * len };
    pos = resolveMovement(pos, to, GALLERY_WALLS, PADDED_RADIUS);
    assert.ok(minDistance(pos, GALLERY_WALLS) >= PADDED_RADIUS - 1e-6, `step ${i}: ${JSON.stringify(pos)}`);
    const inside = ROOMS.some((r) => pos.x >= r.minX && pos.x <= r.maxX && pos.z >= r.minZ && pos.z <= r.maxZ);
    assert.ok(inside, `step ${i} left the gallery`);
  }
});

test("does not mutate its inputs", () => {
  const from = { x: 5, z: -6 };
  const to = { x: 7, z: -6 };
  resolveMovement(from, to, [EAST_WALL]);
  assert.deepEqual(from, { x: 5, z: -6 });
  assert.deepEqual(to, { x: 7, z: -6 });
});

test("a non-finite target returns the start position", () => {
  for (const bad of [{ x: NaN, z: 0 }, { x: 0, z: Infinity }]) {
    assert.deepEqual(resolveMovement({ x: 1, z: -2 }, bad, GALLERY_WALLS), { x: 1, z: -2 });
  }
});

test("no walls: target is returned as is", () => {
  assert.deepEqual(resolveMovement({ x: 0, z: 0 }, { x: 3, z: -4 }, []), { x: 3, z: -4 });
});
