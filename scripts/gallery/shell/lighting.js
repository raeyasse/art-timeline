// Gallery lighting (SPEC-08b): one laylight per room with soft fill, and a brass picture light
// and a wall glow above each painting. Sizes and positions come from core/picture-lights.js.

import {
  AdditiveBlending,
  BoxGeometry,
  CanvasTexture,
  Color,
  CylinderGeometry,
  Group,
  HemisphereLight,
  InstancedMesh,
  Matrix4,
  MeshBasicMaterial,
  MeshStandardMaterial,
  PlaneGeometry,
  PointLight,
  Quaternion,
  RectAreaLight,
  Vector3,
} from "three";
import { RectAreaLightUniformsLib } from "three/addons/lights/RectAreaLightUniformsLib.js";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { ERAS } from "../core/eras.js";
import { ERA_STYLES } from "../core/era-style.js";
import { CEILING_HEIGHT, hangingSlots, ROOMS, slotCapacity } from "../core/floor-plan.js";
import { laylightRect, lightPool, maxRect, pictureLightParts } from "../core/picture-lights.js";

const LIGHT_COLOR = 0xfff1dc;
const FILL_SKY_COLOR = 0xfff4e4;
const FILL_GROUND_COLOR = 0x9a8468;

const AREA_LIGHT_INTENSITY = 1.6;
const AREA_FILL_INTENSITY = 0.5;

const SOFT_FILL_INTENSITY = 0.9;
const SOFT_LIGHT_INTENSITY = 4;
const SOFT_LIGHT_HEIGHT = 3.2;
const SOFT_LIGHT_RANGE = 18;
/** 1 instead of the physical 2: the light stays even from the middle of the room to its walls. */
const SOFT_LIGHT_DECAY = 1;

const PANEL_Y = CEILING_HEIGHT - 0.01;
const AREA_LIGHT_Y = CEILING_HEIGHT - 0.02;
const SURROUND_WIDTH = 0.14;
const SURROUND_HEIGHT = 0.04;

const BRASS_COLOR = 0xc9a14f;
const BRASS_METALNESS = 1;
const BRASS_ROUGHNESS = 0.3;
const CYLINDER_SEGMENTS = 16;
const PARTS_PER_FIXTURE = 3;

const POOL_COLOR = 0xffe2b0;
/** Share of the wall colour in a glow, so it lights the wall instead of greying it. */
const POOL_WALL_TINT = 0.5;
const POOL_OPACITY = 0.3;
const POOL_TEXTURE_SIZE = 256;
const POOL_GRADIENT_STOPS = 16;

const UP = new Vector3(0, 1, 0);

/** One light per room, filling the laylight panel and facing down. */
function createAreaLight(room) {
  const { center, width, depth } = laylightRect(room);
  const light = new RectAreaLight(LIGHT_COLOR, AREA_LIGHT_INTENSITY, width, depth);
  light.position.set(center.x, AREA_LIGHT_Y, center.z);
  light.rotation.x = -Math.PI / 2;
  return light;
}

/** Cheaper stand-in for an area light. Its brightest spot on the ceiling is behind the panel. */
function createSoftLight({ center }) {
  const light = new PointLight(LIGHT_COLOR, SOFT_LIGHT_INTENSITY, SOFT_LIGHT_RANGE, SOFT_LIGHT_DECAY);
  light.position.set(center.x, SOFT_LIGHT_HEIGHT, center.z);
  return light;
}

/**
 * Add the room lights and the soft fill to the scene.
 * @param {import("three").Scene} scene Target scene.
 * @param {ReadonlyArray<import("../core/floor-plan.js").Room>} rooms ROOMS; one light each.
 * @param {{soft:boolean}} options `soft` uses point lights and a stronger fill instead of area lights.
 * @returns {{dispose:() => void}}
 */
