// Visitors (SPEC-16 v2, owner feedback): a small crowd of model figures with real walk and idle
// animations (Quaternius "Ultimate Modular" men and women, CC0), recoloured in the gallery's muted
// palette (charcoal, olive, oxblood, navy, camel, stone) and baked into vertex colours, so each
// figure is one matte material. No real-time shadows: a soft blob under each.
// core/visitors.js decides where they go; this module loads, animates and draws them.

import {
  AnimationMixer, Box3, CanvasTexture, DynamicDrawUsage, InstancedMesh, MeshBasicMaterial,
  MeshStandardMaterial, Object3D, PlaneGeometry, SRGBColorSpace, Vector3,
} from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { clone as cloneSkinned } from "three/addons/utils/SkeletonUtils.js";
import { ROOMS, collisionWalls } from "../core/floor-plan.js";
import { benchWalls } from "../core/furniture.js";
import {
  MODELS, VISITOR_RADIUS, WALK_SPEED, benchRects, planVisitors, playerFocus, stepVisitor, viewingSpots,
} from "../core/visitors.js";
import { createConstantBake, setConstantBake, useBakedLight } from "./lighting.js";

const MODEL_URL = (name) => `models/visitors/${name}.glb`;
const SEED = 1874;
const ROUGHNESS = 0.85;
/** Figures are scaled to this height, then by each visitor's small `scale`. */
const HEIGHT = 1.72;
const WALK_CLIP = "Walk";
const IDLE_CLIP = "Idle_Neutral";
/**
 * Each model's Walk pace in m/s at full weight (measured from the foot sweep: the women's clip
 * 1.0, the men's 1.25), so the play speed follows the visitor's and feet don't slide.
 */
const CLIP_WALK_SPEED = { "woman-dress": 1.0, "woman-casual": 1.0, "man-suit": 1.25, "man-hoodie": 1.25 };
/**
 * The Walk clip never plays at full weight: a share of Idle under it shortens the stride and the
 * arm swing into a relaxed museum stroll (owner: no jogging). Pace scales with it.
 */
const WALK_WEIGHT = 0.78;
/** How fast walk and idle cross-fade (weight per second). */
const BLEND_RATE = 4;
/** Re-bake each figure's light this often (seconds); it changes slowly as they walk. */
const BAKE_EVERY = 0.4;
const BAKE_NORMAL = new Vector3(0, 0.6, 0.8).normalize();
/** Blob shadow under each figure. */
const BLOB_SIZE = 0.95;
const BLOB_OPACITY = 0.42;
const BLOB_Y = 0.012;
/** A world-space collision square per visitor for the player, inset like the bench walls. */
const BLOCK_HALF = VISITOR_RADIUS * 0.6;

/** A soft round shadow, dark in the middle and fading out. */
function blobTexture() {
  const size = 64;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const context = canvas.getContext("2d");
  const gradient = context.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  gradient.addColorStop(0, "rgba(0,0,0,1)");
  gradient.addColorStop(0.45, "rgba(0,0,0,0.55)");
  gradient.addColorStop(1, "rgba(0,0,0,0)");
  context.fillStyle = gradient;
  context.fillRect(0, 0, size, size);
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  return texture;
}

/**
 * The visitors of the gallery. The models load in the background; until then there are none.
 * @param {import("three").Scene} scene
 * @param {{enabled?:boolean}} [options] `enabled: false` (?visitors=0) leaves the gallery empty.
 * @returns {{update:(dt:number, player:{x:number,z:number,yaw:number}, playerRoom:number) => void,
 *   getObstacles:() => {start:{x:number,z:number}, end:{x:number,z:number}}[],
 *   setOpacity:(opacity:number) => void, dispose:() => void}}
 */
