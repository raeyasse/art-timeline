// Gallery lighting (SPEC-08b, SPEC-09b, SPEC-14): one neutral laylight per room with soft fill, and a
// brass picture light with a glowing strip above each painting, whose warm light falls on the wall,
// the frame's top edge and the canvas. Sizes and positions come from core/picture-lights.js.
// The laylight's light is baked into the static surfaces once at load (core/laylight-bake.js) and
// added by the materials' shaders; ?debug&bake=0 brings back the live area lights for an A/B check.

import {
  AdditiveBlending,
  BoxGeometry,
  BufferAttribute,
  CanvasTexture,
  Color,
  CylinderGeometry,
  Group,
  HemisphereLight,
  InstancedBufferAttribute,
  InstancedMesh,
  Matrix4,
  MeshBasicMaterial,
  MeshStandardMaterial,
  PlaneGeometry,
  Quaternion,
  RectAreaLight,
  Vector3,
} from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { CEILING_HEIGHT, ROOMS, slotCapacity } from "../core/floor-plan.js";
import {
  canvasWash, CATCH_PEAK, catchStrength, FAN_PEAK, fanStrength, frameCatch, laylightRect, lightFan, lightStrip, outerRect,
  pictureLightParts, WASH_PEAK, washStrength,
} from "../core/picture-lights.js";
import { bakedLight, LAYLIGHT_Y } from "../core/laylight-bake.js";

const LIGHT_COLOR = 0xfff1dc;
const FILL_SKY_COLOR = 0xfff4e4;
const FILL_GROUND_COLOR = 0x9a8468;

const AREA_LIGHT_INTENSITY = 1.7;
const FILL_INTENSITY = 0.7;
/**
 * Baked light relative to the old area light. The shader adds form factor × colour × intensity ×
 * diffuse colour, which is the area light's own diffuse term, so 1 matches it exactly; only its
 * specular highlight is gone.
 */
const BAKE_SCALE = 1;
/** Name of the per-vertex (or per-instance) form factor attribute of baked meshes. */
const BAKED_LIGHT_ATTRIBUTE = "bakedLight";
const BAKED_LIGHT_CACHE_KEY = "baked-laylight";

const PANEL_Y = CEILING_HEIGHT - 0.01;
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

/** Laylight colour × intensity, shared by every baked material; black while ?debug&bake=0. */
const bakedLightColor = { value: new Color(LIGHT_COLOR).multiplyScalar(AREA_LIGHT_INTENSITY * BAKE_SCALE) };
const BAKED_LIGHT_ON = bakedLightColor.value.clone();
const BAKED_LIGHT_OFF = new Color(0, 0, 0);

/** Add the baked laylight to a MeshStandardMaterial's shader, as the area light's diffuse term. */
function addBakedLight(shader) {
  shader.uniforms.bakedLightColor = bakedLightColor;
  shader.vertexShader = shader.vertexShader
    .replace("#include <common>", `#include <common>\nattribute float ${BAKED_LIGHT_ATTRIBUTE};\nvarying float vBakedLight;`)
    .replace("#include <color_vertex>", `#include <color_vertex>\n\tvBakedLight = ${BAKED_LIGHT_ATTRIBUTE};`);
  shader.fragmentShader = shader.fragmentShader
    .replace("#include <common>", "#include <common>\nuniform vec3 bakedLightColor;\nvarying float vBakedLight;")
    .replace(
      "#include <lights_fragment_maps>",
      "#include <lights_fragment_maps>\n\treflectedLight.directDiffuse += vBakedLight * bakedLightColor * material.diffuseContribution;",
    );
}

function bakedLightCacheKey() {
  return BAKED_LIGHT_CACHE_KEY;
}

/**
 * Make a MeshStandardMaterial add the baked laylight. Every mesh using it needs the attribute from
 * bakeGeometry(), bakeInstances() or createInstanceBake().
 * @template {import("three").MeshStandardMaterial} M
 * @param {M} material
 * @returns {M} The same material.
 */
export function useBakedLight(material) {
  material.onBeforeCompile = addBakedLight;
  material.customProgramCacheKey = bakedLightCacheKey;
  return material;
}

