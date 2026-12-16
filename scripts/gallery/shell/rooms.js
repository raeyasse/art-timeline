// Floors, ceilings, thick walls, doorway lintels and era labels built from core/floor-plan.js
// (SPEC-05c behavior 1).

import {
  BoxGeometry,
  CanvasTexture,
  Group,
  Mesh,
  MeshBasicMaterial,
  MeshLambertMaterial,
  PlaneGeometry,
  SRGBColorSpace,
} from "three";
import {
  CEILING_HEIGHT,
  collisionWalls,
  DOOR_HEIGHT,
  DOORWAYS,
  ROOMS,
  WALL_THICKNESS,
} from "../core/floor-plan.js";

const FLOOR_COLOR = 0x5b4a3c;
const CEILING_COLOR = 0xe8e4dc;
const WALL_COLOR = 0xd9d3c7;
const LABEL_WIDTH = 2.2;
const LABEL_HEIGHT = 0.6;
const LABEL_Y = 3.75;
const LABEL_WALL_OFFSET = 0.03;
const LABEL_CENTER_OFFSET = WALL_THICKNESS / 2 + LABEL_WALL_OFFSET;
const LABEL_CANVAS_WIDTH = 1024;
const LABEL_CANVAS_HEIGHT = 280;
const LABEL_BACKGROUND = "#1c1a17";
const LABEL_TEXT_COLOR = "#f2ece0";
const LABEL_MUTED_COLOR = "#b9ae9a";
const LABEL_TITLE_FONT = "500 112px 'Cormorant Garamond', Georgia, serif";
const LABEL_DATES_FONT = "300 64px 'Jost', Arial, sans-serif";
const BOTH_SIDES = [1, -1];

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

/**
 * Add a wall box to the group. `userData.painting` = null makes it block picking (see zoom.js).
 * @returns {Mesh}
 */
function addWallBox(group, geometry, material, { x, y, z, sizeX, sizeY, sizeZ }) {
  const mesh = new Mesh(geometry, material);
  mesh.position.set(x, y, z);
  mesh.scale.set(sizeX, sizeY, sizeZ);
  mesh.userData.painting = null;
  group.add(mesh);
  return mesh;
}

/** One full-height box per wall centerline; shared walls are a single box. */
function addWalls(group, geometry, material) {
  return collisionWalls().map(({ start, end }) => addWallBox(group, geometry, material, {
    x: (start.x + end.x) / 2,
    y: CEILING_HEIGHT / 2,
    z: (start.z + end.z) / 2,
    sizeX: Math.abs(end.x - start.x) || WALL_THICKNESS,
    sizeY: CEILING_HEIGHT,
    sizeZ: Math.abs(end.z - start.z) || WALL_THICKNESS,
  }));
}

/** Wall above each doorway, from DOOR_HEIGHT to the ceiling. */
function addLintels(group, geometry, material) {
  const height = CEILING_HEIGHT - DOOR_HEIGHT;
  return DOORWAYS.map((door) => addWallBox(group, geometry, material, {
    x: door.center.x,
    y: DOOR_HEIGHT + height / 2,
    z: door.center.z,
    sizeX: door.axis === "x" ? door.width : WALL_THICKNESS,
    sizeY: height,
    sizeZ: door.axis === "z" ? door.width : WALL_THICKNESS,
  }));
}

/** One horizontal surface covering a room up to its wall centerlines, so doorways have no gap. */
function addSurface(group, geometry, material, room, y, rotationX) {
  const mesh = new Mesh(geometry, material);
  mesh.rotation.x = rotationX;
  mesh.position.set(room.center.x, y, room.center.z);
  mesh.scale.set(room.maxX - room.minX, room.maxZ - room.minZ, 1);
  group.add(mesh);
}

function addFloorsAndCeilings(group, geometry, floorMaterial, ceilingMaterial) {
  for (const room of ROOMS) {
    addSurface(group, geometry, floorMaterial, room, 0, -Math.PI / 2);
    addSurface(group, geometry, ceilingMaterial, room, CEILING_HEIGHT, Math.PI / 2);
  }
}

/**
 * Era labels above both sides of every doorway. Both name the room the doorway leads to on the
 * clockwise walk, so each room shows the next room's name ahead and its own name behind.
 */
function addLabels(group, geometry, labelMaterials) {
  for (const door of DOORWAYS) {
    const material = labelMaterials[door.rooms[1]];
    for (const side of BOTH_SIDES) {
      const normalX = door.axis === "z" ? side : 0;
      const normalZ = door.axis === "x" ? side : 0;
      const label = new Mesh(geometry, material);
      label.position.set(
        door.center.x + normalX * LABEL_CENTER_OFFSET,
        LABEL_Y,
        door.center.z + normalZ * LABEL_CENTER_OFFSET,
      );
      label.rotation.y = Math.atan2(normalX, normalZ);
      label.scale.set(LABEL_WIDTH, LABEL_HEIGHT, 1);
      group.add(label);
    }
  }
}

/**
 * Build all room surfaces and era labels and add them to the scene.
 * @param {import("three").Scene} scene Target scene.
 * @param {ReadonlyArray<{label:string, dates:string}>} eras One entry per room (ERAS).
 * @returns {{wallMeshes:Mesh[], setCeilingOpacity:(opacity:number) => void, dispose:() => void}}
 *   `wallMeshes` are the walls and lintels, each with `userData.painting` = null, for
 *   createPaintings' `pickBlockers`; `setCeilingOpacity` fades every ceiling (0 hides them).
 */
export function createRooms(scene, eras) {
  const group = new Group();
  const plane = new PlaneGeometry(1, 1);
  const box = new BoxGeometry(1, 1, 1);
  const floorMaterial = new MeshLambertMaterial({ color: FLOOR_COLOR });
  const ceilingMaterial = new MeshLambertMaterial({ color: CEILING_COLOR, transparent: true });
  const wallMaterial = new MeshLambertMaterial({ color: WALL_COLOR });
  const labelTextures = eras.map(createLabelTexture);
  const labelMaterials = labelTextures.map((map) => new MeshBasicMaterial({ map }));

  addFloorsAndCeilings(group, plane, floorMaterial, ceilingMaterial);
  const wallMeshes = [...addWalls(group, box, wallMaterial), ...addLintels(group, box, wallMaterial)];
  addLabels(group, plane, labelMaterials);
  scene.add(group);

  /** All ceilings share one material, so they fade together. */
  function setCeilingOpacity(opacity) {
    ceilingMaterial.opacity = opacity;
    ceilingMaterial.visible = opacity > 0;
  }

  function dispose() {
    scene.remove(group);
    plane.dispose();
    box.dispose();
    [floorMaterial, ceilingMaterial, wallMaterial, ...labelMaterials].forEach((m) => m.dispose());
    labelTextures.forEach((t) => t.dispose());
  }

  return { wallMeshes, setCeilingOpacity, dispose };
}
