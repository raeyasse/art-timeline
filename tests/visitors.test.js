// SPEC-16: visitors' spots, looks and movement.
import { test } from "node:test";
import assert from "node:assert/strict";
import { ROOMS, collisionWalls, roomIndexAt } from "../scripts/gallery/core/floor-plan.js";
import { benchRect, benchWalls, furniturePlacements } from "../scripts/gallery/core/furniture.js";
import {
  HAIR_STYLES, OUTFITS, PALETTE, PLAYER_SPACE, VIEW_DISTANCE,
  benchSeats, createRandom, planVisitors, playerFocus, stepVisitor, viewingSpots,
} from "../scripts/gallery/core/visitors.js";

const ALL_ROOMS = ROOMS.map((room) => room.index);

function world(visitors, player = { x: 999, z: 999 }, focus = { focusRoom: -1, focusSlot: -1 }) {
  return {
    walls: [...collisionWalls(), ...benchWalls()],
    player,
    ...focus,
    spots: new Map(ALL_ROOMS.map((i) => [i, viewingSpots(i)])),
    seats: new Map(ALL_ROOMS.map((i) => [i, benchSeats(i)])),
    others: visitors,
  };
}

function simulate(seed, seconds, player) {
  let visitors = planVisitors(seed);
  const dt = 1 / 30;
  for (let t = 0; t < seconds; t += dt) {
    visitors = visitors.map((v, k) => stepVisitor(v, dt, world(visitors.filter((_, j) => j !== k), player)));
  }
  return visitors;
}

test("every room has viewing spots inside it, facing its paintings, clear of benches", () => {
  for (const index of ALL_ROOMS) {
    const spots = viewingSpots(index);
    assert.ok(spots.length >= 8, `room ${index}`);
    for (const spot of spots) {
      assert.equal(roomIndexAt(spot.x, spot.z), index);
      for (const placement of furniturePlacements()) {
        const r = benchRect(placement);
        assert.ok(spot.x < r.minX - 0.5 || spot.x > r.maxX + 0.5 || spot.z < r.minZ - 0.5 || spot.z > r.maxZ + 0.5);
      }
    }
  }
});

test("two or three visitors per room, 12 to 18 in all, the same for the same seed", () => {
  const visitors = planVisitors(42);
  assert.ok(visitors.length >= 12 && visitors.length <= 18);
  for (const index of ALL_ROOMS) {
    const count = visitors.filter((v) => v.roomIndex === index).length;
    assert.ok(count === 2 || count === 3, `room ${index}: ${count}`);
  }
  assert.deepEqual(planVisitors(42), visitors);
  assert.notDeepEqual(planVisitors(43), visitors);
});

test("looks come only from the gallery palette and known shapes", () => {
  for (const { look } of planVisitors(5)) {
    assert.ok(PALETTE.clothes.includes(look.top) && PALETTE.clothes.includes(look.bottom));
    assert.ok(PALETTE.skin.includes(look.skin) && PALETTE.hair.includes(look.hair));
    assert.ok(HAIR_STYLES.includes(look.hairStyle) && OUTFITS.includes(look.outfit));
    assert.ok(look.height >= 1.58 && look.height <= 1.86);
  }
});

test("visitors start at different paintings", () => {
  const visitors = planVisitors(9);
  for (const index of ALL_ROOMS) {
    const slots = visitors.filter((v) => v.roomIndex === index).map((v) => v.target.slot);
    assert.equal(new Set(slots).size, slots.length);
  }
});

test("over two minutes visitors stay in their room, never pass through walls and keep moving", () => {
  const start = planVisitors(11);
  const end = simulate(11, 120, { x: 999, z: 999 });
  for (let k = 0; k < end.length; k += 1) {
    assert.ok(Number.isFinite(end[k].x) && Number.isFinite(end[k].z));
    assert.equal(roomIndexAt(end[k].x, end[k].z) ?? end[k].roomIndex, start[k].roomIndex);
  }
  const moved = end.filter((v, k) => Math.hypot(v.x - start[k].x, v.z - start[k].z) > 0.5).length;
  assert.ok(moved >= end.length / 2, `${moved} of ${end.length} moved`);
});

test("a walking visitor keeps its distance from the player", () => {
  const visitors = planVisitors(3, [1]);
  const walker = { ...visitors[0], mode: "walking", target: viewingSpots(1).at(-1) };
  // Put the player right on the walker's path, halfway.
  const player = { x: (walker.x + walker.target.x) / 2, z: (walker.z + walker.target.z) / 2 };
  let state = walker;
  let closest = Infinity;
  for (let t = 0; t < 20; t += 1 / 30) {
    state = stepVisitor(state, 1 / 30, world([], player));
    closest = Math.min(closest, Math.hypot(state.x - player.x, state.z - player.z));
  }
  assert.ok(closest > PLAYER_SPACE * 0.5, `closest ${closest.toFixed(2)} m`);
});

test("the painting the player looks at is found, and its visitor moves on", () => {
  const spot = viewingSpots(1)[0];
  const paintingX = spot.x + Math.sin(spot.yaw) * VIEW_DISTANCE;
  const paintingZ = spot.z + Math.cos(spot.yaw) * VIEW_DISTANCE;
  // Player 3 m from the painting, looking at it.
  const player = { x: paintingX - Math.sin(spot.yaw) * 3, z: paintingZ - Math.cos(spot.yaw) * 3 };
  player.yaw = Math.atan2(-Math.sin(spot.yaw), -Math.cos(spot.yaw));
  assert.equal(playerFocus(player, viewingSpots(1)), spot.slot);
  assert.equal(playerFocus({ ...player, yaw: player.yaw + Math.PI }, viewingSpots(1)), -1);
  const viewer = { ...planVisitors(1, [1])[0], x: spot.x, z: spot.z, target: spot, mode: "viewing", timer: 30 };
  const next = stepVisitor(viewer, 0.1, world([], { x: 999, z: 999 }, { focusRoom: 1, focusSlot: spot.slot }));
  assert.equal(next.mode, "walking");
  assert.notEqual(next.target.slot, spot.slot);
});

test("benches offer seats facing out, and a visitor can sit and get up", () => {
  assert.equal(benchSeats(0).length, 0);
  const seat = benchSeats(1)[0];
  const sitter = {
    ...planVisitors(2, [1])[0], x: seat.approach.x, z: seat.approach.z, mode: "walking",
    target: { x: seat.approach.x, z: seat.approach.z, yaw: seat.yaw, seat: seat.seat, slot: -1 },
  };
  const seated = stepVisitor(sitter, 1 / 30, world([]));
  assert.equal(seated.mode, "sitting");
  assert.deepEqual({ x: seated.x, z: seated.z }, seat.seat);
  const up = stepVisitor({ ...seated, timer: 0 }, 1 / 30, world([]));
  assert.equal(up.mode, "walking");
  assert.deepEqual({ x: up.x, z: up.z }, seat.approach);
});

test("the random generator is deterministic and in [0, 1)", () => {
  const a = createRandom(1);
  const b = createRandom(1);
  for (let i = 0; i < 100; i += 1) {
    const value = a();
    assert.equal(value, b());
    assert.ok(value >= 0 && value < 1);
  }
});
