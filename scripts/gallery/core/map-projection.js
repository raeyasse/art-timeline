// Corner-map projection (SPEC-06): world meters → map pixels, yaw → compass heading, view-cone occlusion.
// Pure: numbers and objects in, numbers and objects out.

const FULL_TURN_DEGREES = 360;
const HALF_TURN_DEGREES = 180;

/**
 * Bounding box of a set of rooms.
 * @param {ReadonlyArray<{minX:number, maxX:number, minZ:number, maxZ:number}>} rooms At least one room.
 * @returns {{minX:number, maxX:number, minZ:number, maxZ:number}} Smallest box containing every room.
 * @throws {RangeError} When `rooms` is empty.
 */
export function planBounds(rooms) {
  if (rooms.length === 0) throw new RangeError("planBounds needs at least one room");
  const bounds = { minX: Infinity, maxX: -Infinity, minZ: Infinity, maxZ: -Infinity };
  for (const room of rooms) {
    bounds.minX = Math.min(bounds.minX, room.minX);
    bounds.maxX = Math.max(bounds.maxX, room.maxX);
    bounds.minZ = Math.min(bounds.minZ, room.minZ);
    bounds.maxZ = Math.max(bounds.maxZ, room.maxZ);
  }
  return bounds;
}

/**
 * Map size for a given width: the height follows the plan's aspect ratio.
 * @param {{minX:number, maxX:number, minZ:number, maxZ:number}} bounds Plan bounds from planBounds().
 * @param {number} width Map width in pixels.
 * @param {number} padding Empty border on every side, in pixels.
 * @returns {{width:number, height:number}} Map size in pixels.
 */
export function mapSize(bounds, width, padding) {
  const scale = (width - 2 * padding) / (bounds.maxX - bounds.minX);
  return { width, height: (bounds.maxZ - bounds.minZ) * scale + 2 * padding };
}

/**
 * Project a world point onto the map. North (−z) is up, east (+x) is right; one scale on both axes.
 * The plan is centered inside the padded area.
 * @param {{x:number, z:number}} point World position in meters.
 * @param {{minX:number, maxX:number, minZ:number, maxZ:number}} bounds Plan bounds from planBounds().
 * @param {{width:number, height:number}} size Map size in pixels.
 * @param {number} padding Empty border on every side, in pixels.
 * @returns {{x:number, y:number}} Position in map pixels.
 */
export function toMap(point, bounds, size, padding) {
  const spanX = bounds.maxX - bounds.minX;
  const spanZ = bounds.maxZ - bounds.minZ;
  const scale = Math.min((size.width - 2 * padding) / spanX, (size.height - 2 * padding) / spanZ);
  const offsetX = (size.width - spanX * scale) / 2;
  const offsetY = (size.height - spanZ * scale) / 2;
  return {
    x: offsetX + (point.x - bounds.minX) * scale,
    y: offsetY + (point.z - bounds.minZ) * scale,
  };
}

/**
 * Compass heading of a camera yaw.
 * @param {number} yaw Radians; 0 faces −z (north), positive turns left.
 * @returns {number} Degrees clockwise from north, in [0, 360).
 */
export function headingDegrees(yaw) {
  const degrees = (-yaw * HALF_TURN_DEGREES) / Math.PI;
  return ((degrees % FULL_TURN_DEGREES) + FULL_TURN_DEGREES) % FULL_TURN_DEGREES;
}

const DEFAULT_RAYS = 32;
const PARALLEL_EPSILON = 1e-9;
const HIT_EPSILON = 1e-9;

/**
 * Horizontal field of view of a perspective camera.
 * @param {number} verticalFovDegrees Vertical FOV in degrees (three.js `camera.fov`).
 * @param {number} aspect Width divided by height.
 * @returns {number} Horizontal FOV in degrees, below 180.
 */
export function horizontalFovDegrees(verticalFovDegrees, aspect) {
  const halfVertical = (verticalFovDegrees * Math.PI) / HALF_TURN_DEGREES / 2;
  return (2 * Math.atan(Math.tan(halfVertical) * aspect) * HALF_TURN_DEGREES) / Math.PI;
}

/**
 * Distance along a ray to a wall segment.
 * @param {{x:number, z:number}} origin Ray start.
 * @param {number} dx Ray direction x (unit length).
 * @param {number} dz Ray direction z (unit length).
 * @param {{start:{x:number,z:number}, end:{x:number,z:number}}} wall Wall segment.
 * @returns {number} Distance to the hit, or Infinity when the ray misses or runs parallel.
 */
function rayWallDistance(origin, dx, dz, wall) {
  const wx = wall.end.x - wall.start.x;
  const wz = wall.end.z - wall.start.z;
  const denominator = dx * wz - dz * wx;
  if (Math.abs(denominator) < PARALLEL_EPSILON) return Infinity;
  const sx = wall.start.x - origin.x;
  const sz = wall.start.z - origin.z;
  const along = (sx * wz - sz * wx) / denominator;
  const across = (sx * dz - sz * dx) / denominator;
  const onWall = across >= -HIT_EPSILON && across <= 1 + HIT_EPSILON;
  return onWall && along > HIT_EPSILON ? along : Infinity;
}

/**
 * The area a visitor can see inside a view cone: rays are cast evenly across the field of view and
 * each stops at the nearest wall or at `length`.
 * @param {{x:number, z:number}} position Visitor position in meters.
 * @param {number} yaw Camera yaw in radians; 0 faces −z, positive turns left.
 * @param {number} fovRadians Horizontal field of view in radians.
 * @param {number} length Maximum sight distance in meters.
 * @param {ReadonlyArray<{start:{x:number,z:number}, end:{x:number,z:number}}>} walls Wall segments
 *   (collisionWalls() — doorway gaps are simply absent).
 * @param {number} [rays] Number of rays; the result has `rays + 1` points.
 * @returns {{x:number, z:number}[]} World points along the far edge, from the right edge of the view
 *   to the left. The cone is the position followed by these points.
 */
export function visibleConePolygon(position, yaw, fovRadians, length, walls, rays = DEFAULT_RAYS) {
  const points = [];
  for (let i = 0; i <= rays; i += 1) {
    const angle = yaw - fovRadians / 2 + (fovRadians * i) / rays;
    const dx = -Math.sin(angle);
    const dz = -Math.cos(angle);
    let reach = length;
    for (const wall of walls) reach = Math.min(reach, rayWallDistance(position, dx, dz, wall));
    points.push({ x: position.x + dx * reach, z: position.z + dz * reach });
  }
  return points;
}
