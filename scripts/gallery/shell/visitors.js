// Visitors (SPEC-16, ADR-016): faceted low-poly people in the gallery palette, built in code.
// Every body part is one InstancedMesh shared by all visitors (about a dozen draw calls in all);
// core/visitors.js decides where they go, this module poses and draws them.

import {
  Color, CylinderGeometry, Group, IcosahedronGeometry, InstancedMesh, MeshStandardMaterial, Object3D, Vector3,
} from "three";
import { ROOMS, collisionWalls } from "../core/floor-plan.js";
import { benchWalls } from "../core/furniture.js";
import {
  HAIR_STYLES, VISITOR_RADIUS, benchSeats, planVisitors, playerFocus, stepVisitor, viewingSpots,
} from "../core/visitors.js";
import { createInstanceBake, setInstanceBake, useBakedLight } from "./lighting.js";

/** Rooms with visitors until the owner approves the look (SPEC-16 AC2); ?visitors=all shows every room. */
const FIRST_LOOK_ROOMS = [0];
const SEED = 1874;
const ROUGHNESS = 0.92;
/** Proportions at a height of 1.72 m; each visitor is scaled by height and build. */
const BASE_HEIGHT = 1.72;
const HIP = 0.92;
const THIGH = 0.46;
const SHIN = 0.46;
const TORSO = 0.56;
const UPPER_ARM = 0.3;
const FOREARM = 0.28;
const SHOULDER_WIDTH = 0.19;
const HIP_WIDTH = 0.085;
const HEAD_RADIUS = 0.105;
const SEAT_HEIGHT = 0.47;
const WALK_SWING = 0.42;
const ARM_SWING = 0.32;
const BOB = 0.018;
/** The bake normal of a standing figure: mostly up, a little sideways (bodies are vertical). */
const BAKE_NORMAL = new Vector3(0, 0.6, 0.8).normalize();
/** A world-space collision square per visitor for the player, inset like the bench walls. */
const BLOCK_HALF = VISITOR_RADIUS * 0.6;

function faceted(geometry) {
  return geometry.toNonIndexed();
}

/** One shared material per part kind; colours come per instance. */
function createMaterial() {
  return useBakedLight(new MeshStandardMaterial({ roughness: ROUGHNESS, metalness: 0, flatShading: true }));
}

/** Part kinds: geometry (pivot at the top for limbs), instances per visitor. */
function createParts() {
  const limb = (top, bottom, length) => {
    const geometry = faceted(new CylinderGeometry(top, bottom, length, 5));
    geometry.translate(0, -length / 2, 0);
    return geometry;
  };
  return {
    thigh: { geometry: limb(0.068, 0.055, THIGH), perVisitor: 2 },
    shin: { geometry: limb(0.052, 0.04, SHIN), perVisitor: 2 },
    torso: { geometry: faceted(new CylinderGeometry(0.17, 0.13, TORSO, 6)).translate(0, TORSO / 2, 0), perVisitor: 1 },
    skirt: { geometry: faceted(new CylinderGeometry(0.15, 0.25, 0.5, 7)).translate(0, -0.25, 0), perVisitor: 1 },
    upperArm: { geometry: limb(0.048, 0.042, UPPER_ARM), perVisitor: 2 },
    forearm: { geometry: limb(0.04, 0.034, FOREARM), perVisitor: 2 },
    head: { geometry: faceted(new IcosahedronGeometry(HEAD_RADIUS, 0)), perVisitor: 1 },
    short: { geometry: faceted(new IcosahedronGeometry(HEAD_RADIUS * 1.08, 0)).scale(1, 0.62, 1).translate(0, 0.035, -0.008), perVisitor: 1 },
    bob: { geometry: faceted(new CylinderGeometry(0.12, 0.13, 0.17, 7)).translate(0, 0.0, -0.012), perVisitor: 1 },
    bun: { geometry: faceted(new IcosahedronGeometry(0.06, 0)).translate(0, 0.07, -0.11), perVisitor: 1 },
    long: { geometry: faceted(new CylinderGeometry(0.115, 0.13, 0.34, 7)).translate(0, -0.08, -0.03), perVisitor: 1 },
  };
}

