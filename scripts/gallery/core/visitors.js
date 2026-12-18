// Visitors (SPEC-16, ADR-016): low-poly people who wander a room, stop at paintings and sometimes
// sit on a bench. This module is the pure part: who they are (appearance from the gallery
// palette), where they may stand, and how they move each frame. shell/visitors.js draws them.

import { resolveMovement } from "./collision.js";
import { COLLISION_PADDING, ROOMS, hangingSlots, roomIndexAt } from "./floor-plan.js";
import { BENCH_WIDTH, benchRect, benchToWorld, furniturePlacements } from "./furniture.js";

/** How far in front of a painting a visitor stands to look at it, in meters. */
export const VIEW_DISTANCE = 1.9;
/** Spots closer than this to a wall or a bench are not used. */
const SPOT_CLEARANCE = 0.8;
/** A visitor's body radius for walls and other visitors. */
export const VISITOR_RADIUS = 0.28;
/** Walking speed (m/s): calm. */
export const WALK_SPEED = 0.9;
/** Visitors keep at least this far from the player. */
export const PLAYER_SPACE = 1.2;
const ARRIVE_DISTANCE = 0.12;
const DWELL_MIN = 6;
const DWELL_MAX = 20;
const SIT_MIN = 15;
const SIT_MAX = 35;
/** Chance that a visitor heads for a bench (where there is one) instead of a painting. */
const SIT_CHANCE = 0.15;
/** The player is "looking at" a painting from this close, facing within this angle. */
const FOCUS_DISTANCE = 4.5;
const FOCUS_COS = Math.cos(Math.PI / 6);
/** How far from the bench's centre line a seated visitor sits, and where they stand to sit. */
const SEAT_OFFSET = BENCH_WIDTH / 4;
const SEAT_APPROACH = BENCH_WIDTH / 2 + 0.45;
const SEAT_ALONG = [-0.55, 0.55];

/** The gallery palette (ADR-012, ADR-016): matte, muted, no bright colours. */
export const PALETTE = Object.freeze({
  clothes: ["#2f2c2a", "#4d5a45", "#7b2f33", "#2c3a52", "#8c8576", "#ece4d4", "#a3845f", "#5a4a42", "#3d4a5c"],
  skin: ["#f1d4bd", "#e2b896", "#c99a76", "#a8764f", "#8a5a3c", "#5f3d2a"],
  hair: ["#2a221d", "#4a3a30", "#6b4e37", "#a8875f", "#d8cdb8", "#1c1a19"],
});
/** Hair shapes and outfits shell/visitors.js knows how to build. */
export const HAIR_STYLES = Object.freeze(["short", "bob", "bun", "long"]);
export const OUTFITS = Object.freeze(["trousers", "skirt", "coat"]);