/**
 * Bake the laylight into every vertex of a geometry in world coordinates (it needs normals).
 * @param {import("three").BufferGeometry} geometry
 * @returns {import("three").BufferGeometry} The same geometry.
 */
export function bakeGeometry(geometry) {
  const { position, normal } = geometry.attributes;
  const values = new Float32Array(position.count);
  const point = { x: 0, y: 0, z: 0 };
  const direction = { x: 0, y: 0, z: 0 };
  for (let i = 0; i < position.count; i++) {
    point.x = position.getX(i);
    point.y = position.getY(i);
    point.z = position.getZ(i);
    direction.x = normal.getX(i);
    direction.y = normal.getY(i);
    direction.z = normal.getZ(i);
    values[i] = bakedLight(point, direction);
  }
  geometry.setAttribute(BAKED_LIGHT_ATTRIBUTE, new BufferAttribute(values, 1));
  return geometry;
}

/**
 * Give an instanced geometry one baked value per instance, all 0 until setInstanceBake().
 * @param {import("three").BufferGeometry} geometry Geometry of the InstancedMesh.
 * @param {number} capacity Number of instances.
 * @returns {InstancedBufferAttribute}
 */
export function createInstanceBake(geometry, capacity) {
  const attribute = new InstancedBufferAttribute(new Float32Array(capacity), 1);
  geometry.setAttribute(BAKED_LIGHT_ATTRIBUTE, attribute);
  return attribute;
}

/**
 * Bake the laylight at one point into one instance (or into every vertex of a small mesh).
 * @param {import("three").BufferAttribute} attribute From createInstanceBake() or createConstantBake().
 * @param {number} index Instance index.
 * @param {{x:number, y:number, z:number}} point World position.
 * @param {{x:number, y:number, z:number}} normal Unit normal.
 */
export function setInstanceBake(attribute, index, point, normal) {
  attribute.setX(index, bakedLight(point, normal));
  attribute.needsUpdate = true;
}

/**
 * Bake every instance of an InstancedMesh at its geometry's centre.
 * @param {InstancedMesh} mesh Instances already placed.
 * @param {(index:number) => {x:number, y:number, z:number}} normalOf Unit normal of an instance.
 */
export function bakeInstances(mesh, normalOf) {
  const attribute = createInstanceBake(mesh.geometry, mesh.count);
  mesh.geometry.computeBoundingBox();
  const local = mesh.geometry.boundingBox.getCenter(new Vector3());
  const matrix = new Matrix4();
  const center = new Vector3();
  for (let i = 0; i < mesh.count; i++) {
    mesh.getMatrixAt(i, matrix);
    setInstanceBake(attribute, i, center.copy(local).applyMatrix4(matrix), normalOf(i));
  }
}

/**
 * Give a small mesh's geometry one baked value on every vertex; set it with setConstantBake().
 * @param {import("three").BufferGeometry} geometry
 * @returns {BufferAttribute}
 */
export function createConstantBake(geometry) {
  const attribute = new BufferAttribute(new Float32Array(geometry.attributes.position.count), 1);
  geometry.setAttribute(BAKED_LIGHT_ATTRIBUTE, attribute);
  return attribute;
}

/**
 * Bake the laylight at one point into every vertex of a createConstantBake() attribute.
 * @param {BufferAttribute} attribute
 * @param {{x:number, y:number, z:number}} point World position.
 * @param {{x:number, y:number, z:number}} normal Unit normal.
 */
export function setConstantBake(attribute, point, normal) {
  const value = bakedLight(point, normal);
  for (let i = 0; i < attribute.count; i++) attribute.setX(i, value);
  attribute.needsUpdate = true;
}

/** One live light per room, filling the laylight panel and facing down (only for ?debug&bake=0). */
function createAreaLight(room) {
  const { center, width, depth } = laylightRect(room);
  const light = new RectAreaLight(LIGHT_COLOR, AREA_LIGHT_INTENSITY, width, depth);
  light.position.set(center.x, LAYLIGHT_Y, center.z);
  light.rotation.x = -Math.PI / 2;
  return light;
}