/**
 * The visitors of the gallery.
 * @param {import("three").Scene} scene
 * @param {{rooms?:number[]}} [options] Rooms to populate (FIRST_LOOK_ROOMS by default).
 * @returns {{update:(dt:number, player:{x:number,z:number,yaw:number}, playerRoom:number) => void,
 *   getObstacles:() => {start:{x:number,z:number}, end:{x:number,z:number}}[],
 *   setOpacity:(opacity:number) => void, dispose:() => void}}
 */
export function createVisitors(scene, { rooms = FIRST_LOOK_ROOMS } = {}) {
  let visitors = planVisitors(SEED, rooms);
  const walls = [...collisionWalls(), ...benchWalls()];
  const spots = new Map(ROOMS.map((room) => [room.index, viewingSpots(room.index)]));
  const seats = new Map(ROOMS.map((room) => [room.index, benchSeats(room.index)]));
  const group = new Group();
  const parts = createParts();
  const meshes = {};
  const bakes = {};
  const materials = [];
  for (const [name, { geometry, perVisitor }] of Object.entries(parts)) {
    const material = createMaterial();
    materials.push(material);
    const capacity = Math.max(1, visitors.length * perVisitor);
    const mesh = new InstancedMesh(geometry, material, capacity);
    mesh.frustumCulled = false;
    bakes[name] = createInstanceBake(geometry, capacity);
    meshes[name] = mesh;
    group.add(mesh);
  }
  scene.add(group);

  const color = new Color();
  const dummy = new Object3D();
  const body = new Object3D();
  const joint = new Object3D();
  const point = new Vector3();

  /** Colours and the baked room light, once per visitor (they never leave their room). */
  function paint() {
    visitors.forEach((visitor, i) => {
      const { look } = visitor;
      const legs = look.outfit === "trousers" ? look.bottom : look.skin;
      const colours = {
        thigh: legs, shin: legs, torso: look.top, skirt: look.outfit === "coat" ? look.top : look.bottom,
        upperArm: look.top, forearm: look.outfit === "coat" ? look.top : look.skin, head: look.skin,
        short: look.hair, bob: look.hair, bun: look.hair, long: look.hair,
      };
      point.set(visitor.x, 1.2, visitor.z);
      for (const [name, { perVisitor }] of Object.entries(parts)) {
        for (let k = 0; k < perVisitor; k += 1) {
          const index = i * perVisitor + k;
          meshes[name].setColorAt(index, color.set(colours[name]));
          setInstanceBake(bakes[name], index, point, BAKE_NORMAL);
        }
      }
    });
    for (const mesh of Object.values(meshes)) if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  }

  /** Place one part relative to the body: at `offset`, turned by `pitch` about its own x axis. */
  function place(name, index, offset, pitch = 0, scale = 1) {
    joint.position.copy(offset);
    joint.rotation.set(pitch, 0, 0);
    joint.scale.setScalar(scale);
    joint.updateMatrix();
    dummy.matrix.multiplyMatrices(body.matrix, joint.matrix);
    meshes[name].setMatrixAt(index, dummy.matrix);
  }

  const offset = new Vector3();
  function pose(visitor, i) {
    const { look } = visitor;
    const s = look.height / BASE_HEIGHT;
    const sitting = visitor.mode === "sitting";
    const walking = visitor.mode === "walking";
    const swing = walking ? Math.sin(visitor.phase) : 0;
    const hip = sitting ? SEAT_HEIGHT : HIP * s + (walking ? Math.abs(Math.cos(visitor.phase)) * BOB : 0);
    body.position.set(visitor.x, 0, visitor.z);
    body.rotation.set(0, visitor.yaw, 0);
    body.scale.set(look.build, 1, look.build);
    body.updateMatrix();

    for (let side = 0; side < 2; side += 1) {
      const sign = side === 0 ? -1 : 1;
      const thighPitch = sitting ? -Math.PI / 2 : sign * swing * WALK_SWING;
      place("thigh", i * 2 + side, offset.set(sign * HIP_WIDTH, hip, 0), thighPitch, s);
      // The knee: end of the thigh.
      const kneeY = hip - Math.cos(thighPitch) * THIGH * s;
      const kneeZ = -Math.sin(thighPitch) * THIGH * s;
      const shinPitch = sitting ? 0 : Math.min(0, thighPitch) * 0.6;
      place("shin", i * 2 + side, offset.set(sign * HIP_WIDTH, kneeY, kneeZ), shinPitch, s);
      const shoulderY = hip + TORSO * s - 0.05 * s;
      const armPitch = sitting ? -0.35 : -sign * swing * ARM_SWING;
      place("upperArm", i * 2 + side, offset.set(sign * SHOULDER_WIDTH * s, shoulderY, 0), armPitch, s);
      const elbowY = shoulderY - Math.cos(armPitch) * UPPER_ARM * s;
      const elbowZ = -Math.sin(armPitch) * UPPER_ARM * s;
      place("forearm", i * 2 + side, offset.set(sign * SHOULDER_WIDTH * s, elbowY, elbowZ), armPitch - (sitting ? 0.9 : 0.15), s);
    }
    place("torso", i, offset.set(0, hip - 0.02, 0), 0, s);
    const skirtScale = look.outfit === "trousers" ? 0 : s;
    place("skirt", i, offset.set(0, hip + 0.06 * s, 0), sitting ? -0.5 : 0, skirtScale);
    const headY = hip + TORSO * s + HEAD_RADIUS * s * 1.15;
    place("head", i, offset.set(0, headY, 0), 0, s);
    for (const style of HAIR_STYLES) place(style, i, offset.set(0, headY, 0), 0, style === look.hairStyle ? s : 0);
  }

  function writePoses() {
    visitors.forEach(pose);
    for (const mesh of Object.values(meshes)) mesh.instanceMatrix.needsUpdate = true;
  }

  paint();
  writePoses();

  /**
   * Move everyone on by `dt`. Visitors give way to the player and leave the painting they look at.
   * @param {number} dt Seconds.
   * @param {{x:number, z:number, yaw:number}} player Camera position and yaw (controls.getYaw()).
   * @param {number} playerRoom Room the player is in, or -1.
   */
  function update(dt, player, playerRoom) {
    const focusSlot = playerRoom >= 0 ? playerFocus(player, spots.get(playerRoom) ?? []) : -1;
    visitors = visitors.map((visitor, k) => stepVisitor(visitor, dt, {
      walls, player, focusRoom: playerRoom, focusSlot, spots, seats,
      others: visitors.filter((other, j) => j !== k && other.roomIndex === visitor.roomIndex),
    }));
    writePoses();
  }

  /** A small square per standing or walking visitor, so the player can't walk through them. */
  function getObstacles() {
    return visitors.filter((v) => v.mode !== "sitting").flatMap(({ x, z }) => {
      const a = { x: x - BLOCK_HALF, z: z - BLOCK_HALF };
      const b = { x: x + BLOCK_HALF, z: z - BLOCK_HALF };
      const c = { x: x + BLOCK_HALF, z: z + BLOCK_HALF };
      const d = { x: x - BLOCK_HALF, z: z + BLOCK_HALF };
      return [{ start: a, end: b }, { start: b, end: c }, { start: c, end: d }, { start: d, end: a }];
    });
  }

  /** Fade with the ceilings in the map view (like the furniture); 0 hides them. */
  function setOpacity(opacity) {
    const transparent = opacity < 1;
    group.visible = opacity > 0;
    for (const material of materials) {
      material.opacity = opacity;
      if (material.transparent === transparent) continue;
      material.transparent = transparent;
      material.needsUpdate = true;
    }
  }

  function dispose() {
    scene.remove(group);
    for (const mesh of Object.values(meshes)) {
      mesh.geometry.dispose();
      mesh.material.dispose();
      mesh.dispose();
    }
  }

  return { update, getObstacles, setOpacity, dispose };
}
