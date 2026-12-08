// Floor, ceiling, walls and era labels built from the core floor plan (SPEC-02 behavior 4).

import {
  CanvasTexture,
  Group,
  Mesh,
  MeshBasicMaterial,
  MeshLambertMaterial,
  PlaneGeometry,
  SRGBColorSpace,
} from "three";
import { ROOM } from "../core/layout.js";

const FLOOR_COLOR = 0x5b4a3c;
const CEILING_COLOR = 0xe8e4dc;
const WALL_COLOR = 0xd9d3c7;
const DOOR_HEIGHT = 3.0;
const LABEL_WIDTH = 2.2;
const LABEL_HEIGHT = 0.6;
const LABEL_Y = 3.75;
const LABEL_WALL_OFFSET = 0.03;
const LABEL_CANVAS_WIDTH = 1024;
const LABEL_CANVAS_HEIGHT = 280;
const LABEL_BACKGROUND = "#1c1a17";
const LABEL_TEXT_COLOR = "#f2ece0";
const LABEL_MUTED_COLOR = "#b9ae9a";
const LABEL_TITLE_FONT = "500 112px 'Cormorant Garamond', Georgia, serif";
const LABEL_DATES_FONT = "300 64px 'Jost', Arial, sans-serif";
const FACING_POSITIVE_Z = 0;
const FACING_NEGATIVE_Z = Math.PI;

/**
 * Draw an era's name and dates on a canvas texture.
 * @param {{label:string, dates:string}} era Entry of ERAS.
 * @returns {CanvasTexture}
 */
function createLabelTexture(era) {
  const canvas = document.createElement("canvas");
  canvas.width = LABEL_CANVAS_WIDTH;
  canvas.height = LABEL_CANVAS_HEIGHT;
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = LABEL_BACKGROUND;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillStyle = LABEL_TEXT_COLOR;
  ctx.font = LABEL_TITLE_FONT;
  ctx.fillText(era.label, canvas.width / 2, canvas.height * 0.4);
  ctx.fillStyle = LABEL_MUTED_COLOR;
  ctx.font = LABEL_DATES_FONT;
  ctx.fillText(era.dates, canvas.width / 2, canvas.height * 0.78);
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  return texture;
}

/** A unit plane mesh scaled and turned to face along rotationY. */
function placePlane(geometry, material, { x, y, z, width, height, rotationY }) {
  const mesh = new Mesh(geometry, material);
  mesh.position.set(x, y, z);
  mesh.rotation.y = rotationY;
  mesh.scale.set(width, height, 1);
  return mesh;
}

function addWalls(group, geometry, material, walls) {
  for (const wall of walls) {
    const length = Math.hypot(wall.end.x - wall.start.x, wall.end.z - wall.start.z);
    group.add(placePlane(geometry, material, {
      x: (wall.start.x + wall.end.x) / 2,
      y: ROOM.height / 2,
      z: (wall.start.z + wall.end.z) / 2,
      width: length,
      height: ROOM.height,
      rotationY: Math.atan2(wall.normal.x, wall.normal.z),
    }));
  }
}

/** Wall above each doorway (both faces), so the opening reads as a door with a label above. */
function addLintels(group, geometry, material, doorways) {
  const height = ROOM.height - DOOR_HEIGHT;
  for (const door of doorways) {
    for (const rotationY of [FACING_POSITIVE_Z, FACING_NEGATIVE_Z]) {
      group.add(placePlane(geometry, material, {
        x: door.x, y: DOOR_HEIGHT + height / 2, z: door.z, width: door.w, height, rotationY,
      }));
    }
  }
}

function addFloorAndCeiling(group, geometry, floorMaterial, ceilingMaterial, roomCount) {
  const totalDepth = roomCount * ROOM.depth;
  const floor = new Mesh(geometry, floorMaterial);
  floor.rotation.x = -Math.PI / 2;
  floor.position.set(0, 0, -totalDepth / 2);
  floor.scale.set(ROOM.width, totalDepth, 1);
  const ceiling = new Mesh(geometry, ceilingMaterial);
  ceiling.rotation.x = Math.PI / 2;
  ceiling.position.set(0, ROOM.height, -totalDepth / 2);
  ceiling.scale.set(ROOM.width, totalDepth, 1);
  group.add(floor, ceiling);
}

/**
 * Era labels: room 0's on the entry wall; for each later room, one above its doorway on the
 * approach side and one on the inside of the same doorway (both read "this room").
 */
function addLabels(group, geometry, labelMaterials, doorways) {
  const size = { width: LABEL_WIDTH, height: LABEL_HEIGHT, y: LABEL_Y, x: 0 };
  group.add(placePlane(geometry, labelMaterials[0], {
    ...size, z: -LABEL_WALL_OFFSET, rotationY: FACING_NEGATIVE_Z,
  }));
  doorways.forEach((door, k) => {
    const material = labelMaterials[k + 1];
    group.add(placePlane(geometry, material, {
      ...size, z: door.z + LABEL_WALL_OFFSET, rotationY: FACING_POSITIVE_Z,
    }));
    group.add(placePlane(geometry, material, {
      ...size, z: door.z - LABEL_WALL_OFFSET, rotationY: FACING_NEGATIVE_Z,
    }));
  });
}

/**
 * Build all room surfaces and era labels and add them to the scene.
 * @param {import("three").Scene} scene Target scene.
 * @param {ReturnType<import("../core/layout.js").roomLayout>} layout Output of roomLayout().
 * @param {ReadonlyArray<{label:string, dates:string}>} eras One entry per room (ERAS).
 * @returns {{dispose:() => void}}
 */
export function createRooms(scene, layout, eras) {
  const group = new Group();
  const plane = new PlaneGeometry(1, 1);
  const floorMaterial = new MeshLambertMaterial({ color: FLOOR_COLOR });
  const ceilingMaterial = new MeshLambertMaterial({ color: CEILING_COLOR });
  const wallMaterial = new MeshLambertMaterial({ color: WALL_COLOR });
  const labelTextures = eras.map(createLabelTexture);
  const labelMaterials = labelTextures.map((map) => new MeshBasicMaterial({ map }));

  addFloorAndCeiling(group, plane, floorMaterial, ceilingMaterial, layout.rooms.length);
  addWalls(group, plane, wallMaterial, layout.walls);
  addLintels(group, plane, wallMaterial, layout.doorways);
  addLabels(group, plane, labelMaterials, layout.doorways);
  scene.add(group);

  function dispose() {
    scene.remove(group);
    plane.dispose();
    [floorMaterial, ceilingMaterial, wallMaterial, ...labelMaterials].forEach((m) => m.dispose());
    labelTextures.forEach((t) => t.dispose());
  }

  return { dispose };
}
