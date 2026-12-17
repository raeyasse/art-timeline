// Soft drop shadows behind the frames (SPEC-09c): one shared gradient texture and one InstancedMesh
// per caller. Sizes come from core/frame-profiles.js.

import { CanvasTexture, InstancedMesh, MeshBasicMaterial, Object3D, PlaneGeometry } from "three";
import { SHADOW, shadowRect } from "../core/frame-profiles.js";

/** How far floor-plan.js hangs slots in front of the wall face. */
const SLOT_WALL_OFFSET = 0.05;

const TEXTURE_SIZE = 128;
const MAX_ALPHA = 255;
/** Draw behind the paintings (default 0) so the shadow never covers a frame. */
const RENDER_ORDER = -1;

let sharedShadowTexture = null;
let shadowTextureUsers = 0;

/** 0 at the edge of the texture, easing up to 1 at `feather` of the way in. */
function ramp(position) {
  const edge = Math.min(position, 1 - position) / SHADOW.feather;
  const t = Math.min(1, Math.max(0, edge));
  return t * t * (3 - 2 * t);
}

/** Black with a feathered alpha edge, shared across paintings and wall labels. */
function acquireShadowTexture() {
  if (!sharedShadowTexture) {
    const canvas = document.createElement("canvas");
    canvas.width = TEXTURE_SIZE;
    canvas.height = TEXTURE_SIZE;
    const ctx = canvas.getContext("2d");
    const image = ctx.createImageData(TEXTURE_SIZE, TEXTURE_SIZE);
    for (let y = 0; y < TEXTURE_SIZE; y += 1) {
      for (let x = 0; x < TEXTURE_SIZE; x += 1) {
        const alpha = ramp((x + 0.5) / TEXTURE_SIZE) * ramp((y + 0.5) / TEXTURE_SIZE);
        image.data[(y * TEXTURE_SIZE + x) * 4 + 3] = Math.round(alpha * MAX_ALPHA);
      }
    }
    ctx.putImageData(image, 0, 0);
    sharedShadowTexture = new CanvasTexture(canvas);
  }
  shadowTextureUsers += 1;
  return sharedShadowTexture;
}

function releaseShadowTexture() {
  shadowTextureUsers -= 1;
  if (shadowTextureUsers <= 0 && sharedShadowTexture) {
    sharedShadowTexture.dispose();
    sharedShadowTexture = null;
    shadowTextureUsers = 0;
  }
}

/**
 * The shadows of all paintings (or wall labels).
 * @param {import("three").Scene} scene Target scene.
 * @param {number} capacity Most shadows there can be.
 * @returns {{add:() => number, set:(index:number, slot:object, layout:object) => void, dispose:() => void}}
 *   `add()` reserves an instance; `set()` places it behind the painting hung in `slot` with `layout`.
 */
export function createFrameShadows(scene, capacity) {
  const geometry = new PlaneGeometry(1, 1);
  const texture = acquireShadowTexture();
  const material = new MeshBasicMaterial({
    map: texture, transparent: true, opacity: SHADOW.opacity, depthWrite: false, toneMapped: false,
  });
  const mesh = new InstancedMesh(geometry, material, capacity);
  mesh.count = 0;
  mesh.frustumCulled = false;
  mesh.renderOrder = RENDER_ORDER;
  mesh.raycast = () => {};
  scene.add(mesh);

  const dummy = new Object3D();

  function add() {
    const index = mesh.count;
    mesh.count += 1;
    return index;
  }

  function set(index, slot, layout) {
    const rect = shadowRect(layout);
    dummy.position.set(slot.x, rect.centerY, slot.z);
    dummy.rotation.set(0, slot.rotationY, 0);
    dummy.translateZ(SHADOW.wallOffset - SLOT_WALL_OFFSET);
    dummy.scale.set(rect.width, rect.height, 1);
    dummy.updateMatrix();
    mesh.setMatrixAt(index, dummy.matrix);
    mesh.instanceMatrix.needsUpdate = true;
  }

  function dispose() {
    scene.remove(mesh);
    mesh.dispose();
    geometry.dispose();
    material.dispose();
    releaseShadowTexture();
  }

  return { add, set, dispose };
}
