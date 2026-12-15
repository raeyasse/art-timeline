// The six-room floor plan (ADR-009, SPEC-05a): rooms, doorways, walls, painting slots.
// Coordinates: meters, +Y up, north is −Z. The tables below are in plan coordinates (origin at
// the plan's north-west corner, measured to wall centerlines); everything exported is in world
// coordinates, with the plan centered on the origin.
//
// The rooms form one clockwise loop, 0 → 1 → 2 → 3 → 4 → 5 → 0. The closed gap between rooms
// 1 and 4 is intentional.

export { fitInSlot } from "./layout.js";

/** Wall thickness in meters; walls are centered on their centerlines. */
export const WALL_THICKNESS = 0.3;
/** Clear width of every doorway in meters. */
export const DOOR_WIDTH = 2.4;
/** Height of every doorway in meters. */
export const DOOR_HEIGHT = 3.0;
/** Ceiling height of every room in meters. */
export const CEILING_HEIGHT = 4.5;
/** Add to the visitor radius when passing collisionWalls() (centerlines) to resolveMovement. */
export const COLLISION_PADDING = WALL_THICKNESS / 2;

const PLAN_WIDTH = 44;
const PLAN_DEPTH = 30;
const HALF_THICKNESS = WALL_THICKNESS / 2;

const SLOT_MAX_WIDTH = 2.0;
const SLOT_MAX_HEIGHT = 1.4;
const SLOT_CENTER_Y = 1.6;
const SLOT_MIN_GAP = 0.8;
const SLOT_EDGE_MARGIN = 0.6;
const SLOT_WALL_OFFSET = 0.05;
const SLOT_SPACING = Math.max(SLOT_MIN_GAP, SLOT_EDGE_MARGIN);
const CAPACITY_EPSILON = 1e-9;

const SPAWN_ROOM = 0;
const SPAWN_WALL_DISTANCE = 2;
const YAW_EAST = -Math.PI / 2;

const PLAN_ROOMS = [
  { minX: 0, maxX: 13, minZ: 0, maxZ: 14 },
  { minX: 13, maxX: 31, minZ: 0, maxZ: 14 },
  { minX: 31, maxX: 44, minZ: 0, maxZ: 14 },
  { minX: 29, maxX: 44, minZ: 14, maxZ: 30 },
  { minX: 15, maxX: 29, minZ: 18, maxZ: 30 },
  { minX: 0, maxX: 15, minZ: 14, maxZ: 30 },
];

const PLAN_DOORWAYS = [
  { rooms: [0, 1], x: 13, z: 7, axis: "z" },
  { rooms: [1, 2], x: 31, z: 7, axis: "z" },
  { rooms: [2, 3], x: 37.5, z: 14, axis: "x" },
  { rooms: [3, 4], x: 29, z: 24, axis: "z" },
  { rooms: [4, 5], x: 15, z: 24, axis: "z" },
  { rooms: [5, 0], x: 6.5, z: 14, axis: "x" },
];

/**
 * A room. Bounds are wall centerlines, so the visible floor is WALL_THICKNESS / 2 smaller per side.
 * @typedef {{index:number, minX:number, maxX:number, minZ:number, maxZ:number, center:{x:number,z:number}}} Room
 */
/**
 * One flat wall face seen from inside a room; `normal` is a unit vector pointing into `roomIndex`.
 * @typedef {{start:{x:number,z:number}, end:{x:number,z:number}, normal:{x:number,z:number}, roomIndex:number}} WallFace
 */
/**
 * An opening between two rooms. `center` is on the wall's centerline. `axis` is the direction the
 * wall runs, along which `width` is measured: the 0 ↔ 1 doorway, on a wall of constant x, has
 * axis "z" and is walked through along x.
 * @typedef {{rooms:[number,number], center:{x:number,z:number}, axis:"x"|"z", width:number}} Doorway
 */
/**
 * A painting slot. (x, y, z) is the painting's center; `rotationY` turns a +Z-facing plane
 * to face along the wall normal (into the room), i.e. rotationY = atan2(normal.x, normal.z).
 * @typedef {{x:number,y:number,z:number,rotationY:number,maxWidth:number,maxHeight:number}} Slot
 */
/**
 * One side of a room on its centerline: the wall at `line`, running along `axis` from `lo` to `hi`.
 * `inward` is the sign of the direction into the room, perpendicular to `axis`.
 * @typedef {{axis:"x"|"z", line:number, lo:number, hi:number, inward:1|-1}} Side
 */

function worldX(planX) {
  return planX - PLAN_WIDTH / 2;
}

function worldZ(planZ) {
  return planZ - PLAN_DEPTH / 2;
}

