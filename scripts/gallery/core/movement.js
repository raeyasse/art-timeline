// Keyboard → horizontal velocity, and position integration.
// Coordinates: meters, +Y up, movement on the XZ plane. Yaw is a right-handed rotation
// about +Y (same as Three.js `rotation.y`): at yaw 0 the visitor looks along −Z, so
// forward = (−sin yaw, −cos yaw) and right = (cos yaw, −sin yaw).

const DEFAULT_SPEED = 3;
const FORWARD_KEYS = ["KeyW", "ArrowUp"];
const BACK_KEYS = ["KeyS", "ArrowDown"];
const LEFT_KEYS = ["KeyA", "ArrowLeft"];
const RIGHT_KEYS = ["KeyD", "ArrowRight"];

function anyPressed(keys, codes) {
  return codes.some((code) => keys.has(code)) ? 1 : 0;
}

/**
 * Velocity on the XZ plane from pressed keys, relative to the view yaw.
 * Diagonals are normalized so they are not √2 faster; opposite keys cancel.
 * @param {{has(code:string):boolean}} keys Set of pressed `KeyboardEvent.code` values.
 * @param {number} yaw View yaw in radians (0 = looking along −Z).
 * @param {number} [speed=3] Walk speed in m/s.
 * @returns {{x:number, z:number}} Velocity in m/s.
 */
export function velocityFromKeys(keys, yaw, speed = DEFAULT_SPEED) {
  const forward = anyPressed(keys, FORWARD_KEYS) - anyPressed(keys, BACK_KEYS);
  const strafe = anyPressed(keys, RIGHT_KEYS) - anyPressed(keys, LEFT_KEYS);
  if (forward === 0 && strafe === 0) return { x: 0, z: 0 };

  const scale = speed / Math.hypot(forward, strafe);
  const sin = Math.sin(yaw);
  const cos = Math.cos(yaw);
  return {
    x: (-sin * forward + cos * strafe) * scale,
    z: (-cos * forward - sin * strafe) * scale,
  };
}

/**
 * Integrate a position over one frame (no collision; see resolveMovement).
 * @param {{x:number, z:number}} pos Current position in meters.
 * @param {{x:number, z:number}} velocity Velocity in m/s.
 * @param {number} dt Frame time in seconds.
 * @returns {{x:number, z:number}} New position.
 */
export function stepPosition(pos, velocity, dt) {
  return { x: pos.x + velocity.x * dt, z: pos.z + velocity.z * dt };
}
