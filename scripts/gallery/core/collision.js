// Visitor-vs-wall collision on the XZ plane (meters, +Y up).
// The visitor is a circle of `radius`; walls are two-sided zero-thickness segments.
// Doorways are simply gaps between segments. For the gallery, pass floor-plan.js's
// collisionWalls() (wall centerlines) and add COLLISION_PADDING to the radius, so the visitor
// stops at the wall's face.
//
// Anti-tunneling: the move is split into substeps no longer than radius / 2. A circle that
// starts ≥ radius from a wall line and moves less than radius cannot reach the other side
// in one substep, so the push-out after each substep always pushes back toward the start side.

const DEFAULT_RADIUS = 0.35;
const SUBSTEP_FRACTION = 0.5;
const PUSH_PASSES = 3;
const MIN_SEPARATION = 1e-12;

/**
 * Move a circle from `from` toward `to`, stopping it `radius` from walls. Only the part of the
 * motion going into a wall is removed, so sliding along walls is preserved.
 * @param {{x:number, z:number}} from Current position (meters).
 * @param {{x:number, z:number}} to Desired position (meters).
 * @param {Array<{start:{x:number,z:number}, end:{x:number,z:number}}>} walls Wall segments (see collisionWalls in floor-plan.js).
 * @param {number} [radius=0.35] Visitor radius in meters.
 * @returns {{x:number, z:number}} Resolved position; `from` if `to` is not finite.
 */
export function resolveMovement(from, to, walls, radius = DEFAULT_RADIUS) {
  if (!Number.isFinite(to.x) || !Number.isFinite(to.z)) return { x: from.x, z: from.z };

  const dx = to.x - from.x;
  const dz = to.z - from.z;
  const steps = Math.max(1, Math.ceil(Math.hypot(dx, dz) / (radius * SUBSTEP_FRACTION)));
  const stepX = dx / steps;
  const stepZ = dz / steps;
  let x = from.x;
  let z = from.z;
  let blocked = false;

  for (let s = 0; s < steps; s++) {
    x += stepX;
    z += stepZ;
    for (let pass = 0; pass < PUSH_PASSES; pass++) {
      let pushed = false;
      for (const wall of walls) {
        const sx = wall.start.x;
        const sz = wall.start.z;
        const ex = wall.end.x - sx;
        const ez = wall.end.z - sz;
        const lengthSq = ex * ex + ez * ez;
        const t = lengthSq === 0 ? 0 : Math.max(0, Math.min(1, ((x - sx) * ex + (z - sz) * ez) / lengthSq));
        const cx = sx + t * ex;
        const cz = sz + t * ez;
        let ox = x - cx;
        let oz = z - cz;
        const distance = Math.hypot(ox, oz);
        if (distance >= radius) continue;
        if (distance > MIN_SEPARATION) {
          ox /= distance;
          oz /= distance;
        } else {
          // Exactly on the wall line: push back against this substep's motion.
          const back = Math.hypot(stepX, stepZ) || 1;
          ox = -stepX / back;
          oz = -stepZ / back;
        }
        x = cx + ox * radius;
        z = cz + oz * radius;
        pushed = true;
        blocked = true;
      }
      if (!pushed) break;
    }
  }
  // Unblocked moves return the exact target (summing substeps would drift by float error).
  return blocked ? { x, z } : { x: to.x, z: to.z };
}