function makeRoom(plan, index) {
  return Object.freeze({
    index,
    minX: worldX(plan.minX),
    maxX: worldX(plan.maxX),
    minZ: worldZ(plan.minZ),
    maxZ: worldZ(plan.maxZ),
    center: Object.freeze({
      x: worldX((plan.minX + plan.maxX) / 2),
      z: worldZ((plan.minZ + plan.maxZ) / 2),
    }),
  });
}

function makeDoorway(plan) {
  return Object.freeze({
    rooms: Object.freeze([...plan.rooms]),
    center: Object.freeze({ x: worldX(plan.x), z: worldZ(plan.z) }),
    axis: plan.axis,
    width: DOOR_WIDTH,
  });
}

/** @type {ReadonlyArray<Readonly<Room>>} The six rooms in walking (chronological) order. */
export const ROOMS = Object.freeze(PLAN_ROOMS.map(makeRoom));

/** @type {ReadonlyArray<Readonly<Doorway>>} The six doorways; doorway i leads from room i to the next. */
export const DOORWAYS = Object.freeze(PLAN_DOORWAYS.map(makeDoorway));

function assertRoomIndex(roomIndex) {
  if (!Number.isInteger(roomIndex) || roomIndex < 0 || roomIndex >= ROOMS.length) {
    throw new RangeError(`roomIndex must be in [0, ${ROOMS.length - 1}], got ${String(roomIndex)}`);
  }
}

/** Point `along` a wall that runs along `axis`, at `across` on the other axis. */
function pointOn(axis, along, across) {
  return axis === "x" ? { x: along, z: across } : { x: across, z: along };
}

/** @returns {Side[]} West, east, north and south side of a room. */
function roomSides(room) {
  return [
    { axis: "z", line: room.minX, lo: room.minZ, hi: room.maxZ, inward: 1 },
    { axis: "z", line: room.maxX, lo: room.minZ, hi: room.maxZ, inward: -1 },
    { axis: "x", line: room.minZ, lo: room.minX, hi: room.maxX, inward: 1 },
    { axis: "x", line: room.maxZ, lo: room.minX, hi: room.maxX, inward: -1 },
  ];
}

/** [lo, hi] of every doorway on the wall line within lo..hi, in ascending order. */
function doorwayIntervals({ axis, line, lo, hi }) {
  const across = axis === "x" ? "z" : "x";
  return DOORWAYS.filter(
    (door) => door.axis === axis && door.center[across] === line && door.center[axis] > lo && door.center[axis] < hi
  )
    .map((door) => [door.center[axis] - door.width / 2, door.center[axis] + door.width / 2])
    .sort((a, b) => a[0] - b[0]);
}

/** The parts of lo..hi left after removing the doorways on that wall line. */
function solidIntervals(span) {
  const intervals = [];
  let from = span.lo;
  for (const [doorLo, doorHi] of doorwayIntervals(span)) {
    intervals.push([from, doorLo]);
    from = doorHi;
  }
  intervals.push([from, span.hi]);
  return intervals;
}

/**
 * Inner wall faces of one room, offset WALL_THICKNESS / 2 from the centerlines, running between
 * the room's inner corners with doorway gaps removed. A face is not split where another room's
 * wall meets it from behind. Order: west, east, north, south.
 * @param {number} roomIndex Room index, 0–5.
 * @returns {WallFace[]} New objects on every call.
 * @throws {RangeError} If roomIndex is out of range.
 */
export function wallFaces(roomIndex) {
  assertRoomIndex(roomIndex);
  return roomSides(ROOMS[roomIndex]).flatMap((side) => {
    const across = side.line + side.inward * HALF_THICKNESS;
    const inner = { ...side, lo: side.lo + HALF_THICKNESS, hi: side.hi - HALF_THICKNESS };
    return solidIntervals(inner).map(([lo, hi]) => ({
      start: pointOn(side.axis, lo, across),
      end: pointOn(side.axis, hi, across),
      normal: pointOn(side.axis, 0, side.inward),
      roomIndex,
    }));
  });
}

/** Room sides with collinear, touching or overlapping ones (shared walls) merged into one span. */
function mergedSides() {
  const sides = ROOMS.flatMap(roomSides).sort(
    (a, b) => a.axis.localeCompare(b.axis) || a.line - b.line || a.lo - b.lo
  );
  const merged = [];
  for (const { axis, line, lo, hi } of sides) {
    const last = merged.at(-1);
    if (last && last.axis === axis && last.line === line && lo <= last.hi) {
      last.hi = Math.max(last.hi, hi);
    } else {
      merged.push({ axis, line, lo, hi });
    }
  }
  return merged;
}

/**
 * Centerlines of all walls with doorway gaps removed; shared walls appear once. Use with
 * resolveMovement and a radius of visitor radius + COLLISION_PADDING.
 * @returns {{start:{x:number,z:number}, end:{x:number,z:number}}[]} New objects on every call.
 */
