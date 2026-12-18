// Visitors (SPEC-16 v2, owner feedback): a small crowd of model figures (Quaternius, CC0) who stroll
// between paintings and stop to look. This module is the pure part: who they are, where they may
// stand, how they route round benches and how they move each frame. shell/visitors.js draws them.

import { resolveMovement } from "./collision.js";
import { COLLISION_PADDING, ROOMS, hangingSlots, roomIndexAt } from "./floor-plan.js";
import { benchRect, furniturePlacements } from "./furniture.js";

/** How far in front of a painting a visitor stands to look at it, in meters. */
export const VIEW_DISTANCE = 1.9;
/** Spots closer than this to a wall or a bench are not used. */
const SPOT_CLEARANCE = 0.8;
/** A visitor's body radius for walls and other visitors. */
export const VISITOR_RADIUS = 0.28;
/** Routes keep this far from a bench's edge. */
export const BENCH_MARGIN = 0.55;
/** Walking speed (m/s): a slow, relaxed museum walk (owner). */
export const WALK_SPEED = 0.75;
/** Visitors keep at least this far from the player. */
export const PLAYER_SPACE = 1.2;
const ARRIVE_DISTANCE = 0.15;
const DWELL_MIN = 6;
const DWELL_MAX = 18;
/** Moving at under this share of walking speed for STUCK_SECONDS means stuck: pick another painting. */
const STUCK_SHARE = 0.25;
const STUCK_SECONDS = 1.5;
/** The player is "looking at" a painting from this close, facing within this angle. */
const FOCUS_DISTANCE = 4.5;
const FOCUS_COS = Math.cos(Math.PI / 6);

/** The figures (files in models/visitors/, one shared matte material). */
export const MODELS = Object.freeze(["woman-dress", "woman-casual", "man-suit", "man-hoodie"]);
/** Visitors per room (room order of ROOMS): a small crowd, 4 to 8 in all (owner). */
export const ROOM_VISITORS = Object.freeze([2, 1, 1, 1, 1, 1]);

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

/**
 * A room's benches as rectangles grown by BENCH_MARGIN, for routing.
 * @param {number} roomIndex
 * @returns {{minX:number, maxX:number, minZ:number, maxZ:number}[]}
 */
export function benchRects(roomIndex) {
  return furniturePlacements()
    .filter((placement) => placement.roomIndex === roomIndex)
    .map((placement) => {
      const r = benchRect(placement);
      return { minX: r.minX - BENCH_MARGIN, maxX: r.maxX + BENCH_MARGIN, minZ: r.minZ - BENCH_MARGIN, maxZ: r.maxZ + BENCH_MARGIN };
    });
}

const inside = (rect, { x, z }) => x > rect.minX && x < rect.maxX && z > rect.minZ && z < rect.maxZ;

/**
 * Whether the segment from `a` to `b` passes through the rectangle (Liang–Barsky).
 * @returns {boolean}
 */
export function segmentHitsRect(a, b, rect) {
  const dx = b.x - a.x;
  const dz = b.z - a.z;
  let t0 = 0;
  let t1 = 1;
  for (const [p, q] of [[-dx, a.x - rect.minX], [dx, rect.maxX - a.x], [-dz, a.z - rect.minZ], [dz, rect.maxZ - a.z]]) {
    if (p === 0) {
      if (q <= 0) return false;
      continue;
    }
    const t = q / p;
    if (p < 0) t0 = Math.max(t0, t);
    else t1 = Math.min(t1, t);
    if (t0 >= t1) return false;
  }
  return true;
}

const clear = (a, b, rects) => rects.every((rect) => !segmentHitsRect(a, b, rect));
const corners = (rect, pad = 0.02) => [
  { x: rect.minX - pad, z: rect.minZ - pad }, { x: rect.maxX + pad, z: rect.minZ - pad },
  { x: rect.maxX + pad, z: rect.maxZ + pad }, { x: rect.minX - pad, z: rect.maxZ + pad },
];

/**
 * A route from `from` to `to` that goes round the benches: the target alone when the way is clear,
 * otherwise through one or two bench corners (the shortest that works).
 * @param {{x:number,z:number}} from
 * @param {{x:number,z:number}} to
 * @param {{minX:number,maxX:number,minZ:number,maxZ:number}[]} rects benchRects() of the room.
 * @returns {{x:number,z:number}[]} Waypoints, ending with `to`.
 */
export function routeAround(from, to, rects) {
  const end = { x: to.x, z: to.z };
  if (clear(from, end, rects)) return [end];
  const points = rects.flatMap((rect) => corners(rect)).filter((p) => !rects.some((rect) => inside(rect, p)));
  let best = null;
  let bestLength = Infinity;
  const length = (path) => path.reduce((sum, p, i) => sum + Math.hypot(p.x - (i ? path[i - 1] : from).x, p.z - (i ? path[i - 1] : from).z), 0);
  for (const a of points) {
    if (!clear(from, a, rects)) continue;
    if (clear(a, end, rects)) {
      const path = [a, end];
      const l = length(path);
      if (l < bestLength) [best, bestLength] = [path, l];
      continue;
    }
    for (const b of points) {
      if (b === a || !clear(a, b, rects) || !clear(b, end, rects)) continue;
      const path = [a, b, end];
      const l = length(path);
      if (l < bestLength) [best, bestLength] = [path, l];
    }
  }
  return best ?? [end];
}

