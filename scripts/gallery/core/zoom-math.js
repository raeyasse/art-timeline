// Camera poses for zooming into a painting (SPEC-03). Pure: numbers/objects in and out.
// A pose is { position:{x,y,z}, lookAt:{x,y,z} } in meters.

const DEFAULT_ZOOM_DISTANCE = 1.2;

/** @typedef {{x:number,y:number,z:number}} Point */
/** @typedef {{position:Point, lookAt:Point}} Pose */

/** Clamp t to [0, 1]; NaN becomes 0. */
function clamp01(t) {
  if (!(t > 0)) return 0;
  return t > 1 ? 1 : t;
}

/** Smoothstep ease-in-out on [0, 1]: monotonic, 0 → 0, 1 → 1. */
function easeInOut(t) {
  return t * t * (3 - 2 * t);
}

function lerpPoint(a, b, k) {
  return { x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k, z: a.z + (b.z - a.z) * k };
}

/**
 * Camera pose that faces a painting from `distance` meters in front of it, along the
 * painting's wall normal, at the painting's height.
 * @param {{x:number,y:number,z:number,rotationY:number}} slot Painting slot from hangingSlots();
 *   the normal is (sin rotationY, 0, cos rotationY).
 * @param {number} [distance=1.2] Distance from the painting in meters.
 * @returns {Pose} Camera position and the point it looks at (the painting center).
 */
export function zoomTarget(slot, distance = DEFAULT_ZOOM_DISTANCE) {
  const nx = Math.sin(slot.rotationY);
  const nz = Math.cos(slot.rotationY);
  return {
    position: { x: slot.x + nx * distance, y: slot.y, z: slot.z + nz * distance },
    lookAt: { x: slot.x, y: slot.y, z: slot.z },
  };
}

/**
 * Eased interpolation between two poses.
 * @param {Pose} from Pose at t = 0.
 * @param {Pose} to Pose at t = 1.
 * @param {number} t Progress; clamped to [0, 1], NaN treated as 0.
 * @returns {Pose} New pose; inputs are not mutated. Exactly `from` at t ≤ 0 and `to` at t ≥ 1.
 */
export function lerpPose(from, to, t) {
  const clamped = clamp01(t);
  if (clamped === 0) return { position: { ...from.position }, lookAt: { ...from.lookAt } };
  if (clamped === 1) return { position: { ...to.position }, lookAt: { ...to.lookAt } };
  const k = easeInOut(clamped);
  return { position: lerpPoint(from.position, to.position, k), lookAt: lerpPoint(from.lookAt, to.lookAt, k) };
}