export function collisionWalls() {
  return mergedSides().flatMap((span) =>
    solidIntervals(span).map(([lo, hi]) => ({
      start: pointOn(span.axis, lo, span.line),
      end: pointOn(span.axis, hi, span.line),
    }))
  );
}

function faceLength(face) {
  return Math.hypot(face.end.x - face.start.x, face.end.z - face.start.z);
}

/** Slots that fit on a face with equal gaps of at least SLOT_SPACING (ends included). */
function faceCapacity(face) {
  const fit = (faceLength(face) - SLOT_SPACING) / (SLOT_MAX_WIDTH + SLOT_SPACING);
  return Math.max(0, Math.floor(fit + CAPACITY_EPSILON));
}

/** Hand out `count` slots round-robin over faces, respecting each face's capacity. */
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

/** `n` slots spaced evenly along a face: n + 1 equal gaps (ends included). */
function slotsOnFace(face, n) {
  const length = faceLength(face);
  const tx = (face.end.x - face.start.x) / length;
  const tz = (face.end.z - face.start.z) / length;
  const gap = (length - n * SLOT_MAX_WIDTH) / (n + 1);
  const rotationY = Math.atan2(face.normal.x, face.normal.z);
  const slots = [];
  for (let k = 0; k < n; k++) {
    const s = gap * (k + 1) + SLOT_MAX_WIDTH * (k + 0.5);
    slots.push({
      x: face.start.x + tx * s + face.normal.x * SLOT_WALL_OFFSET,
      y: SLOT_CENTER_Y,
      z: face.start.z + tz * s + face.normal.z * SLOT_WALL_OFFSET,
      rotationY,
      maxWidth: SLOT_MAX_WIDTH,
      maxHeight: SLOT_MAX_HEIGHT,
    });
  }
  return slots;
}

/**
 * Number of painting slots that fit in a room.
 * @param {number} roomIndex Room index, 0–5.
 * @returns {number} Capacity over all wall faces.
 * @throws {RangeError} If roomIndex is out of range.
 */
export function slotCapacity(roomIndex) {
  return wallFaces(roomIndex).reduce((sum, face) => sum + faceCapacity(face), 0);
}

/**
 * Fixed painting slots for one room. Slots are 2.0 × 1.4 m max, centered at y = 1.6 m, 0.05 m off
 * the wall face, ≥ 0.8 m apart and ≥ 0.6 m from corners and doorway edges, spread round-robin
 * over the room's wall faces, longest first, so a few paintings don't crowd the doorway walls.
 * @param {number} roomIndex Room index, 0–5.
 * @param {number} [count] Slots wanted; defaults to, and is capped at, slotCapacity(roomIndex).
 * @returns {Slot[]} At most `count` slots.
 * @throws {RangeError} If roomIndex is out of range.
 */
export function hangingSlots(roomIndex, count = slotCapacity(roomIndex)) {
  const faces = wallFaces(roomIndex).sort((a, b) => faceLength(b) - faceLength(a));
  const counts = allocate(faces.map(faceCapacity), count);
  return faces.flatMap((face, k) => slotsOnFace(face, counts[k]));
}

/**
 * Room whose floor (between its wall faces) contains a point.
 * @param {number} x World x in meters.
 * @param {number} z World z in meters.
 * @returns {number|null} Room index; null inside a wall or doorway gap, outside every room, or
 *   for non-finite input. Callers keep the last known room on null.
 */
export function roomIndexAt(x, z) {
  for (const room of ROOMS) {
    const insideX = x >= room.minX + HALF_THICKNESS && x <= room.maxX - HALF_THICKNESS;
    const insideZ = z >= room.minZ + HALF_THICKNESS && z <= room.maxZ - HALF_THICKNESS;
    if (insideX && insideZ) return room.index;
  }
  return null;
}

/**
 * Rooms joined to a room by a doorway.
 * @param {number} roomIndex Room index, 0–5.
 * @returns {number[]} Room indexes in ascending order.
 * @throws {RangeError} If roomIndex is out of range.
 */
export function neighbours(roomIndex) {
  assertRoomIndex(roomIndex);
  return DOORWAYS.filter((door) => door.rooms.includes(roomIndex))
    .map(({ rooms: [a, b] }) => (a === roomIndex ? b : a))
    .sort((a, b) => a - b);
}

/**
 * Where the visitor starts: room 0, 2 m from the west wall's centerline, centered in z, looking
 * east at the doorway to room 1.
 * @returns {{x:number, z:number, yaw:number}} Position in meters; yaw in radians (0 = along −Z).
 */
export function spawnPoint() {
  const room = ROOMS[SPAWN_ROOM];
  return { x: room.minX + SPAWN_WALL_DISTANCE, z: room.center.z, yaw: YAW_EAST };
}
