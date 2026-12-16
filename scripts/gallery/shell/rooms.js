// Floors, ceilings, walls, millwork and era labels built from core/floor-plan.js and
// core/millwork.js (SPEC-05c behavior 1, SPEC-08a), and the laylight panels in the ceilings (SPEC-08b).

import {
  BoxGeometry,
  CanvasTexture,
  Group,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  PlaneGeometry,
  SRGBColorSpace,
} from "three";
import { ERA_STYLES, PALETTE } from "../core/era-style.js";
import {
  CEILING_HEIGHT,
  collisionWalls,
  DOOR_HEIGHT,
  DOORWAYS,
  ROOMS,
  WALL_THICKNESS,
} from "../core/floor-plan.js";
import { createLaylightGeometry, createLaylightSurroundGeometry } from "./lighting.js";
import {
  createCeilingGeometry,
  createCrownGeometry,
  createFloorGeometry,
  createFriezeGeometry,
  createPaintGeometry,
  createThresholdGeometry,
  createTrimGeometry,
  createWainscotPanels,
  createWallCoreGeometry,
} from "./millwork.js";
import { createParquetTexture } from "./textures.js";

const WALL_ROUGHNESS = 0.9;
const TRIM_ROUGHNESS = 0.6;
const PARQUET_ROUGHNESS = 0.45;
const STONE_ROUGHNESS = 0.5;
const LAYLIGHT_COLOR = 0xfff3df;
const LABEL_WIDTH = 2.2;
const LABEL_HEIGHT = 0.6;
/** Centered between the architrave (top 3.67 m) and the crown molding (bottom 4.3 m). */
const LABEL_Y = 3.985;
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

/** Add an invisible wall box. `userData.painting` = null makes it block picking (see zoom.js). */
function addPickBlocker(group, geometry, material, { x, y, z, sizeX, sizeY, sizeZ }) {
  const mesh = new Mesh(geometry, material);
  mesh.position.set(x, y, z);
  mesh.scale.set(sizeX, sizeY, sizeZ);
  mesh.visible = false;
  mesh.userData.painting = null;
  group.add(mesh);
  return mesh;
}

/** One full-height box per wall centerline; shared walls are a single box. */
function addWallBlockers(group, geometry, material) {
  return collisionWalls().map(({ start, end }) => addPickBlocker(group, geometry, material, {
    x: (start.x + end.x) / 2,
    y: CEILING_HEIGHT / 2,
    z: (start.z + end.z) / 2,
    sizeX: Math.abs(end.x - start.x) || WALL_THICKNESS,
    sizeY: CEILING_HEIGHT,
    sizeZ: Math.abs(end.z - start.z) || WALL_THICKNESS,
  }));
}

/** Wall above each doorway, from DOOR_HEIGHT to the ceiling. */
function addLintelBlockers(group, geometry, material) {
  const height = CEILING_HEIGHT - DOOR_HEIGHT;
  return DOORWAYS.map((door) => addPickBlocker(group, geometry, material, {
    x: door.center.x,
    y: DOOR_HEIGHT + height / 2,
    z: door.center.z,
    sizeX: door.axis === "x" ? door.width : WALL_THICKNESS,
    sizeY: height,
    sizeZ: door.axis === "z" ? door.width : WALL_THICKNESS,
  }));
}

/**
 * Materials of all visible surfaces; `paint` has one wall colour per room. `vertexColors` adds the
 * contact shadows baked into walls and millwork, and the panels' own colours.
 */
