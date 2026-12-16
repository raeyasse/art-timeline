// Corner-map projection (SPEC-06): world meters → map pixels, and yaw → compass heading.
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

const MAX_WEDGE_DEGREES = 170;
const PATH_PRECISION = 2;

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
 * SVG path of a view-cone wedge with its tip at (0, 0), pointing up (−y).
 * @param {number} length Wedge length in pixels.
 * @param {number} fovDegrees Angle of the wedge; clamped to 170° so the arc stays a minor arc.
 * @returns {string} Path data (`d` attribute).
 */
export function wedgePath(length, fovDegrees) {
  const half = (Math.min(fovDegrees, MAX_WEDGE_DEGREES) * Math.PI) / HALF_TURN_DEGREES / 2;
  const x = (length * Math.sin(half)).toFixed(PATH_PRECISION);
  const y = (-length * Math.cos(half)).toFixed(PATH_PRECISION);
  return `M0 0 L-${x} ${y} A${length} ${length} 0 0 1 ${x} ${y} Z`;
}
