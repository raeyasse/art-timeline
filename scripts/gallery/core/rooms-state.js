// Room tracking and frame timing for the gallery shell (FR-7, FR-15).
// Rooms run along −Z, ROOM.depth meters each; room i spans z ∈ [−(i+1)·depth, −i·depth].

import { ROOM } from "./layout.js";

const DEFAULT_MAX_DT = 0.1;
const NEIGHBOR_RANGE = 1;

function assertRoomCount(roomCount) {
  if (!Number.isInteger(roomCount) || roomCount < 1) {
    throw new RangeError(`roomCount must be a positive integer, got ${String(roomCount)}`);
  }
}

/**
 * Index of the room the visitor stands in. A shared wall line belongs to the farther room.
 * @param {number} z Visitor z in meters.
 * @param {number} roomCount Number of rooms (positive integer).
 * @returns {number} Room index, clamped to 0..roomCount−1; 0 when z is not finite.
 * @throws {RangeError} If roomCount is not a positive integer.
 */
export function roomIndexAt(z, roomCount) {
  assertRoomCount(roomCount);
  if (!Number.isFinite(z)) return 0;
  const index = Math.floor(-z / ROOM.depth);
  return Math.min(roomCount - 1, Math.max(0, index)) + 0;
}

/**
 * Rooms whose artworks should be loaded while the visitor is in room `index`: the room itself
 * and its direct neighbors, limited to valid rooms.
 * @param {number} index Current room index (integer in 0..roomCount−1).
 * @param {number} roomCount Number of rooms (positive integer).
 * @returns {number[]} Room indexes in ascending order.
 * @throws {RangeError} If roomCount or index is out of range.
 */
export function roomsInRange(index, roomCount) {
  assertRoomCount(roomCount);
  if (!Number.isInteger(index) || index < 0 || index >= roomCount) {
    throw new RangeError(`index must be in [0, ${roomCount - 1}], got ${String(index)}`);
  }
  const first = Math.max(0, index - NEIGHBOR_RANGE);
  const last = Math.min(roomCount - 1, index + NEIGHBOR_RANGE);
  const rooms = [];
  for (let i = first; i <= last; i++) rooms.push(i);
  return rooms;
}

/**
 * Frame time safe for integration: long frames (tab switch, stall) are capped.
 * @param {number} dt Frame time in seconds.
 * @param {number} [max=0.1] Largest allowed frame time in seconds.
 * @returns {number} dt limited to [0, max]; 0 when dt is negative or not finite.
 */
export function clampDt(dt, max = DEFAULT_MAX_DT) {
  if (!Number.isFinite(dt) || dt < 0) return 0;
  return Math.min(dt, max);
}
