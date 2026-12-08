// Gallery floor plan, painting slots and painting sizing.
// Coordinates: meters, +Y up, rooms in a straight line along −Z starting at z = 0.
// Room i spans x ∈ [−6, 6], z ∈ [−(i+1)·12, −i·12] and is centered at (0, −i·12 − 6).
// Walls have zero thickness and are described on the XZ plane.

const SLOT_MAX_WIDTH = 2.0;
const SLOT_MAX_HEIGHT = 1.4;
const SLOT_CENTER_Y = 1.6;
const SLOT_MIN_GAP = 0.8;
const SLOT_EDGE_MARGIN = 0.6;
const SLOT_WALL_OFFSET = 0.02;
const SLOT_SPACING = Math.max(SLOT_MIN_GAP, SLOT_EDGE_MARGIN);
const DEFAULT_SLOT_COUNT = 12;
const MIN_ASPECT = 0.3;
const MAX_ASPECT = 3;
const CAPACITY_EPSILON = 1e-9;

/** Room dimensions in meters (doorWidth = clear opening in each shared wall). */
export const ROOM = Object.freeze({ width: 12, depth: 12, height: 4.5, doorWidth: 2.4 });

/**
 * One wall face, seen from inside one room. A wall shared by two rooms appears twice,
 * once per room, with opposite normals.
 * @typedef {{start:{x:number,z:number}, end:{x:number,z:number}, normal:{x:number,z:number}}} Wall
 */
/**
 * A painting slot. (x, y, z) is the painting's center; `rotationY` turns a +Z-facing plane
 * to face along the wall normal (into the room), i.e. rotationY = atan2(normal.x, normal.z).
 * @typedef {{x:number,y:number,z:number,rotationY:number,maxWidth:number,maxHeight:number}} Slot
 */

function assertRoomCount(roomCount) {
  if (!Number.isInteger(roomCount) || roomCount < 1) {
    throw new RangeError(`roomCount must be a positive integer, got ${String(roomCount)}`);
  }
}

function makeWall(x1, z1, x2, z2, nx, nz) {
  return { start: { x: x1, z: z1 }, end: { x: x2, z: z2 }, normal: { x: nx, z: nz } };
}

/** End wall at depth z, split around a centered doorway when `hasDoor`. */
function endWall(z, nz, hasDoor) {
  const half = ROOM.width / 2;
  if (!hasDoor) return [makeWall(-half, z, half, z, 0, nz)];
  const doorHalf = ROOM.doorWidth / 2;
  return [makeWall(-half, z, -doorHalf, z, 0, nz), makeWall(doorHalf, z, half, z, 0, nz)];
}

/**
 * Wall faces of room i, normals pointing into the room. Order: left side, right side,
 * far end (−Z side) segments, near end (+Z side) segments.
 */
function roomWalls(roomIndex, roomCount) {
  const half = ROOM.width / 2;
  const nearZ = -roomIndex * ROOM.depth;
  const farZ = nearZ - ROOM.depth;
  return [
    makeWall(-half, nearZ, -half, farZ, 1, 0),
    makeWall(half, nearZ, half, farZ, -1, 0),
    ...endWall(farZ, 1, roomIndex < roomCount - 1),
    ...endWall(nearZ, -1, roomIndex > 0),
  ];
}

/**
 * Floor plan: rooms along −Z joined by one centered doorway per shared wall; outer walls closed.
 * @param {number} roomCount Number of rooms (positive integer).
 * @returns {{rooms:{x:number,z:number,w:number,d:number}[], walls:Wall[], doorways:{x:number,z:number,w:number,d:number}[]}}
 *   Rooms and doorways as center + size on the XZ plane (doorway d = 0: walls are zero-thickness).
 * @throws {RangeError} If roomCount is not a positive integer.
 */
export function roomLayout(roomCount) {
  assertRoomCount(roomCount);
  const rooms = [];
  const walls = [];
  const doorways = [];
  for (let i = 0; i < roomCount; i++) {
    rooms.push({ x: 0, z: -(i * ROOM.depth) - ROOM.depth / 2, w: ROOM.width, d: ROOM.depth });
    walls.push(...roomWalls(i, roomCount));
    if (i < roomCount - 1) {
      doorways.push({ x: 0, z: -(i + 1) * ROOM.depth, w: ROOM.doorWidth, d: 0 });
    }
  }
  return { rooms, walls, doorways };
}

