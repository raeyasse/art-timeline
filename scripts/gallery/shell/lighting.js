// Gallery lighting (SPEC-08b, SPEC-09b): one neutral laylight per room with soft fill, and a brass
// picture light with a glowing strip above each painting, whose warm light falls on the wall, the
// frame's top edge and the canvas. Sizes and positions come from core/picture-lights.js.

import {
  AdditiveBlending,
  BoxGeometry,
  CanvasTexture,
  CylinderGeometry,
  Group,
  HemisphereLight,
  InstancedMesh,
  Matrix4,
  MeshBasicMaterial,
  MeshStandardMaterial,
  PlaneGeometry,
  Quaternion,
  RectAreaLight,
  Vector3,
} from "three";
import { RectAreaLightUniformsLib } from "three/addons/lights/RectAreaLightUniformsLib.js";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { CEILING_HEIGHT, ROOMS, slotCapacity } from "../core/floor-plan.js";
import {
  canvasWash, CATCH_PEAK, catchStrength, FAN_PEAK, fanStrength, frameCatch, laylightRect, lightFan, lightStrip, outerRect,
  pictureLightParts, WASH_PEAK, washStrength,
} from "../core/picture-lights.js";

const LIGHT_COLOR = 0xfff1dc;
const FILL_SKY_COLOR = 0xfff4e4;
const FILL_GROUND_COLOR = 0x9a8468;

const AREA_LIGHT_INTENSITY = 1.7;
const FILL_INTENSITY = 0.7;

const PANEL_Y = CEILING_HEIGHT - 0.01;
const AREA_LIGHT_Y = CEILING_HEIGHT - 0.02;
const SURROUND_WIDTH = 0.14;
const SURROUND_HEIGHT = 0.04;

const BRASS_COLOR = 0xc9a14f;
const BRASS_METALNESS = 1;
const BRASS_ROUGHNESS = 0.3;
const CYLINDER_SEGMENTS = 16;
const PARTS_PER_FIXTURE = 3;

/** Deep amber, so the light still reads warm on the blue walls. */
const PICTURE_LIGHT_COLOR = 0xffbf6e;
/** Pale warm white of the glowing strip; unlit, so it looks switched on from every side. */
const STRIP_COLOR = 0xffe2ae;
const LIGHT_TEXTURE_SIZE = 256;
/** Draw the light after everything else that is transparent, nearest layer last. */
const FAN_RENDER_ORDER = 1;
const WASH_RENDER_ORDER = 2;
const CATCH_RENDER_ORDER = 3;

const UP = new Vector3(0, 1, 0);

/** One light per room, filling the laylight panel and facing down. */
function createAreaLight(room) {
  const { center, width, depth } = laylightRect(room);
  const light = new RectAreaLight(LIGHT_COLOR, AREA_LIGHT_INTENSITY, width, depth);
  light.position.set(center.x, AREA_LIGHT_Y, center.z);
  light.rotation.x = -Math.PI / 2;
  return light;
}

/**
 * Add the room lights and the soft fill to the scene.
 * @param {import("three").Scene} scene Target scene.
 * @param {ReadonlyArray<import("../core/floor-plan.js").Room>} rooms ROOMS; one light each.
 * @param {{areaLights?:boolean}} [options] `areaLights: false` (dev-only ?debug&area=0) keeps only the fill.
 * @returns {{dispose:() => void}}
 */
export function createRoomLights(scene, rooms, { areaLights = true } = {}) {
  RectAreaLightUniformsLib.init();
  const lights = new Group();
  lights.add(
    new HemisphereLight(FILL_SKY_COLOR, FILL_GROUND_COLOR, FILL_INTENSITY),
    ...(areaLights ? rooms.map(createAreaLight) : []),
  );
  scene.add(lights);

  function dispose() {
    scene.remove(lights);
    lights.children.forEach((light) => light.dispose());
  }

  return { dispose };
}

/**
 * Glowing laylight panels of all rooms, just below the ceiling. The caller disposes the geometry.
 * @returns {import("three").BufferGeometry}
 */
export function createLaylightGeometry() {
  return mergeGeometries(ROOMS.map((room) => {
    const { center, width, depth } = laylightRect(room);
    return new PlaneGeometry(width, depth).rotateX(Math.PI / 2).translate(center.x, PANEL_Y, center.z);
  }));
}

/** Four bars around one room's laylight panel. */
function surroundBars(room) {
  const { center, width, depth } = laylightRect(room);
  const y = CEILING_HEIGHT - SURROUND_HEIGHT / 2;
  const offsetX = (width + SURROUND_WIDTH) / 2;
  const offsetZ = (depth + SURROUND_WIDTH) / 2;
  return [1, -1].flatMap((side) => [
    new BoxGeometry(width + 2 * SURROUND_WIDTH, SURROUND_HEIGHT, SURROUND_WIDTH)
      .translate(center.x, y, center.z + side * offsetZ),
    new BoxGeometry(SURROUND_WIDTH, SURROUND_HEIGHT, depth)
      .translate(center.x + side * offsetX, y, center.z),
  ]);
}

/**
 * Surrounds of all laylight panels. The caller disposes the geometry.
 * @returns {import("three").BufferGeometry}
 */
export function createLaylightSurroundGeometry() {
  return mergeGeometries(ROOMS.flatMap(surroundBars));
}