export function createRoomLights(scene, rooms, { soft }) {
  if (!soft) RectAreaLightUniformsLib.init();
  const lights = new Group();
  const fillIntensity = soft ? SOFT_FILL_INTENSITY : AREA_FILL_INTENSITY;
  lights.add(
    new HemisphereLight(FILL_SKY_COLOR, FILL_GROUND_COLOR, fillIntensity),
    ...rooms.map(soft ? createSoftLight : createAreaLight),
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
 * White texture whose alpha fades smoothly from the center to nothing at the edges. The falloff is
 * in alpha, not colour, so colour conversion can't give the glow a visible edge.
 * @returns {CanvasTexture}
 */
function createPoolTexture() {
  const canvas = document.createElement("canvas");
  canvas.width = POOL_TEXTURE_SIZE;
  canvas.height = POOL_TEXTURE_SIZE;
  const ctx = canvas.getContext("2d");
  const middle = POOL_TEXTURE_SIZE / 2;
  const gradient = ctx.createRadialGradient(middle, middle, 0, middle, middle, middle);
  for (let i = 0; i <= POOL_GRADIENT_STOPS; i++) {
    const radius = i / POOL_GRADIENT_STOPS;
    gradient.addColorStop(radius, `rgba(255, 255, 255, ${((1 - radius ** 2) ** 2).toFixed(4)})`);
  }
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  return new CanvasTexture(canvas);
}

/** Glow colour per room: warm light mixed with the wall colour at full brightness. */
function createPoolColors() {
  return ERAS.map(({ id }) => {
    const wall = new Color(ERA_STYLES[id].wallColor);
    wall.multiplyScalar(1 / Math.max(wall.r, wall.g, wall.b));
    return new Color(POOL_COLOR).lerp(wall, POOL_WALL_TINT);
  });
}

/** Matrix that turns the unit cylinder (along +Y) into a fixture part. */
function cylinderMatrix({ center, axis, radius, length }) {
  return new Matrix4().compose(
    new Vector3().copy(center),
    new Quaternion().setFromUnitVectors(UP, new Vector3().copy(axis)),
    new Vector3(radius, length, radius),
  );
}

/** Matrix that turns the unit plane (facing +Z) into a glow on a slot's wall. */
function poolMatrix({ center, width, height }, rotationY) {
  return new Matrix4().compose(
    new Vector3().copy(center),
    new Quaternion().setFromAxisAngle(UP, rotationY),
    new Vector3(width, height, 1),
  );
}

/** Instanced mesh that starts empty. It spans all rooms, so culling it as a whole can't help. */
function createEmptyInstances(geometry, material, capacity) {
  const mesh = new InstancedMesh(geometry, material, capacity);
  mesh.count = 0;
  mesh.frustumCulled = false;
  return mesh;
}

/**
 * Picture lights and wall glows, in one draw call each. Starts empty; call add() per painting.
 * @param {import("three").Scene} scene Target scene.
 * @returns {{add:(roomIndex:number, slot:import("../core/floor-plan.js").Slot,
 *   rect:import("../core/picture-lights.js").OuterRect) => void, dispose:() => void}}
 *   `add` hangs a light above a painting with that outer rect; at most one per slot.
 */
export function createPictureLights(scene) {
  const capacity = ROOMS.reduce((sum, { index }) => sum + slotCapacity(index), 0);
  const poolTexture = createPoolTexture();
  const poolColors = createPoolColors();
  const fixtures = createEmptyInstances(
    new CylinderGeometry(1, 1, 1, CYLINDER_SEGMENTS),
    new MeshStandardMaterial({ color: BRASS_COLOR, metalness: BRASS_METALNESS, roughness: BRASS_ROUGHNESS }),
    capacity * PARTS_PER_FIXTURE,
  );
  const pools = createEmptyInstances(
    new PlaneGeometry(1, 1),
    new MeshBasicMaterial({
      map: poolTexture,
      opacity: POOL_OPACITY,
      transparent: true,
      blending: AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
    }),
    capacity,
  );
  scene.add(fixtures, pools);

  function add(roomIndex, slot, rect) {
    if (pools.count >= capacity) return;
    for (const part of pictureLightParts(slot, rect)) {
      fixtures.setMatrixAt(fixtures.count, cylinderMatrix(part));
      fixtures.count += 1;
    }
    pools.setMatrixAt(pools.count, poolMatrix(lightPool(slot, rect), slot.rotationY));
    pools.setColorAt(pools.count, poolColors[roomIndex]);
    pools.count += 1;
    fixtures.instanceMatrix.needsUpdate = true;
    pools.instanceMatrix.needsUpdate = true;
    pools.instanceColor.needsUpdate = true;
  }

  function dispose() {
    for (const mesh of [fixtures, pools]) {
      scene.remove(mesh);
      mesh.geometry.dispose();
      mesh.material.dispose();
      mesh.dispose();
    }
    poolTexture.dispose();
  }

  return { add, dispose };
}

/**
 * Hang a picture light over every slot at the slot's full size.
 * @param {ReturnType<typeof createPictureLights>} pictureLights Receives one light per slot.
 * @returns {void}
 */
export function fillAllSlots(pictureLights) {
  for (const { index } of ROOMS) {
    for (const slot of hangingSlots(index)) pictureLights.add(index, slot, maxRect(slot));
  }
}
