// A short camera move between a bench and the visitor's standing position beside it.

import { Euler, Vector3 } from "three";
import { easeInOut, nearestYaw } from "../core/zoom-math.js";

const SIT_DURATION = 0.9;
const STAND_DURATION = 0.55;
const SEATED_CLASS = "is-seated";

export function createSeating(root, camera) {
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  const rotation = new Euler(0, 0, 0, "YXZ");
  let standingPosition = null;
  let transition = null;

  function clear() {
    standingPosition = null;
    transition = null;
    root.classList.remove(SEATED_CLASS);
  }

  function moveTo(position, yaw) {
    const standingUp = yaw === undefined;
    const to = new Vector3(position.x, position.y, position.z);
    if (reducedMotion.matches) {
      camera.position.copy(to);
      if (standingUp) clear();
      else camera.quaternion.setFromEuler(rotation.set(0, yaw, 0));
      return;
    }
    rotation.setFromQuaternion(camera.quaternion);
    transition = {
      from: camera.position.clone(), to, standingUp, elapsed: 0,
      duration: standingUp ? STAND_DURATION : SIT_DURATION,
      fromPitch: rotation.x, fromYaw: rotation.y,
      toYaw: standingUp ? rotation.y : nearestYaw(rotation.y, yaw),
    };
  }

  function sit({ position, yaw }) {
    standingPosition = camera.position.clone();
    root.classList.add(SEATED_CLASS);
    moveTo(position, yaw);
  }

  function stand() {
    if (!standingPosition || transition?.standingUp) return;
    root.classList.remove(SEATED_CLASS);
    moveTo(standingPosition);
  }

  function update(dt) {
    if (!transition) return;
    transition.elapsed += dt;
    const time = Math.min(transition.elapsed / transition.duration, 1);
    const progress = easeInOut(time);
    camera.position.lerpVectors(transition.from, transition.to, progress);
    if (!transition.standingUp) {
      const pitch = transition.fromPitch * (1 - progress);
      const yaw = transition.fromYaw + (transition.toYaw - transition.fromYaw) * progress;
      camera.quaternion.setFromEuler(rotation.set(pitch, yaw, 0));
    }
    if (time < 1) return;
    if (transition.standingUp) clear();
    else transition = null;
  }

  return { sit, stand, update, clear, isActive: () => standingPosition !== null, isMoving: () => transition !== null };
}