/** Load the area-light tables only when asked for, then add the live lights. */
async function addAreaLights(lights, rooms, isDisposed) {
  const { RectAreaLightUniformsLib } = await import("three/addons/lights/RectAreaLightUniformsLib.js");
  if (isDisposed()) return;
  RectAreaLightUniformsLib.init();
  lights.add(...rooms.map(createAreaLight));
}

/**
 * Add the soft fill to the scene and switch the baked laylight on, or for the dev-only A/B check
 * (?debug&bake=0) switch the bake off and add the six live area lights.
 * @param {import("three").Scene} scene Target scene.
 * @param {ReadonlyArray<import("../core/floor-plan.js").Room>} rooms ROOMS; one light each.
 * @param {{areaLights?:boolean, bake?:boolean}} [options] `bake: false` uses live area lights;
 *   with it, `areaLights: false` (?debug&bake=0&area=0) keeps only the fill.
 * @returns {{dispose:() => void}}
 */
export function createRoomLights(scene, rooms, { areaLights = true, bake = true } = {}) {
  const lights = new Group();
  lights.add(new HemisphereLight(FILL_SKY_COLOR, FILL_GROUND_COLOR, FILL_INTENSITY));
  scene.add(lights);
  bakedLightColor.value.copy(bake ? BAKED_LIGHT_ON : BAKED_LIGHT_OFF);
  let disposed = false;
  if (!bake && areaLights) {
    addAreaLights(lights, rooms, () => disposed).catch((error) => console.warn("Area lights failed to load", error));
  }

  function dispose() {
    disposed = true;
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
function setInstance(mesh, index, matrix) {
  mesh.setMatrixAt(index, matrix);
  mesh.instanceMatrix.needsUpdate = true;
}

/** A zero-scale matrix: the instance is kept but draws nothing. */
const HIDDEN = new Matrix4().makeScale(0, 0, 0);

/**
 * Picture lights, their glowing strips, and the light they throw on the wall (fan), on the painting
 * (wash) and on the frame's top edge (catch), in one draw call each. Starts empty; call add() per painting.
 * @param {import("three").Scene} scene Target scene.
 * @returns {{add:(painting:{slot:import("../core/floor-plan.js").Slot,
 *   placement:import("../core/frame-profiles.js").PaintingLayout}) => void, hide:(painting:object) => void,
 *   dispose:() => void}}
 *   `add` hangs (or, after a rehang, moves) a painting's light once its size is final; `hide` empties it.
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

  /** Painting → its instance index (SPEC-15: a rehung painting moves its light instead of adding one). */
  const indices = new Map();

  /** Place (or move) the light of one painting at its final size. */
  function add(painting) {
    const { slot, placement } = painting;
    let index = indices.get(painting);
    if (index === undefined) {
      if (fans.count >= capacity) return;
      index = fans.count;
      indices.set(painting, index);
      fixtures.count += PARTS_PER_FIXTURE;
      for (const mesh of [strips, fans, washes, catches]) mesh.count += 1;
    }
    const rect = outerRect(placement);
    pictureLightParts(slot, rect).forEach((part, k) => setInstance(fixtures, index * PARTS_PER_FIXTURE + k, cylinderMatrix(part)));
    setInstance(strips, index, wallMatrix(lightStrip(slot, rect), slot.rotationY));
    setInstance(fans, index, wallMatrix(lightFan(slot, rect), slot.rotationY));
    setInstance(washes, index, wallMatrix(canvasWash(slot, rect), slot.rotationY));
    setInstance(catches, index, wallMatrix(frameCatch(slot, rect), slot.rotationY));
  }

  /** Hide the light of a painting a rehang left out (its slot is empty). */
  function hide(painting) {
    const index = indices.get(painting);
    if (index === undefined) return;
    for (let k = 0; k < PARTS_PER_FIXTURE; k += 1) setInstance(fixtures, index * PARTS_PER_FIXTURE + k, HIDDEN);
    for (const mesh of [strips, fans, washes, catches]) setInstance(mesh, index, HIDDEN);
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

  return { add, hide, dispose };
}
