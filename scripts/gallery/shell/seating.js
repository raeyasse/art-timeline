// A short camera move between a bench and the visitor's standing position beside it.

import { Euler, Quaternion, Vector3 } from "three";
import { easeInOut } from "../core/zoom-math.js";

const DURATION = 0.55;
const SEATED_PITCH = -Math.PI / 18;
const SEATED_CLASS = "is-seated";

export function createSeating(root, camera) {
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  const rotation = new Euler(0, 0, 0, "YXZ");
  const lastRotation = new Quaternion();
  let standingPosition = null;
  let transition = null;

  function clear() {
    standingPosition = null;
    transition = null;
    root.classList.remove(SEATED_CLASS);
  }

  function moveTo(position, standingUp) {
    const to = new Vector3(position.x, position.y, position.z);
    if (reducedMotion.matches) {
      camera.position.copy(to);
      if (standingUp) clear();
      return;
    }
    rotation.setFromQuaternion(camera.quaternion);
    lastRotation.copy(camera.quaternion);
    transition = {
      from: camera.position.clone(), to, standingUp, elapsed: 0,
      liftView: !standingUp && rotation.x < SEATED_PITCH,
      fromPitch: rotation.x,
    };
  }

  function sit(position) {
    standingPosition = camera.position.clone();
    root.classList.add(SEATED_CLASS);
    moveTo(position, false);
  }

  function stand() {
    if (!standingPosition || transition?.standingUp) return;
    root.classList.remove(SEATED_CLASS);
    moveTo(standingPosition, true);
  }

  function update(dt) {
    if (!transition) return;
    transition.elapsed += dt;
    const time = Math.min(transition.elapsed / DURATION, 1);
    const progress = easeInOut(time);
    camera.position.lerpVectors(transition.from, transition.to, progress);
    // Ease up from looking at the cushion. Mouse input immediately takes over the view.
    if (transition.liftView && !camera.quaternion.equals(lastRotation)) transition.liftView = false;
    if (transition.liftView) {
      rotation.x = transition.fromPitch + (SEATED_PITCH - transition.fromPitch) * progress;
      camera.quaternion.setFromEuler(rotation);
      lastRotation.copy(camera.quaternion);
    }
    if (time < 1) return;
    if (transition.standingUp) clear();
    else transition = null;
  }

  return { sit, stand, update, clear, isActive: () => standingPosition !== null, isMoving: () => transition !== null };
}
