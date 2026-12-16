// Mouse look (pointer lock) and keyboard walking (SPEC-02 behavior 7).
// Each frame: velocityFromKeys → stepPosition → resolveMovement → camera x/z.

import { Euler } from "three";
import { PointerLockControls } from "three/addons/controls/PointerLockControls.js";
import { velocityFromKeys, stepPosition } from "../core/movement.js";
import { resolveMovement } from "../core/collision.js";
import { COLLISION_PADDING } from "../core/floor-plan.js";

const MOVEMENT_CODES = new Set([
  "KeyW", "KeyA", "KeyS", "KeyD", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight",
]);
const YAW_ORDER = "YXZ";
const VISITOR_RADIUS = 0.35;
/** Walls are passed as centerlines, so the radius includes half the wall thickness. */
const COLLISION_RADIUS = VISITOR_RADIUS + COLLISION_PADDING;

/**
 * Pointer-lock look plus collision-checked WASD/arrow movement on the XZ plane.
 * Movement only happens while the pointer is locked.
 * @param {import("three").PerspectiveCamera} camera Camera to move (its y stays at eye height).
 * @param {HTMLCanvasElement} canvas Renderer canvas (pointer lock target).
 * @param {Array<{start:{x:number,z:number}, end:{x:number,z:number}}>} walls Wall centerlines from collisionWalls().
 * @param {{onLockChange:(locked:boolean) => void}} callbacks Notified when the pointer locks or unlocks.
 * @returns {{requestLock:() => void, update:(dt:number) => void, getYaw:() => number, dispose:() => void}}
 *   `getYaw` returns the camera's yaw in radians (0 faces −Z), unaffected by pitch.
 */
export function createControls(camera, canvas, walls, { onLockChange }) {
  const controls = new PointerLockControls(camera, canvas);
  const keys = new Set();
  const view = new Euler(0, 0, 0, YAW_ORDER);

  const handleLock = () => onLockChange(true);
  const handleUnlock = () => {
    keys.clear();
    onLockChange(false);
  };
  const handleKeyDown = (event) => {
    if (!controls.isLocked || !MOVEMENT_CODES.has(event.code)) return;
    event.preventDefault();
    keys.add(event.code);
  };
  const handleKeyUp = (event) => keys.delete(event.code);
  const handleBlur = () => keys.clear();

  controls.addEventListener("lock", handleLock);
  controls.addEventListener("unlock", handleUnlock);
  document.addEventListener("keydown", handleKeyDown);
  document.addEventListener("keyup", handleKeyUp);
  window.addEventListener("blur", handleBlur);

  /**
   * Ask for pointer lock. Must run inside a user gesture. A refused request (e.g. the
   * browser's short re-lock delay after Esc) is ignored; the start card stays up.
   */
  function requestLock() {
    const request = canvas.requestPointerLock();
    if (request && typeof request.catch === "function") request.catch(() => {});
  }

  function update(dt) {
    if (!controls.isLocked || keys.size === 0) return;
    view.setFromQuaternion(camera.quaternion, YAW_ORDER);
    const velocity = velocityFromKeys(keys, view.y);
    const target = stepPosition(camera.position, velocity, dt);
    const resolved = resolveMovement(camera.position, target, walls, COLLISION_RADIUS);
    camera.position.x = resolved.x;
    camera.position.z = resolved.z;
  }

  /** Yaw in radians (0 faces −Z, positive turns left), read as Euler YXZ; reuses one Euler. */
  function getYaw() {
    view.setFromQuaternion(camera.quaternion, YAW_ORDER);
    return view.y;
  }

  function dispose() {
    controls.removeEventListener("lock", handleLock);
    controls.removeEventListener("unlock", handleUnlock);
    document.removeEventListener("keydown", handleKeyDown);
    document.removeEventListener("keyup", handleKeyUp);
    window.removeEventListener("blur", handleBlur);
    controls.dispose();
  }

  return { requestLock, update, getYaw, dispose };
}
