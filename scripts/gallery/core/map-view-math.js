// Camera math for the bird's-eye map view (SPEC-07). Pure: numbers/objects in and out.
// Coordinates: meters, +Y up, north is −Z. Yaw 0 looks along −Z; pitch −π/2 looks straight down.

import { CEILING_HEIGHT, DOORWAYS, ROOMS } from "./floor-plan.js";
import { lerpPose } from "./zoom-math.js";

/** Visitor eye height in meters. Must match EYE_HEIGHT in shell/scene.js. */
export const EYE_HEIGHT = 1.6;

/** Height at which the camera travels sideways, clear of the ceilings and wall tops. */
const TRAVEL_HEIGHT = CEILING_HEIGHT + 1;
/** Extra height so the plan doesn't touch the edges of the view. */
const OVERVIEW_MARGIN = 1.12;
/** Distance inside a room from the doorway's wall centerline. */
const ENTRY_DISTANCE = 1.2;
const DEGREES_TO_RADIANS = Math.PI / 180;
const FULL_TURN = Math.PI * 2;

/** @typedef {{x:number,y:number,z:number}} Point */
/** @typedef {{position:Point, yaw:number, pitch:number}} View Camera position and angles in radians. */
/**
 * A camera move: straight lines through `points`, `length` meters in total.
 * @typedef {{from:View, to:View, points:Point[], length:number}} FlightPath
 */

/**
 * Camera pose above the center of the plan, looking straight down (north up), high enough that
 * every room fits the view from floor to wall top.
 * @param {ReadonlyArray<{minX:number,maxX:number,minZ:number,maxZ:number}>} rooms ROOMS.
 * @param {number} fovDegrees Vertical field of view in degrees.
 * @param {number} aspect View width / height.
 * @returns {{position:Point, lookAt:Point}}
 */
export function overviewPose(rooms, fovDegrees, aspect) {
  const minX = Math.min(...rooms.map((room) => room.minX));
  const maxX = Math.max(...rooms.map((room) => room.maxX));
  const minZ = Math.min(...rooms.map((room) => room.minZ));
  const maxZ = Math.max(...rooms.map((room) => room.maxZ));
  const tan = Math.tan((fovDegrees * DEGREES_TO_RADIANS) / 2);
  const fitHeight = Math.max((maxZ - minZ) / 2 / tan, (maxX - minX) / 2 / (tan * aspect));
  const x = (minX + maxX) / 2;
  const z = (minZ + maxZ) / 2;
  return {
    position: { x, y: CEILING_HEIGHT + fitHeight * OVERVIEW_MARGIN, z },
    lookAt: { x, y: 0, z },
  };
}

/**
 * Where a visitor stands after walking into a room: just inside the doorway, at eye height,
 * facing straight into the room.
 * @param {number} roomIndex Room to enter.
 * @param {number} fromRoomIndex Room the visitor comes from; must share a doorway with `roomIndex`.
 * @returns {{position:Point, yaw:number}}
 * @throws {RangeError} If the rooms share no doorway.
 */
export function roomEntryPose(roomIndex, fromRoomIndex) {
  const door = DOORWAYS.find(
    ({ rooms }) => roomIndex !== fromRoomIndex && rooms.includes(roomIndex) && rooms.includes(fromRoomIndex)
  );
  if (!door) throw new RangeError(`No doorway between rooms ${String(fromRoomIndex)} and ${String(roomIndex)}`);
  const { center } = ROOMS[roomIndex];
  const inwardX = door.axis === "z" ? Math.sign(center.x - door.center.x) : 0;
  const inwardZ = door.axis === "x" ? Math.sign(center.z - door.center.z) : 0;
  return {
    position: {
      x: door.center.x + inwardX * ENTRY_DISTANCE,
      y: EYE_HEIGHT,
      z: door.center.z + inwardZ * ENTRY_DISTANCE,
    },
    yaw: Math.atan2(0 - inwardX, 0 - inwardZ),
  };
}

function distanceBetween(a, b) {
  return Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z);
}

/**
 * Plan a camera move that never crosses walls: below the ceiling it only moves vertically,
 * straight above its start and its end, and it travels sideways above the ceiling.
 * @param {View} from Start view.
 * @param {View} to End view.
 * @returns {FlightPath} Path for lerpView(). Inputs are not mutated.
 */
export function flightPath(from, to) {
  const start = { ...from.position };
  const end = { ...to.position };
  const points = [start];
  if (start.x !== end.x || start.z !== end.z) {
    if (start.y < TRAVEL_HEIGHT) points.push({ ...start, y: TRAVEL_HEIGHT });
    if (end.y < TRAVEL_HEIGHT) points.push({ ...end, y: TRAVEL_HEIGHT });
  }
  points.push(end);
  let length = 0;
  for (let i = 1; i < points.length; i++) length += distanceBetween(points[i - 1], points[i]);
  return {
    from: { position: { ...start }, yaw: from.yaw, pitch: from.pitch },
    to: { position: { ...end }, yaw: to.yaw, pitch: to.pitch },
    points,
    length,
  };
}

/** Point `distance` meters along a path's straight lines. */
function pointAlong({ points }, distance) {
  let remaining = distance;
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1];
    const b = points[i];
    const segment = distanceBetween(a, b);
    if (remaining < segment) {
      const k = remaining / segment;
      return { x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k, z: a.z + (b.z - a.z) * k };
    }
    remaining -= segment;
  }
  return { ...points.at(-1) };
}

/** `yaw` plus whole turns, so that going there from `fromYaw` is at most half a turn. */
function nearestYaw(fromYaw, yaw) {
  return yaw - Math.round((yaw - fromYaw) / FULL_TURN) * FULL_TURN;
}

/**
 * Eased camera view along a flight path. lerpPose eases the distance travelled and, in its
 * second point, pitch and yaw: easing angles instead of a look-at point keeps the camera from
 * spinning when it ends up looking straight down.
 * @param {FlightPath} path Result of flightPath().
 * @param {number} t Progress; clamped to [0, 1], NaN treated as 0.
 * @returns {View} New view. Exactly the path's start at t ≤ 0 and its end at t ≥ 1.
 */
export function lerpView(path, t) {
  const { from, to, length } = path;
  if (t >= 1) return { position: { ...to.position }, yaw: to.yaw, pitch: to.pitch };
  const eased = lerpPose(
    { position: { x: 0, y: 0, z: 0 }, lookAt: { x: from.pitch, y: from.yaw, z: 0 } },
    { position: { x: length, y: 0, z: 0 }, lookAt: { x: to.pitch, y: nearestYaw(from.yaw, to.yaw), z: 0 } },
    t
  );
  return { position: pointAlong(path, eased.position.x), yaw: eased.lookAt.y, pitch: eased.lookAt.x };
}

/**
 * Ceiling opacity for a camera height: solid at eye height, fully transparent by the time the
 * camera reaches the ceiling, so it never passes through a visible one.
 * @param {number} cameraY Camera height in meters.
 * @returns {number} Opacity in [0, 1].
 */
export function ceilingOpacity(cameraY) {
  const opacity = (CEILING_HEIGHT - cameraY) / (CEILING_HEIGHT - EYE_HEIGHT);
  return Math.min(1, Math.max(0, opacity));
}
