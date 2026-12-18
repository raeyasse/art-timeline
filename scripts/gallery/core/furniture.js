// Benches and rugs of the three largest rooms (SPEC-09a): placement, collision segments, rug
// colours and the shape of the tufted seat. Pure data and math; meters, +Y up.

import { ERAS } from "./eras.js";
import { ERA_STYLES } from "./era-style.js";
import { COLLISION_PADDING, ROOMS } from "./floor-plan.js";

/** Bench size along its long and short side. */
export const BENCH_LENGTH = 2;
export const BENCH_WIDTH = 0.6;
/** Height of the seat's top. */
export const SEAT_TOP = 0.45;
const SEATED_EYE_HEIGHT = SEAT_TOP + 0.75;
const SEAT_EDGE_CLEARANCE = 0.15;
const SEAT_SIDE_OFFSET = 0.12;

/** Rug size per furnished room: `length` along the bench, `width` across it. */
const RUG_SIZES = Object.freeze({
  1: Object.freeze({ length: 5.5, width: 3.5 }),
  3: Object.freeze({ length: 5, width: 3.5 }),
  5: Object.freeze({ length: 5, width: 3.5 }),
});

const FIELD_SHADE = 0.6;
/** Added to each channel of the field for the low-contrast pattern. */
const PATTERN_LIFT = 14;
const BORDER_COLOR = "#d6cab0";
const LINE_COLOR = "#b08d4a";

const TUFT_ROWS = Object.freeze([
  Object.freeze({ v: -0.15, count: 5 }),
  Object.freeze({ v: 0, count: 4 }),
  Object.freeze({ v: 0.15, count: 5 }),
]);
const TUFT_SPACING = 0.36;
const TUFT_RADIUS = 0.08;
const TUFT_DEPTH = 0.022;
const EDGE_RADIUS = 0.06;
const EDGE_DROP = 0.03;

/**
 * @typedef {object} Placement
 * @property {number} roomIndex
 * @property {{x:number,z:number}} center Centre of both bench and rug.
 * @property {"x"|"z"} axis Room axis the bench's long side runs along.
 */
/** @typedef {{minX:number,maxX:number,minZ:number,maxZ:number}} Rect Floor rectangle. */

function makePlacement(roomIndex) {
  const { center, minX, maxX, minZ, maxZ } = ROOMS[roomIndex];
  return Object.freeze({ roomIndex, center, axis: maxX - minX > maxZ - minZ ? "x" : "z" });
}

const PLACEMENTS = Object.freeze(Object.keys(RUG_SIZES).map(Number).map(makePlacement));

/**
 * One entry per furnished room, centred on its floor.
 * @returns {ReadonlyArray<Readonly<Placement>>}
 */
export function furniturePlacements() {
  return PLACEMENTS;
}

/** Rectangle of `length` along the placement's axis and `width` across it. */
function rectAround({ center, axis }, length, width) {
  const halfX = (axis === "x" ? length : width) / 2;
  const halfZ = (axis === "x" ? width : length) / 2;
  return { minX: center.x - halfX, maxX: center.x + halfX, minZ: center.z - halfZ, maxZ: center.z + halfZ };
}

/**
 * Floor footprint of a bench.
 * @param {Placement} placement
 * @returns {Rect}
 */
export function benchRect(placement) {
  return rectAround(placement, BENCH_LENGTH, BENCH_WIDTH);
}

/**
 * Floor footprint of a rug.
 * @param {Placement} placement
 * @returns {Rect}
 */
export function rugRect(placement) {
  const { length, width } = RUG_SIZES[placement.roomIndex];
  return rectAround(placement, length, width);
}

/**
 * World position of a point on a bench.
 * @param {Placement} placement
 * @param {number} u Distance from the centre along the bench.
 * @param {number} v Distance from the centre across the bench.
 * @returns {{x:number, z:number}} A turn about +Y, not a mirroring, for benches along z.
 */
export function benchToWorld({ center, axis }, u, v) {
  return axis === "x" ? { x: center.x + u, z: center.z + v } : { x: center.x + v, z: center.z - u };
}

