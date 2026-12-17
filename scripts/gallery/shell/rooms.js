// Floors, ceilings, walls, millwork and gilt era inscriptions built from core/floor-plan.js,
// core/millwork.js and core/floors.js (SPEC-05c behavior 1, SPEC-08a, SPEC-11), and the laylight
// panels in the ceilings (SPEC-08b). The laylight is baked into every lit surface (SPEC-14).

import {
  BoxGeometry,
  Group,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  PlaneGeometry,
} from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { ERA_STYLES, PALETTE } from "../core/era-style.js";
import {
  CEILING_HEIGHT,
  collisionWalls,
  DOOR_HEIGHT,
  DOORWAYS,
  ROOMS,
  WALL_THICKNESS,
} from "../core/floor-plan.js";
import { INSCRIPTION, inscriptionRects } from "../core/floors.js";
import { bakeGeometry, createLaylightGeometry, createLaylightSurroundGeometry, useBakedLight } from "./lighting.js";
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
import { createInscriptionTexture, createVersaillesTexture } from "./textures.js";

const WALL_ROUGHNESS = 0.9;
const TRIM_ROUGHNESS = 0.6;
/** Matte enough that the laylights leave no white haze, with a soft sheen. */
const FLOOR_ROUGHNESS = 0.7;
const STONE_ROUGHNESS = 0.5;
const LAYLIGHT_COLOR = 0xfff3df;
/** The frames' gold: GILT_COLOR and GILT_METALNESS of shell/frames.js; keep them in step. */
const GILT_COLOR = 0xc9a24a;
const GILT_METALNESS = 1;
/** A little rougher than the frames, so flat letters catch the light from more directions. */
const GILT_ROUGHNESS = 0.4;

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
 * contact shadows baked into walls and millwork, and the panels' own colours. Surfaces below the
 * laylight add its baked light; the ceiling is above it and the gilt letters are metal, which has
 * no diffuse light to add.
 */
function createMaterials(eras, textures) {
  const baked = (options) => useBakedLight(new MeshStandardMaterial(options));
  return {
    floor: baked({ map: textures.floor, roughness: FLOOR_ROUGHNESS }),
    inscription: new MeshStandardMaterial({
      map: textures.inscription, color: GILT_COLOR, metalness: GILT_METALNESS, roughness: GILT_ROUGHNESS,
      transparent: true, depthWrite: false,
    }),
    ceiling: new MeshStandardMaterial({ color: PALETTE.ceiling, roughness: WALL_ROUGHNESS }),
    frieze: baked({ color: PALETTE.frieze, roughness: WALL_ROUGHNESS, vertexColors: true }),
    trim: baked({ color: PALETTE.trim, roughness: TRIM_ROUGHNESS, vertexColors: true }),
    crown: baked({
      color: PALETTE.trim, roughness: TRIM_ROUGHNESS, vertexColors: true,
    }),
    laylight: new MeshBasicMaterial({ color: LAYLIGHT_COLOR }),
    laylightSurround: baked({ color: PALETTE.trim, roughness: TRIM_ROUGHNESS }),
    panel: baked({ roughness: TRIM_ROUGHNESS, vertexColors: true }),
    stone: baked({ color: PALETTE.stone, roughness: STONE_ROUGHNESS }),
    paint: eras.map(({ id }) => baked({
      color: ERA_STYLES[id].wallColor, roughness: WALL_ROUGHNESS, vertexColors: true,
    })),
  };
}

/** All inscriptions in one draw call; each shows its era's row of createInscriptionTexture(). */
function createInscriptionGeometry(eraCount) {
  return mergeGeometries(inscriptionRects().map(({ center, rotationY, roomIndex }) => {
    const geometry = new PlaneGeometry(INSCRIPTION.width, INSCRIPTION.height);
    const { uv } = geometry.attributes;
    for (let i = 0; i < uv.count; i++) uv.setY(i, 1 - (roomIndex + 1 - uv.getY(i)) / eraCount);
    return geometry.rotateY(rotationY).translate(center.x, center.y, center.z);
  }));
}

/**
 * Bake the laylight into every merged surface whose material adds it. The wainscot panels are
 * instanced and baked per panel by createWainscotPanels().
 * @returns {number} Milliseconds spent.
 */
function bakeSurfaces(group, bakedMaterials) {
  const start = performance.now();
  for (const mesh of group.children) {
    if (!mesh.isInstancedMesh && bakedMaterials.has(mesh.material)) bakeGeometry(mesh.geometry);
  }
  return performance.now() - start;
}

/** Add the visible surfaces, merged so each material needs at most one draw call per room. */
function addSurfaces(group, materials, eraCount) {
  group.add(
    new Mesh(createFloorGeometry(), materials.floor),
    new Mesh(createCeilingGeometry(), materials.ceiling),
    new Mesh(createLaylightGeometry(), materials.laylight),
    new Mesh(createLaylightSurroundGeometry(), materials.laylightSurround),
    new Mesh(createFriezeGeometry(), materials.frieze),
    new Mesh(createWallCoreGeometry(), materials.trim),
    new Mesh(createThresholdGeometry(), materials.stone),
    new Mesh(createInscriptionGeometry(eraCount), materials.inscription),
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
 * Build all room surfaces, millwork and era inscriptions and add them to the scene.
 * @param {import("three").Scene} scene Target scene.
 * @param {ReadonlyArray<{id:string, label:string, dates:string}>} eras One entry per room (ERAS).
 * @returns {{wallMeshes:Mesh[], setCeilingOpacity:(opacity:number) => void, bakeMs:number, dispose:() => void}}
 *   `wallMeshes` are invisible boxes matching the walls and lintels, each with
 *   `userData.painting` = null, for createPaintings' `pickBlockers` and the map view's raycast
 *   (a Raycaster ignores `visible`); `setCeilingOpacity` fades every ceiling, laylight and
 *   crown molding (0 hides them); `bakeMs` is the time the laylight bake took (shown with ?debug).
 */
export function createRooms(scene, eras) {
  const group = new Group();
  const box = new BoxGeometry(1, 1, 1);
  const blockerMaterial = new MeshBasicMaterial();
  const textures = {
    floor: createVersaillesTexture(),
    inscription: createInscriptionTexture(eras),
  };
  const materials = createMaterials(eras, textures);

  addSurfaces(group, materials, eras.length);
  const { floor, frieze, trim, crown, laylightSurround, panel, stone, paint } = materials;
  const bakeMs = bakeSurfaces(group, new Set([floor, frieze, trim, crown, laylightSurround, panel, stone, ...paint]));
  const wallMeshes = [
    ...addWallBlockers(group, box, blockerMaterial),
    ...addLintelBlockers(group, box, blockerMaterial),
  ];
  scene.add(group);

  /** Ceilings, laylights and crowns each share their materials, so all rooms fade together. */
  function setCeilingOpacity(opacity) {
    const { ceiling, laylight, laylightSurround, crown } = materials;
    const isTransparent = opacity < 1;
    for (const material of [ceiling, laylight, laylightSurround, crown]) {
      if (material.transparent !== isTransparent) {
        material.transparent = isTransparent;
        material.needsUpdate = true;
      }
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
    [blockerMaterial, ...Object.values(materials).flat()].forEach((m) => m.dispose());
    Object.values(textures).forEach((t) => t.dispose());
  }

  return { wallMeshes, setCeilingOpacity, bakeMs, dispose };
}