function createMaterials(eras, parquet) {
  return {
    floor: new MeshStandardMaterial({ map: parquet, roughness: PARQUET_ROUGHNESS }),
    ceiling: new MeshStandardMaterial({ color: PALETTE.ceiling, roughness: WALL_ROUGHNESS, transparent: true }),
    frieze: new MeshStandardMaterial({ color: PALETTE.frieze, roughness: WALL_ROUGHNESS, vertexColors: true }),
    trim: new MeshStandardMaterial({ color: PALETTE.trim, roughness: TRIM_ROUGHNESS, vertexColors: true }),
    crown: new MeshStandardMaterial({
      color: PALETTE.trim, roughness: TRIM_ROUGHNESS, transparent: true, vertexColors: true,
    }),
    laylight: new MeshBasicMaterial({ color: LAYLIGHT_COLOR, transparent: true }),
    laylightSurround: new MeshStandardMaterial({ color: PALETTE.trim, roughness: TRIM_ROUGHNESS, transparent: true }),
    panel: new MeshStandardMaterial({ roughness: TRIM_ROUGHNESS, vertexColors: true }),
    stone: new MeshStandardMaterial({ color: PALETTE.stone, roughness: STONE_ROUGHNESS }),
    paint: eras.map(({ id }) => new MeshStandardMaterial({
      color: ERA_STYLES[id].wallColor, roughness: WALL_ROUGHNESS, vertexColors: true,
    })),
  };
}

/** Add the visible surfaces, merged so each material needs at most one draw call per room. */
function addSurfaces(group, materials) {
  group.add(
    new Mesh(createFloorGeometry(), materials.floor),
    new Mesh(createCeilingGeometry(), materials.ceiling),
    new Mesh(createLaylightGeometry(), materials.laylight),
    new Mesh(createLaylightSurroundGeometry(), materials.laylightSurround),
    new Mesh(createFriezeGeometry(), materials.frieze),
    new Mesh(createWallCoreGeometry(), materials.trim),
    new Mesh(createThresholdGeometry(), materials.stone),
    createWainscotPanels(materials.panel, PALETTE),
  );
  for (const { index } of ROOMS) {
    group.add(
      new Mesh(createPaintGeometry(index), materials.paint[index]),
      new Mesh(createTrimGeometry(index), materials.trim),
      new Mesh(createCrownGeometry(index), materials.crown),
    );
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
 * Build all room surfaces, millwork and era labels and add them to the scene.
 * @param {import("three").Scene} scene Target scene.
 * @param {ReadonlyArray<{id:string, label:string, dates:string}>} eras One entry per room (ERAS).
 * @returns {{wallMeshes:Mesh[], setCeilingOpacity:(opacity:number) => void, dispose:() => void}}
 *   `wallMeshes` are invisible boxes matching the walls and lintels, each with
 *   `userData.painting` = null, for createPaintings' `pickBlockers` and the map view's raycast
 *   (a Raycaster ignores `visible`); `setCeilingOpacity` fades every ceiling, laylight and
 *   crown molding (0 hides them).
 */
export function createRooms(scene, eras) {
  const group = new Group();
  const plane = new PlaneGeometry(1, 1);
  const box = new BoxGeometry(1, 1, 1);
  const blockerMaterial = new MeshBasicMaterial();
  const parquet = createParquetTexture();
  const materials = createMaterials(eras, parquet);
  const labelTextures = eras.map(createLabelTexture);
  const labelMaterials = labelTextures.map((map) => new MeshBasicMaterial({ map, toneMapped: false }));

  addSurfaces(group, materials);
  const wallMeshes = [
    ...addWallBlockers(group, box, blockerMaterial),
    ...addLintelBlockers(group, box, blockerMaterial),
  ];
  addLabels(group, plane, labelMaterials);
  scene.add(group);

  /** Ceilings, laylights and crowns each share their materials, so all rooms fade together. */
  function setCeilingOpacity(opacity) {
    const { ceiling, laylight, laylightSurround, crown } = materials;
    for (const material of [ceiling, laylight, laylightSurround, crown]) {
      material.opacity = opacity;
      material.visible = opacity > 0;
    }
  }

  function dispose() {
    scene.remove(group);
    for (const mesh of group.children) {
      mesh.geometry.dispose();
      if (mesh.isInstancedMesh) mesh.dispose();
    }
    [blockerMaterial, ...Object.values(materials).flat(), ...labelMaterials].forEach((m) => m.dispose());
    [parquet, ...labelTextures].forEach((t) => t.dispose());
  }

  return { wallMeshes, setCeilingOpacity, dispose };
}