/**
 * White texture whose alpha follows a strength function. The falloff is in alpha, not colour, so
 * colour conversion can't give the light a visible edge.
 * @param {(across:number, down:number) => number} strength fanStrength or washStrength.
 * @returns {CanvasTexture}
 */
function createLightTexture(strength) {
  const canvas = document.createElement("canvas");
  canvas.width = LIGHT_TEXTURE_SIZE;
  canvas.height = LIGHT_TEXTURE_SIZE;
  const ctx = canvas.getContext("2d");
  const image = ctx.createImageData(canvas.width, canvas.height);
  const last = LIGHT_TEXTURE_SIZE - 1;
  for (let row = 0; row <= last; row++) {
    for (let column = 0; column <= last; column++) {
      const alpha = strength((2 * column) / last - 1, row / last);
      image.data.set([255, 255, 255, Math.round(255 * alpha)], 4 * (row * canvas.width + column));
    }
  }
  ctx.putImageData(image, 0, 0);
  return new CanvasTexture(canvas);
}

/** Matrix that turns the unit cylinder (along +Y) into a fixture part. */
function cylinderMatrix({ center, axis, radius, length }) {
  return new Matrix4().compose(
    new Vector3().copy(center),
    new Quaternion().setFromUnitVectors(UP, new Vector3().copy(axis)),
    new Vector3(radius, length, radius),
  );
}

/** Matrix that turns the unit plane (facing +Z) or unit box into a decal or box parallel to a slot's wall. */
function wallMatrix({ center, width, height, depth = 1 }, rotationY) {
  return new Matrix4().compose(
    new Vector3().copy(center),
    new Quaternion().setFromAxisAngle(UP, rotationY),
    new Vector3(width, height, depth),
  );
}

/** Instanced mesh that starts empty. It spans all rooms, so culling it as a whole can't help. */
function createEmptyInstances(geometry, material, capacity) {
  const mesh = new InstancedMesh(geometry, material, capacity);
  mesh.count = 0;
  mesh.frustumCulled = false;
  return mesh;
}

/** Instances of one light decal, which adds warm light to what is behind it. */
function createLightDecals(strength, peak, renderOrder, capacity) {
  const material = new MeshBasicMaterial({
    map: createLightTexture(strength),
    color: PICTURE_LIGHT_COLOR,
    opacity: peak,
    transparent: true,
    blending: AdditiveBlending,
    depthWrite: false,
    toneMapped: false,
  });
  const mesh = createEmptyInstances(new PlaneGeometry(1, 1), material, capacity);
  mesh.renderOrder = renderOrder;
  // Light must never be picked instead of the painting behind it.
  mesh.raycast = () => {};
  return mesh;
}

/** Append one instance and upload it. */
function addInstance(mesh, matrix) {
  mesh.setMatrixAt(mesh.count, matrix);
  mesh.count += 1;
  mesh.instanceMatrix.needsUpdate = true;
}

/**
 * Picture lights, their glowing strips, and the light they throw on the wall (fan), on the painting
 * (wash) and on the frame's top edge (catch), in one draw call each. Starts empty; call add() per painting.
 * @param {import("three").Scene} scene Target scene.
 * @returns {{add:(painting:{slot:import("../core/floor-plan.js").Slot,
 *   placement:import("../core/frame-profiles.js").PaintingLayout}) => void, dispose:() => void}}
 *   `add` hangs a light above a painting; call it once, when the painting's size is final.
 */
export function createPictureLights(scene) {
  const capacity = ROOMS.reduce((sum, { index }) => sum + slotCapacity(index), 0);
  const fixtures = createEmptyInstances(
    new CylinderGeometry(1, 1, 1, CYLINDER_SEGMENTS),
    new MeshStandardMaterial({ color: BRASS_COLOR, metalness: BRASS_METALNESS, roughness: BRASS_ROUGHNESS }),
    capacity * PARTS_PER_FIXTURE,
  );
  const strips = createEmptyInstances(
    new BoxGeometry(1, 1, 1), new MeshBasicMaterial({ color: STRIP_COLOR, toneMapped: false }), capacity,
  );
  const fans = createLightDecals(fanStrength, FAN_PEAK, FAN_RENDER_ORDER, capacity);
  const washes = createLightDecals(washStrength, WASH_PEAK, WASH_RENDER_ORDER, capacity);
  const catches = createLightDecals(catchStrength, CATCH_PEAK, CATCH_RENDER_ORDER, capacity);
  const meshes = [fixtures, strips, fans, washes, catches];
  scene.add(...meshes);

  function add({ slot, placement }) {
    if (fans.count >= capacity) return;
    const rect = outerRect(placement);
    for (const part of pictureLightParts(slot, rect)) addInstance(fixtures, cylinderMatrix(part));
    addInstance(strips, wallMatrix(lightStrip(slot, rect), slot.rotationY));
    addInstance(fans, wallMatrix(lightFan(slot, rect), slot.rotationY));
    addInstance(washes, wallMatrix(canvasWash(slot, rect), slot.rotationY));
    addInstance(catches, wallMatrix(frameCatch(slot, rect), slot.rotationY));
  }

  function dispose() {
    for (const mesh of meshes) {
      scene.remove(mesh);
      mesh.geometry.dispose();
      mesh.material.map?.dispose();
      mesh.material.dispose();
      mesh.dispose();
    }
  }

  return { add, dispose };
}