function wallLength(wall) {
  return Math.hypot(wall.end.x - wall.start.x, wall.end.z - wall.start.z);
}

/** Slots that fit on a segment with equal gaps of at least SLOT_SPACING (ends included). */
function segmentCapacity(length) {
  return Math.max(0, Math.floor((length - SLOT_SPACING) / (SLOT_MAX_WIDTH + SLOT_SPACING) + CAPACITY_EPSILON));
}

/** Hand out `count` slots round-robin over segments, respecting each segment's capacity. */
function allocate(capacities, count) {
  const counts = capacities.map(() => 0);
  let remaining = count;
  let placedThisRound = true;
  while (remaining > 0 && placedThisRound) {
    placedThisRound = false;
    for (let k = 0; k < capacities.length && remaining > 0; k++) {
      if (counts[k] < capacities[k]) {
        counts[k]++;
        remaining--;
        placedThisRound = true;
      }
    }
  }
  return counts;
}

/** `n` slots spaced evenly along a wall: n + 1 equal gaps (ends included). */
function slotsOnWall(wall, n) {
  const length = wallLength(wall);
  const tx = (wall.end.x - wall.start.x) / length;
  const tz = (wall.end.z - wall.start.z) / length;
  const gap = (length - n * SLOT_MAX_WIDTH) / (n + 1);
  const rotationY = Math.atan2(wall.normal.x, wall.normal.z);
  const slots = [];
  for (let k = 0; k < n; k++) {
    const s = gap * (k + 1) + SLOT_MAX_WIDTH * (k + 0.5);
    slots.push({
      x: wall.start.x + tx * s + wall.normal.x * SLOT_WALL_OFFSET,
      y: SLOT_CENTER_Y,
      z: wall.start.z + tz * s + wall.normal.z * SLOT_WALL_OFFSET,
      rotationY,
      maxWidth: SLOT_MAX_WIDTH,
      maxHeight: SLOT_MAX_HEIGHT,
    });
  }
  return slots;
}

/**
 * Fixed painting slots for one room, on the side walls and the end-wall segments beside
 * doorways (never across one). Slots are 2.0 × 1.4 m max, centered at y = 1.6 m, 0.02 m off
 * the wall along its normal, ≥ 0.8 m apart and ≥ 0.6 m from corners and doorway edges.
 * Slots are spread round-robin over wall segments (left, right, far end, near end).
 * @param {number} roomIndex Room index, 0 = nearest (z = 0 side).
 * @param {number} roomCount Total number of rooms.
 * @param {number} [count=12] Slots wanted; capped at the room's capacity.
 * @returns {Slot[]} At most `count` slots.
 * @throws {RangeError} If roomCount or roomIndex is out of range.
 */
export function hangingSlots(roomIndex, roomCount, count = DEFAULT_SLOT_COUNT) {
  assertRoomCount(roomCount);
  if (!Number.isInteger(roomIndex) || roomIndex < 0 || roomIndex >= roomCount) {
    throw new RangeError(`roomIndex must be in [0, ${roomCount - 1}], got ${String(roomIndex)}`);
  }
  const walls = roomWalls(roomIndex, roomCount);
  const counts = allocate(walls.map((w) => segmentCapacity(wallLength(w))), Math.max(0, count));
  return walls.flatMap((wall, k) => slotsOnWall(wall, counts[k]));
}

/**
 * Painting size that fits inside a slot while keeping its aspect ratio.
 * @param {number} aspect Image width / height; clamped to [0.3, 3]; NaN, ±∞, 0 or negative → 1.
 * @param {{maxWidth:number, maxHeight:number}} slot Slot limits in meters.
 * @returns {{width:number, height:number}} Size in meters, ≤ the slot's limits.
 */
export function fitInSlot(aspect, slot) {
  const valid = Number.isFinite(aspect) && aspect > 0 ? aspect : 1;
  const a = Math.min(MAX_ASPECT, Math.max(MIN_ASPECT, valid));
  const width = Math.min(slot.maxWidth, slot.maxHeight * a);
  return { width, height: width / a };
}
