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