/** Sit near the clicked part of the cushion and face the wall on the visitor's approach side. */
export function benchSeatAt(hit, visitor) {
  const placement = PLACEMENTS.find((bench) => {
    const { minX, maxX, minZ, maxZ } = benchRect(bench);
    return hit.x >= minX && hit.x <= maxX && hit.z >= minZ && hit.z <= maxZ;
  });
  if (!placement) return null;
  const { center, axis } = placement;
  const along = axis === "x" ? hit.x - center.x : center.z - hit.z;
  const across = axis === "x" ? visitor.z - center.z : visitor.x - center.x;
  const end = BENCH_LENGTH / 2 - SEAT_EDGE_CLEARANCE;
  const side = across < 0 ? -1 : 1;
  const position = benchToWorld(placement, Math.max(-end, Math.min(along, end)), side * SEAT_SIDE_OFFSET);
  const outward = benchToWorld(placement, 0, side);
  const yaw = Math.atan2(center.x - outward.x, center.z - outward.z);
  return { position: { ...position, y: SEATED_EYE_HEIGHT }, yaw };
}

/**
 * Four collision segments per bench, shaped like collisionWalls() entries. They are inset by
 * COLLISION_PADDING because the controls add it to the visitor radius for every segment.
 * @returns {{start:{x:number,z:number}, end:{x:number,z:number}}[]} New objects on every call.
 */
export function benchWalls() {
  return PLACEMENTS.flatMap((placement) => {
    const rect = benchRect(placement);
    const minX = rect.minX + COLLISION_PADDING;
    const maxX = rect.maxX - COLLISION_PADDING;
    const minZ = rect.minZ + COLLISION_PADDING;
    const maxZ = rect.maxZ - COLLISION_PADDING;
    const corners = [{ x: minX, z: minZ }, { x: maxX, z: minZ }, { x: maxX, z: maxZ }, { x: minX, z: maxZ }];
    return corners.map((corner, k) => ({ start: { ...corner }, end: { ...corners[(k + 1) % corners.length] } }));
  });
}

/** Apply `change` to each channel of a "#rrggbb" colour. */
function mapChannels(hex, change) {
  const channels = [1, 3, 5].map((i) => {
    const value = Math.min(255, Math.round(change(parseInt(hex.slice(i, i + 2), 16))));
    return value.toString(16).padStart(2, "0");
  });
  return `#${channels.join("")}`;
}

/**
 * Rug colours of a furnished room: a deep shade of its wall colour, a slightly lighter pattern,
 * an ivory border and a gold line.
 * @param {number} roomIndex
 * @returns {{field:string, pattern:string, border:string, line:string}} "#rrggbb" (sRGB).
 * @throws {RangeError} If the room has no rug.
 */
export function rugColors(roomIndex) {
  if (!Object.hasOwn(RUG_SIZES, roomIndex)) throw new RangeError(`Room ${String(roomIndex)} has no rug`);
  const field = mapChannels(ERA_STYLES[ERAS[roomIndex].id].wallColor, (value) => value * FIELD_SHADE);
  const pattern = mapChannels(field, (value) => value + PATTERN_LIFT);
  return { field, pattern, border: BORDER_COLOR, line: LINE_COLOR };
}

/** Button positions, `u` along the bench and `v` across it, in offset rows (a diamond pattern). */
const TUFTS = Object.freeze(TUFT_ROWS.flatMap(({ v, count }) =>
  Array.from({ length: count }, (_, k) => Object.freeze({ u: (k - (count - 1) / 2) * TUFT_SPACING, v }))
));

/**
 * Where the seat's buttons sit, relative to the bench's centre.
 * @returns {ReadonlyArray<Readonly<{u:number, v:number}>>}
 */
export function tuftPoints() {
  return TUFTS;
}

/**
 * How far the seat's surface lies below SEAT_TOP: a dimple around each button and rounded edges.
 * @param {number} u Distance from the centre along the bench.
 * @param {number} v Distance from the centre across the bench.
 * @returns {number} Meters, 0 or more.
 */
export function seatDrop(u, v) {
  const toEdge = Math.max(0, Math.min(BENCH_LENGTH / 2 - Math.abs(u), BENCH_WIDTH / 2 - Math.abs(v)));
  let drop = EDGE_DROP * Math.max(0, 1 - toEdge / EDGE_RADIUS) ** 2;
  for (const tuft of TUFTS) {
    const share = Math.hypot(u - tuft.u, v - tuft.v) / TUFT_RADIUS;
    if (share < 1) drop += TUFT_DEPTH * (1 - share * share) ** 2;
  }
  return drop;
}
