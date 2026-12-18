// SPEC-16 v2 (owner feedback): a few model visitors walking between paintings, routed around benches.
import { test } from "node:test";
import assert from "node:assert/strict";
import { ROOMS, collisionWalls, roomIndexAt } from "../scripts/gallery/core/floor-plan.js";
import { benchRect, benchWalls, furniturePlacements } from "../scripts/gallery/core/furniture.js";
import {
  BENCH_MARGIN, MODELS, PLAYER_SPACE, ROOM_VISITORS, VIEW_DISTANCE, VISITOR_RADIUS,
  benchRects, createRandom, planVisitors, playerFocus, routeAround, segmentHitsRect, stepVisitor, viewingSpots,
} from "../scripts/gallery/core/visitors.js";

const ALL_ROOMS = ROOMS.map((room) => room.index);

function world(visitors, player = { x: 999, z: 999 }, focus = { focusRoom: -1, focusSlot: -1 }) {
  return {
    walls: [...collisionWalls(), ...benchWalls()],
    player,
    ...focus,
    spots: new Map(ALL_ROOMS.map((i) => [i, viewingSpots(i)])),
    benches: new Map(ALL_ROOMS.map((i) => [i, benchRects(i)])),
    others: visitors,
  };
}

function simulate(seed, seconds, player, onStep = () => {}) {
  let visitors = planVisitors(seed);
  const dt = 1 / 30;
  for (let t = 0; t < seconds; t += dt) {
    visitors = visitors.map((v, k) => stepVisitor(v, dt, world(visitors.filter((_, j) => j !== k), player)));
    onStep(visitors);
  }
  return visitors;
}

const insideBench = (p) => furniturePlacements().some((placement) => {
  const r = benchRect(placement);
  const m = VISITOR_RADIUS * 0.5;
  return p.x > r.minX - m && p.x < r.maxX + m && p.z > r.minZ - m && p.z < r.maxZ + m;
});

test("viewing spots sit inside their room, clear of benches", () => {
  for (const index of ALL_ROOMS) {
    const spots = viewingSpots(index);
    assert.ok(spots.length >= 8, `room ${index}`);
    for (const spot of spots) {
      assert.equal(roomIndexAt(spot.x, spot.z), index);
      assert.ok(!insideBench(spot));
    }
  }
});

test("a small crowd: 4 to 8 visitors in all, models from the set, same for the same seed", () => {
  const visitors = planVisitors(42);
  const total = ROOM_VISITORS.reduce((a, b) => a + b, 0);
  assert.equal(visitors.length, total);
  assert.ok(total >= 4 && total <= 8);
  for (const v of visitors) {
    assert.ok(MODELS.includes(v.model));
    assert.ok(v.scale > 0.95 && v.scale < 1.05);
  }
  assert.deepEqual(planVisitors(42), visitors);
});

test("a segment through a bench is caught; one beside it is not", () => {
  const rect = { minX: 0, maxX: 2, minZ: 0, maxZ: 1 };
  assert.equal(segmentHitsRect({ x: -1, z: 0.5 }, { x: 3, z: 0.5 }, rect), true);
  assert.equal(segmentHitsRect({ x: -1, z: 2 }, { x: 3, z: 2 }, rect), false);
  assert.equal(segmentHitsRect({ x: 1, z: -1 }, { x: 1, z: -0.5 }, rect), false);
});

test("routes go round benches through clear corners", () => {
  const rect = { minX: 0, maxX: 2, minZ: 0, maxZ: 1 };
  const from = { x: -1, z: 0.5 };
  const to = { x: 3, z: 0.5 };
  const path = routeAround(from, to, [rect]);
  assert.ok(path.length >= 2);
  const points = [from, ...path];
  for (let i = 0; i < points.length - 1; i += 1) {
    assert.equal(segmentHitsRect(points[i], points[i + 1], rect), false);
  }
  assert.deepEqual(routeAround({ x: -1, z: 3 }, { x: 3, z: 3 }, [rect]), [{ x: 3, z: 3 }]);
});

test("two minutes of walking: in their rooms, never inside a bench, never stuck", () => {
  const moved = new Map();
  let first = null;
  simulate(7, 120, undefined, (visitors) => {
    first ??= visitors.map((v) => ({ x: v.x, z: v.z }));
    for (const v of visitors) {
      assert.equal(roomIndexAt(v.x, v.z), v.roomIndex);
      assert.ok(!insideBench(v), `visitor ${v.id} inside a bench at ${v.x.toFixed(2)},${v.z.toFixed(2)}`);
      moved.set(v.id, Math.max(moved.get(v.id) ?? 0, Math.hypot(v.x - first[v.id].x, v.z - first[v.id].z)));
    }
  });
  for (const [id, distance] of moved) assert.ok(distance > 1, `visitor ${id} never left its spot`);
});

test("visitors keep their distance from the player", () => {
  const room = ROOMS[0];
  const player = { x: (room.minX + room.maxX) / 2, z: (room.minZ + room.maxZ) / 2 };
  const visitors = simulate(3, 60, player);
  for (const v of visitors.filter((v) => v.roomIndex === 0 && v.mode === "walking")) {
    assert.ok(Math.hypot(v.x - player.x, v.z - player.z) > PLAYER_SPACE * 0.6);
  }
});

test("the player's focus picks the painting in front of them", () => {
  const spots = viewingSpots(0);
  const spot = spots[0];
  const px = spot.x + Math.sin(spot.yaw) * (VIEW_DISTANCE - 0.5);
  const pz = spot.z + Math.cos(spot.yaw) * (VIEW_DISTANCE - 0.5);
  const yaw = Math.atan2(-Math.sin(spot.yaw), -Math.cos(spot.yaw));
  const focus = playerFocus({ x: spot.x, z: spot.z, yaw }, spots);
  assert.equal(focus, spot.slot);
  assert.ok(Number.isFinite(px) && Number.isFinite(pz));
});

test("a visitor whose painting the player looks at moves on", () => {
  const [v] = planVisitors(9).filter((visitor) => visitor.mode === "viewing");
  const next = stepVisitor({ ...v, timer: 100 }, 0.1, world([], undefined, { focusRoom: v.roomIndex, focusSlot: v.target.slot }));
  assert.equal(next.mode, "walking");
});

test("random numbers repeat for a seed", () => {
  const a = createRandom(5);
  const b = createRandom(5);
  assert.equal(a(), b());
  assert.ok(BENCH_MARGIN > VISITOR_RADIUS);
});