/** A small seeded random generator (mulberry32), so the same seed gives the same visitors. */
export function createRandom(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const pick = (random, list) => list[Math.floor(random() * list.length)];
const between = (random, min, max) => min + random() * (max - min);

function inRoom(room, { x, z }, margin) {
  return x >= room.minX + margin && x <= room.maxX - margin && z >= room.minZ + margin && z <= room.maxZ - margin;
}

function nearBench(roomIndex, { x, z }, margin) {
  return furniturePlacements().some((placement) => {
    if (placement.roomIndex !== roomIndex) return false;
    const r = benchRect(placement);
    return x >= r.minX - margin && x <= r.maxX + margin && z >= r.minZ - margin && z <= r.maxZ + margin;
  });
}

/**
 * Where a visitor can stand to look at each painting of a room: VIEW_DISTANCE in front of its slot,
 * facing it, inside the room and clear of walls and benches.
 * @param {number} roomIndex
 * @returns {{x:number, z:number, yaw:number, slot:number}[]} `yaw` faces the painting; `slot` is its index.
 */
export function viewingSpots(roomIndex) {
  const room = ROOMS[roomIndex];
  return hangingSlots(roomIndex).flatMap((slot, index) => {
    const nx = Math.sin(slot.rotationY);
    const nz = Math.cos(slot.rotationY);
    const spot = { x: slot.x + nx * VIEW_DISTANCE, z: slot.z + nz * VIEW_DISTANCE };
    if (!inRoom(room, spot, SPOT_CLEARANCE) || nearBench(roomIndex, spot, SPOT_CLEARANCE)) return [];
    return [{ ...spot, yaw: Math.atan2(-nx, -nz), slot: index }];
  });
}

/**
 * Bench seats of a room: where to stand before sitting, where to sit and which way to face.
 * @param {number} roomIndex
 * @returns {{approach:{x:number,z:number}, seat:{x:number,z:number}, yaw:number}[]}
 */
export function benchSeats(roomIndex) {
  return furniturePlacements()
    .filter((placement) => placement.roomIndex === roomIndex)
    .flatMap((placement) => [-1, 1].flatMap((side) => SEAT_ALONG.map((along) => {
      const seat = benchToWorld(placement, along, side * SEAT_OFFSET);
      const approach = benchToWorld(placement, along, side * SEAT_APPROACH);
      return { approach, seat, yaw: Math.atan2(approach.x - seat.x, approach.z - seat.z) };
    })));
}

/**
 * The painting slot the player is looking at from nearby, so visitors leave its spot.
 * @param {{x:number, z:number, yaw:number}} player `yaw` as controls.getYaw() (0 looks along -z).
 * @param {{x:number, z:number, yaw:number, slot:number}[]} spots viewingSpots() of the player's room.
 * @returns {number} Slot index, or -1.
 */
export function playerFocus(player, spots) {
  const fx = -Math.sin(player.yaw);
  const fz = -Math.cos(player.yaw);
  let best = -1;
  let bestDistance = Infinity;
  for (const spot of spots) {
    // The painting sits VIEW_DISTANCE behind its spot, opposite to where the spot faces.
    const px = spot.x - Math.sin(spot.yaw) * -VIEW_DISTANCE;
    const pz = spot.z - Math.cos(spot.yaw) * -VIEW_DISTANCE;
    const dx = px - player.x;
    const dz = pz - player.z;
    const distance = Math.hypot(dx, dz);
    if (distance > FOCUS_DISTANCE || distance === 0) continue;
    if ((dx * fx + dz * fz) / distance < FOCUS_COS) continue;
    if (distance < bestDistance) {
      bestDistance = distance;
      best = spot.slot;
    }
  }
  return best;
}

/**
 * The visitors of the whole gallery: 2 or 3 per room, each with a look and a starting spot.
 * @param {number} seed
 * @param {number[]} [rooms] Room indices to populate (all six by default).
 * @returns {object[]} Visitor states for stepVisitor().
 */
export function planVisitors(seed, rooms = ROOMS.map((room) => room.index)) {
  const random = createRandom(seed);
  const visitors = [];
  for (const roomIndex of rooms) {
    const spots = viewingSpots(roomIndex);
    const count = random() < 0.5 ? 2 : 3;
    const used = new Set();
    for (let k = 0; k < count && used.size < spots.length; k += 1) {
      let spot = pick(random, spots);
      while (used.has(spot.slot)) spot = pick(random, spots);
      used.add(spot.slot);
      visitors.push({
        id: visitors.length,
        roomIndex,
        look: {
          height: between(random, 1.58, 1.86),
          build: between(random, 0.9, 1.1),
          outfit: pick(random, OUTFITS),
          top: pick(random, PALETTE.clothes),
          bottom: pick(random, PALETTE.clothes),
          skin: pick(random, PALETTE.skin),
          hair: pick(random, PALETTE.hair),
          hairStyle: pick(random, HAIR_STYLES),
        },
        x: spot.x,
        z: spot.z,
        yaw: spot.yaw,
        mode: "viewing",
        target: spot,
        timer: between(random, 0, DWELL_MAX),
        phase: random() * Math.PI * 2,
        seed: Math.floor(random() * 2 ** 31),
      });
    }
  }
  return visitors;
}

function chooseTarget(visitor, world, random) {
  const seats = world.seats.get(visitor.roomIndex) ?? [];
  const takenSeats = new Set(world.others.filter((o) => o.target?.seat).map((o) => o.target.seat));
  const freeSeats = seats.filter((seat) => !takenSeats.has(seat.seat));
  if (freeSeats.length > 0 && random() < SIT_CHANCE) {
    const seat = pick(random, freeSeats);
    return { x: seat.approach.x, z: seat.approach.z, yaw: seat.yaw, seat: seat.seat, slot: -1 };
  }
  const spots = world.spots.get(visitor.roomIndex) ?? [];
  const taken = new Set(world.others.map((o) => o.target?.slot));
  const free = spots.filter((spot) => !taken.has(spot.slot) && spot.slot !== world.focusSlot
    && spot.slot !== visitor.target?.slot);
  return free.length > 0 ? pick(random, free) : visitor.target;
}

function turnToward(yaw, target, maxStep) {
  const delta = Math.atan2(Math.sin(target - yaw), Math.cos(target - yaw));
  return yaw + Math.max(-maxStep, Math.min(maxStep, delta));
}

/**
 * Advance one visitor by `dt` seconds. Pure: returns a new state.
 * Walking slides along walls and benches, keeps PLAYER_SPACE from the player and gives way to other
 * visitors; a visitor whose painting the player is looking at moves on.
 * @param {object} visitor A state from planVisitors() or a previous step.
 * @param {number} dt Seconds.
 * @param {{walls:object[], player:{x:number,z:number}, focusRoom:number, focusSlot:number,
 *   others:object[], spots:Map<number,object[]>, seats:Map<number,object[]>}} world
 * @returns {object}
 */
export function stepVisitor(visitor, dt, world) {
  const random = createRandom(visitor.seed);
  const next = { ...visitor, seed: Math.floor(random() * 2 ** 31) };
  const inFocus = world.focusRoom === visitor.roomIndex && visitor.target?.slot === world.focusSlot;

  if (next.mode === "viewing" || next.mode === "sitting") {
    next.timer -= dt;
    if (next.mode === "viewing") next.yaw = turnToward(next.yaw, next.target.yaw, 2 * dt);
    if (next.timer > 0 && !(inFocus && next.mode === "viewing")) return next;
    if (next.mode === "sitting") {
      next.x = next.target.x;
      next.z = next.target.z;
    }
    next.target = chooseTarget(next, { ...world, focusSlot: world.focusRoom === visitor.roomIndex ? world.focusSlot : -1 }, random);
    next.mode = "walking";
    return next;
  }

  // Walking.
  let dx = next.target.x - next.x;
  let dz = next.target.z - next.z;
  const distance = Math.hypot(dx, dz);
  if (distance < ARRIVE_DISTANCE) {
    if (next.target.seat) {
      next.mode = "sitting";
      next.x = next.target.seat.x;
      next.z = next.target.seat.z;
      next.yaw = next.target.yaw;
      next.timer = between(random, SIT_MIN, SIT_MAX);
    } else {
      next.mode = "viewing";
      next.timer = between(random, DWELL_MIN, DWELL_MAX);
    }
    return next;
  }
  let vx = (dx / distance) * WALK_SPEED;
  let vz = (dz / distance) * WALK_SPEED;
  // Keep clear of the player and of other visitors.
  const pushes = [{ x: world.player.x, z: world.player.z, space: PLAYER_SPACE }]
    .concat(world.others.map((o) => ({ x: o.x, z: o.z, space: VISITOR_RADIUS * 2.4 })));
  for (const { x, z, space } of pushes) {
    const ax = next.x - x;
    const az = next.z - z;
    const gap = Math.hypot(ax, az);
    if (gap > 0 && gap < space) {
      const strength = (space - gap) / space;
      vx += (ax / gap) * WALK_SPEED * 2 * strength;
      vz += (az / gap) * WALK_SPEED * 2 * strength;
    }
  }
  const speed = Math.hypot(vx, vz);
  if (speed > WALK_SPEED) {
    vx = (vx / speed) * WALK_SPEED;
    vz = (vz / speed) * WALK_SPEED;
  }
  const to = { x: next.x + vx * dt, z: next.z + vz * dt };
  const moved = resolveMovement(next, to, world.walls, VISITOR_RADIUS + COLLISION_PADDING);
  // Visitors stay in their own room.
  if (roomIndexAt(moved.x, moved.z) === visitor.roomIndex) {
    next.x = moved.x;
    next.z = moved.z;
  }
  if (Math.hypot(vx, vz) > 0.05) next.yaw = turnToward(next.yaw, Math.atan2(vx, vz), 4 * dt);
  next.phase += dt * WALK_SPEED * 5.5;
  return next;
}