/**
 * Where a visitor can stand to look at each painting of a room: VIEW_DISTANCE in front of its slot,
 * facing it, inside the room and clear of walls and benches.
 * @param {number} roomIndex
 * @returns {{x:number, z:number, yaw:number, slot:number}[]} `yaw` faces the painting; `slot` is its index.
 */
export function viewingSpots(roomIndex) {
  const room = ROOMS[roomIndex];
  const rects = benchRects(roomIndex);
  return hangingSlots(roomIndex).flatMap((slot, index) => {
    const nx = Math.sin(slot.rotationY);
    const nz = Math.cos(slot.rotationY);
    const spot = { x: slot.x + nx * VIEW_DISTANCE, z: slot.z + nz * VIEW_DISTANCE };
    if (!inRoom(room, spot, SPOT_CLEARANCE) || rects.some((rect) => inside(rect, spot))) return [];
    return [{ ...spot, yaw: Math.atan2(-nx, -nz), slot: index }];
  });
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
    const px = spot.x + Math.sin(spot.yaw) * VIEW_DISTANCE;
    const pz = spot.z + Math.cos(spot.yaw) * VIEW_DISTANCE;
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
 * The visitors of the whole gallery: ROOM_VISITORS per room, each a model at a viewing spot.
 * @param {number} seed
 * @returns {object[]} Visitor states for stepVisitor().
 */
export function planVisitors(seed) {
  const random = createRandom(seed);
  const visitors = [];
  ROOM_VISITORS.forEach((count, roomIndex) => {
    const spots = viewingSpots(roomIndex);
    const used = new Set();
    for (let k = 0; k < count && used.size < spots.length; k += 1) {
      let spot = pick(random, spots);
      while (used.has(spot.slot)) spot = pick(random, spots);
      used.add(spot.slot);
      visitors.push({
        id: visitors.length,
        roomIndex,
        model: MODELS[visitors.length % MODELS.length],
        scale: between(random, 0.97, 1.03),
        x: spot.x,
        z: spot.z,
        yaw: spot.yaw,
        mode: "viewing",
        target: spot,
        route: [],
        timer: between(random, 0, DWELL_MAX),
        stuck: 0,
        seed: Math.floor(random() * 2 ** 31),
      });
    }
  });
  return visitors;
}

function chooseTarget(visitor, world, random) {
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

function startWalk(next, world, random, focusSlot) {
  next.target = chooseTarget(next, { ...world, focusSlot }, random);
  next.route = routeAround(next, next.target, world.benches.get(next.roomIndex) ?? []);
  next.mode = "walking";
  next.stuck = 0;
}

/**
 * Advance one visitor by `dt` seconds. Pure: returns a new state.
 * Walking follows a route round the benches, slides along walls, keeps PLAYER_SPACE from the player
 * and gives way to other visitors; a visitor who is stuck, or whose painting the player is looking
 * at, moves on to another painting.
 * @param {object} visitor A state from planVisitors() or a previous step.
 * @param {number} dt Seconds.
 * @param {{walls:object[], player:{x:number,z:number}, focusRoom:number, focusSlot:number,
 *   others:object[], spots:Map<number,object[]>, benches:Map<number,object[]>}} world
 * @returns {object} `speed` is how fast it moved this step (for the walk animation).
 */
export function stepVisitor(visitor, dt, world) {
  const random = createRandom(visitor.seed);
  const next = { ...visitor, seed: Math.floor(random() * 2 ** 31), speed: 0 };
  const focusSlot = world.focusRoom === visitor.roomIndex ? world.focusSlot : -1;

  if (next.mode === "viewing") {
    next.timer -= dt;
    next.yaw = turnToward(next.yaw, next.target.yaw, 2 * dt);
    const inFocus = next.target.slot === focusSlot;
    if (next.timer > 0 && !inFocus) return next;
    startWalk(next, world, random, focusSlot);
    return next;
  }

  // Walking: head for the next waypoint.
  const waypoint = next.route[0] ?? next.target;
  const dx = waypoint.x - next.x;
  const dz = waypoint.z - next.z;
  const distance = Math.hypot(dx, dz);
  if (distance < ARRIVE_DISTANCE) {
    if (next.route.length > 1) {
      next.route = next.route.slice(1);
      return next;
    }
    next.route = [];
    next.mode = "viewing";
    next.timer = between(random, DWELL_MIN, DWELL_MAX);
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
  if (roomIndexAt(moved.x, moved.z) === visitor.roomIndex) {
    next.speed = dt > 0 ? Math.hypot(moved.x - next.x, moved.z - next.z) / dt : 0;
    next.x = moved.x;
    next.z = moved.z;
  }
  if (Math.hypot(vx, vz) > 0.05) next.yaw = turnToward(next.yaw, Math.atan2(vx, vz), 4 * dt);
  // Stuck (blocked by the player, another visitor or a corner): choose another painting.
  next.stuck = next.speed < WALK_SPEED * STUCK_SHARE ? next.stuck + dt : 0;
  if (next.stuck > STUCK_SECONDS) startWalk(next, world, random, focusSlot);
  return next;
}
