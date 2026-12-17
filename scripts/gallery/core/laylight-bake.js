// Light of each room's laylight on its static surfaces, computed once at load instead of by six
// live area lights every frame (SPEC-14, ADR-015). The value is the exact diffuse form factor of
// the laylight rectangle (Lambert's edge sum), the same quantity three.js's RectAreaLight
// approximates for its diffuse term, so the shell multiplies it by the old light's colour and
// intensity. Walls block the other rooms' laylights, so each surface sees only its own room's.

import { CEILING_HEIGHT, ROOMS, WALL_THICKNESS } from "./floor-plan.js";
import { laylightRect } from "./picture-lights.js";

/** Height of the light-emitting plane, just under the laylight panel; it shines down only. */
export const LAYLIGHT_Y = CEILING_HEIGHT - 0.02;
/** How far along its normal a surface point is moved before asking which room it is in. */
const ROOM_PROBE = 0.05;
const HALF_WALL = WALL_THICKNESS / 2;
const TWO_PI = 2 * Math.PI;
/** Shorter edge vectors than this are skipped: their angle contributes nothing. */
const EPSILON = 1e-12;

/** @typedef {{x:number, y:number, z:number}} Vec3 */

/**
 * Corners of a laylight rectangle at a height, in order around it.
 * @param {{center:{x:number, z:number}, width:number, depth:number}} rect From laylightRect().
 * @param {number} y Height of the rectangle.
 * @returns {Vec3[]} Four corners.
 */
export function laylightCorners({ center, width, depth }, y) {
  const halfX = width / 2;
  const halfZ = depth / 2;
  return [
    { x: center.x - halfX, y, z: center.z - halfZ },
    { x: center.x + halfX, y, z: center.z - halfZ },
    { x: center.x + halfX, y, z: center.z + halfZ },
    { x: center.x - halfX, y, z: center.z + halfZ },
  ];
}

/** The polygon (vectors from the point) cut to the half-space in front of the surface. */
function clipToFront(vectors, normal) {
  const depth = (v) => v.x * normal.x + v.y * normal.y + v.z * normal.z;
  const clipped = [];
  vectors.forEach((a, k) => {
    const b = vectors[(k + 1) % vectors.length];
    const da = depth(a);
    const db = depth(b);
    if (da >= 0) clipped.push(a);
    if ((da >= 0) !== (db >= 0)) {
      const t = da / (da - db);
      clipped.push({ x: a.x + t * (b.x - a.x), y: a.y + t * (b.y - a.y), z: a.z + t * (b.z - a.z) });
    }
  });
  return clipped;
}

/** Angle between two edge vectors times the normal's share of their plane's normal. */
function edgeTerm(a, b, normal) {
  const lengthA = Math.hypot(a.x, a.y, a.z);
  const lengthB = Math.hypot(b.x, b.y, b.z);
  if (lengthA < EPSILON || lengthB < EPSILON) return 0;
  const cx = a.y * b.z - a.z * b.y;
  const cy = a.z * b.x - a.x * b.z;
  const cz = a.x * b.y - a.y * b.x;
  const crossLength = Math.hypot(cx, cy, cz);
  if (crossLength < EPSILON) return 0;
  const angle = Math.atan2(crossLength, a.x * b.x + a.y * b.y + a.z * b.z);
  return (angle * (cx * normal.x + cy * normal.y + cz * normal.z)) / crossLength;
}

/**
 * Exact diffuse form factor from a point on a surface to a convex polygon (Lambert's edge sum),
 * counting only the part of the polygon in front of the surface. Both sides of the polygon emit.
 * @param {Vec3} point Point on the surface.
 * @param {Vec3} normal Unit surface normal.
 * @param {Vec3[]} corners Corners of the polygon, in order around it.
 * @returns {number} Share of the point's hemisphere the polygon covers, cosine-weighted, 0–1.
 */
export function polygonFormFactor(point, normal, corners) {
  const vectors = corners.map((c) => ({ x: c.x - point.x, y: c.y - point.y, z: c.z - point.z }));
  const front = clipToFront(vectors, normal);
  if (front.length < 3) return 0;
  let sum = 0;
  front.forEach((a, k) => {
    sum += edgeTerm(a, front[(k + 1) % front.length], normal);
  });
  return Math.abs(sum) / TWO_PI;
}

/**
 * Form factor from a point to a laylight, which shines down only: points at or above it get 0.
 * @param {Vec3} point Point on the surface.
 * @param {Vec3} normal Unit surface normal.
 * @param {{center:{x:number, z:number}, width:number, depth:number}} rect From laylightRect().
 * @returns {number} 0–1.
 */
export function laylightFormFactor(point, normal, rect) {
  if (point.y >= LAYLIGHT_Y) return 0;
  return polygonFormFactor(point, normal, laylightCorners(rect, LAYLIGHT_Y));
}

/** Distance in plan from a point to a room's floor inside its walls (0 inside). */
function distanceToRoom({ minX, maxX, minZ, maxZ }, x, z) {
  const dx = Math.max(minX + HALF_WALL - x, 0, x - (maxX - HALF_WALL));
  const dz = Math.max(minZ + HALF_WALL - z, 0, z - (maxZ - HALF_WALL));
  return Math.hypot(dx, dz);
}

/**
 * The room whose laylight lights a surface point: the room the point faces into, or for points
 * inside a wall (doorway reveals, thresholds) the nearer room.
 * @param {Vec3} point Point on the surface.
 * @param {Vec3} normal Unit surface normal.
 * @returns {number} Room index; ties go to the lower index.
 */
export function bakeRoomIndex(point, normal) {
  const x = point.x + ROOM_PROBE * normal.x;
  const z = point.z + ROOM_PROBE * normal.z;
  let nearest = 0;
  let shortest = Infinity;
  for (const room of ROOMS) {
    const distance = distanceToRoom(room, x, z);
    if (distance < shortest) {
      nearest = room.index;
      shortest = distance;
    }
  }
  return nearest;
}

const LAYLIGHT_RECTS = Object.freeze(ROOMS.map(laylightRect));

/**
 * Baked laylight at a surface point: the form factor of its own room's laylight.
 * @param {Vec3} point Point on the surface, in world meters.
 * @param {Vec3} normal Unit surface normal.
 * @returns {number} 0–1; multiply by the laylight's colour × intensity.
 */
export function bakedLight(point, normal) {
  return laylightFormFactor(point, normal, LAYLIGHT_RECTS[bakeRoomIndex(point, normal)]);
}
