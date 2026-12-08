// SPEC-01 AC3: the visitor (a circle on the XZ plane) can't pass walls, slides along
// them, passes doorways, and large steps don't tunnel. Meters; rooms along −Z.
import { test } from "node:test";
import assert from "node:assert/strict";
import { resolveMovement } from "../scripts/gallery/core/collision.js";
import { roomLayout } from "../scripts/gallery/core/layout.js";

const EPS = 1e-9;
const RADIUS = 0.35;
const { walls: GALLERY_WALLS } = roomLayout(5);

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
  const out = resolveMovement({ x: 0, z: -6 }, { x: 1, z: -5 }, GALLERY_WALLS);
  assert.deepEqual(out, { x: 1, z: -5 });
});

test("walking through a doorway's center succeeds", () => {
  const out = resolveMovement({ x: 0, z: -10 }, { x: 0, z: -14 }, GALLERY_WALLS);
  assert.ok(Math.abs(out.x) < EPS && Math.abs(out.z + 14) < EPS, JSON.stringify(out));
});

test("walking through every doorway along the gallery succeeds", () => {
  let pos = { x: 0, z: -2 };
  while (pos.z > -58) {
    pos = resolveMovement(pos, { x: pos.x, z: pos.z - 0.05 }, GALLERY_WALLS);
  }
  assert.ok(Math.abs(pos.x) < EPS);
});

test("a 2 m step toward a wall does not pass through it", () => {
  const out = resolveMovement({ x: 5.5, z: -6 }, { x: 7.5, z: -6 }, [EAST_WALL]);
  assert.ok(out.x <= 6 - RADIUS + EPS, `x=${out.x}`);
  assert.ok(distanceToWall(out, EAST_WALL) >= RADIUS - EPS);
});

test("a 2 m step into the shared wall beside a doorway does not pass through it", () => {
  const out = resolveMovement({ x: 3, z: -11 }, { x: 3, z: -13 }, GALLERY_WALLS);
  assert.ok(Math.abs(out.z - (-12 + RADIUS)) < EPS, `z=${out.z}`);
  assert.ok(Math.abs(out.x - 3) < EPS);
});

test("a 10 m step into an outer wall does not pass through it", () => {
  const out = resolveMovement({ x: 0, z: -6 }, { x: 10, z: -6 }, GALLERY_WALLS);
  assert.ok(Math.abs(out.x - (6 - RADIUS)) < EPS, `x=${out.x}`);
});

test("pushing into a room corner stops at radius from both walls", () => {
  const out = resolveMovement({ x: 5, z: -1 }, { x: 7, z: 1 }, GALLERY_WALLS);
  assert.ok(Math.abs(out.x - (6 - RADIUS)) < 1e-6, `x=${out.x}`);
  assert.ok(Math.abs(out.z - -RADIUS) < 1e-6, `z=${out.z}`);
});

test("custom radius is respected", () => {
  const out = resolveMovement({ x: 5, z: -6 }, { x: 7, z: -6 }, [EAST_WALL], 0.5);
  assert.ok(Math.abs(out.x - 5.5) < EPS);
});

test("random walk never ends closer than radius to any wall or leaves the gallery", () => {
  let seed = 12345;
  const rand = () => {
    seed = (seed * 1103515245 + 12345) % 2147483648;
    return seed / 2147483648;
  };
  let pos = { x: 0, z: -3 };
  for (let i = 0; i < 5000; i++) {
    const angle = rand() * Math.PI * 2;
    const len = rand() < 0.1 ? rand() * 4 : rand() * 0.3;
    const to = { x: pos.x + Math.cos(angle) * len, z: pos.z + Math.sin(angle) * len };
    pos = resolveMovement(pos, to, GALLERY_WALLS);
    assert.ok(minDistance(pos, GALLERY_WALLS) >= RADIUS - 1e-6, `step ${i}: ${JSON.stringify(pos)}`);
    assert.ok(pos.x > -6 && pos.x < 6 && pos.z < 0 && pos.z > -60, `step ${i} left the gallery`);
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