export function createVisitors(scene, { enabled = true } = {}) {
  let visitors = enabled ? planVisitors(SEED) : [];
  const walls = [...collisionWalls(), ...benchWalls()];
  const roomIndices = ROOMS.map((room) => room.index);
  const spots = new Map(roomIndices.map((index) => [index, viewingSpots(index)]));
  const benches = new Map(roomIndices.map((index) => [index, benchRects(index)]));

  const material = useBakedLight(new MeshStandardMaterial({ vertexColors: true, roughness: ROUGHNESS, metalness: 0 }));
  const blobMaterial = new MeshBasicMaterial({
    map: blobTexture(), transparent: true, opacity: BLOB_OPACITY, depthWrite: false,
  });
  const blobGeometry = new PlaneGeometry(BLOB_SIZE, BLOB_SIZE).rotateX(-Math.PI / 2);
  const blobs = new InstancedMesh(blobGeometry, blobMaterial, Math.max(visitors.length, 1));
  blobs.instanceMatrix.setUsage(DynamicDrawUsage);
  blobs.count = 0;
  blobs.frustumCulled = false;
  scene.add(blobs);

  /** Per visitor once loaded: the figure, its mixer and actions, and its bake attributes. */
  let figures = [];
  let disposed = false;
  let bakeTimer = 0;
  const dummy = new Object3D();

  async function load() {
    const loader = new GLTFLoader();
    const models = new Map(await Promise.all(MODELS.map(async (name) => [name, await loader.loadAsync(MODEL_URL(name))])));
    if (disposed) return;
    figures = visitors.map((visitor) => {
      const gltf = models.get(visitor.model);
      const root = cloneSkinned(gltf.scene);
      const bakes = [];
      root.traverse((node) => {
        if (!node.isMesh) return;
        node.geometry = node.geometry.clone();
        bakes.push(createConstantBake(node.geometry));
        node.material = material;
        node.castShadow = false;
        node.receiveShadow = false;
        node.frustumCulled = false;
      });
      const box = new Box3().setFromObject(root);
      const height = box.max.y - box.min.y || HEIGHT;
      root.scale.setScalar((HEIGHT / height) * visitor.scale);
      const mixer = new AnimationMixer(root);
      const clip = (name) => gltf.animations.find((animation) => animation.name === name);
      const walk = mixer.clipAction(clip(WALK_CLIP));
      const idle = mixer.clipAction(clip(IDLE_CLIP));
      walk.play();
      idle.play();
      walk.time = (visitor.id * 0.37) % walk.getClip().duration;
      idle.time = (visitor.id * 0.53) % idle.getClip().duration;
      const walking = visitor.mode === "walking" ? 1 : 0;
      walk.setEffectiveWeight(walking * WALK_WEIGHT);
      idle.setEffectiveWeight(1 - walking * WALK_WEIGHT);
      scene.add(root);
      return { root, mixer, walk, idle, blend: walking, bakes, pace: CLIP_WALK_SPEED[visitor.model] * WALK_WEIGHT };
    });
    blobs.count = figures.length;
    bakeTimer = 0;
  }
  if (visitors.length > 0) {
    load().catch((error) => console.warn("Gallery: could not load the visitors.", error));
  }

  function place(visitor, figure, dt) {
    figure.root.position.set(visitor.x, 0, visitor.z);
    figure.root.rotation.y = visitor.yaw;
    const target = visitor.mode === "walking" && visitor.speed > 0.1 ? 1 : 0;
    figure.blend += Math.max(-dt * BLEND_RATE, Math.min(dt * BLEND_RATE, target - figure.blend));
    figure.walk.setEffectiveWeight(figure.blend * WALK_WEIGHT);
    figure.idle.setEffectiveWeight(1 - figure.blend * WALK_WEIGHT);
    // Never faster than the clip was made: no jogging.
    figure.walk.timeScale = Math.max(0.5, Math.min(1, (visitor.speed || WALK_SPEED) / figure.pace));
    figure.mixer.update(dt);
  }

  function update(dt, player, playerRoom) {
    if (figures.length === 0) return;
    const focusSlot = playerRoom >= 0 ? playerFocus(player, spots.get(playerRoom) ?? []) : -1;
    visitors = visitors.map((visitor, k) => stepVisitor(visitor, dt, {
      walls, player, focusRoom: playerRoom, focusSlot, spots, benches,
      others: visitors.filter((_, j) => j !== k),
    }));
    bakeTimer -= dt;
    const rebake = bakeTimer <= 0;
    if (rebake) bakeTimer = BAKE_EVERY;
    visitors.forEach((visitor, k) => {
      const figure = figures[k];
      place(visitor, figure, dt);
      if (rebake) {
        for (const bake of figure.bakes) setConstantBake(bake, { x: visitor.x, y: 1.2, z: visitor.z }, BAKE_NORMAL);
      }
      dummy.position.set(visitor.x, BLOB_Y, visitor.z);
      dummy.updateMatrix();
      blobs.setMatrixAt(k, dummy.matrix);
    });
    blobs.instanceMatrix.needsUpdate = true;
  }

  /** Each visitor is a small square the player can't walk through (like the bench walls). */
  function getObstacles() {
    if (figures.length === 0) return [];
    return visitors.flatMap(({ x, z }) => {
      const a = { x: x - BLOCK_HALF, z: z - BLOCK_HALF };
      const b = { x: x + BLOCK_HALF, z: z - BLOCK_HALF };
      const c = { x: x + BLOCK_HALF, z: z + BLOCK_HALF };
      const d = { x: x - BLOCK_HALF, z: z + BLOCK_HALF };
      return [{ start: a, end: b }, { start: b, end: c }, { start: c, end: d }, { start: d, end: a }];
    });
  }

  /** Fade with the ceilings in the map view. */
  function setOpacity(opacity) {
    material.transparent = opacity < 1;
    material.opacity = opacity;
    blobMaterial.opacity = BLOB_OPACITY * opacity;
  }

  function dispose() {
    disposed = true;
    for (const figure of figures) {
      figure.mixer.stopAllAction();
      scene.remove(figure.root);
      figure.root.traverse((node) => node.isMesh && node.geometry.dispose());
    }
    figures = [];
    scene.remove(blobs);
    blobGeometry.dispose();
    blobMaterial.map.dispose();
    blobMaterial.dispose();
    material.dispose();
  }

  return { update, getObstacles, setOpacity, dispose };
}
