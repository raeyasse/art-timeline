// Turns the plain data of core/millwork.js into merged geometries (SPEC-08a behaviors 1 and 2).
// Every function returns geometry in world coordinates that the caller disposes. Except for the
// floors, geometries have positions and normals only, so they can all be merged.

import { BoxGeometry, ExtrudeGeometry, InstancedMesh, Matrix4, PlaneGeometry, Shape, Vector3 } from "three";
import { mergeGeometries, toCreasedNormals } from "three/addons/utils/BufferGeometryUtils.js";
import { CEILING_HEIGHT, ROOMS } from "../core/floor-plan.js";
import {
  casingPieces, doorLinings, mitered, PANEL_BOTTOM, PANEL_TOP, PROFILES, thresholds, trimRuns,
  wainscotPanels, wallBands, wallCores,
} from "../core/millwork.js";

/** Profile edges that turn by less than this (radians) are shaded as one smooth curve. */
const CREASE_ANGLE = 0.7;
const PANEL_BEVEL_WIDTH = 0.03;
const PANEL_BEVEL_HEIGHT = 0.01;
const PANEL_STEP = 0.004;

/** Matrix from three perpendicular axes (plain {x,y,z}) and an origin. */
function basisMatrix(xAxis, yAxis, zAxis, origin) {
  return new Matrix4()
    .makeBasis(new Vector3().copy(xAxis), new Vector3().copy(yAxis), new Vector3().copy(zAxis))
    .setPosition(origin.x, origin.y, origin.z);
}

/** Matrix that stands an XY-plane geometry facing +Z on a wall run, facing into the room. */
function wallMatrix({ out, across, along }, origin) {
  return basisMatrix(new Vector3().copy(along).negate(), across, out, origin);
}

/** Make a geometry mergeable with the others: no index, no UVs. */
function toPlainGeometry(geometry) {
  const plain = geometry.index ? geometry.toNonIndexed() : geometry;
  plain.deleteAttribute("uv");
  return plain;
}

/** Extrude a closed profile along a piece, cut its miters and place it. */
function extrudePiece(profile, piece) {
  const geometry = toPlainGeometry(
    new ExtrudeGeometry(new Shape(profile), { depth: piece.length, steps: 1, bevelEnabled: false }),
  );
  const { position } = geometry.attributes;
  for (let i = 0; i < position.count; i++) {
    position.setZ(i, mitered(piece, position.getZ(i), position.getY(i)));
  }
  return toCreasedNormals(geometry, CREASE_ANGLE)
    .applyMatrix4(basisMatrix(piece.out, piece.across, piece.along, piece.origin));
}

/** One flat wall surface between two heights of a run. */
function bandGeometry({ run, bottom, top }) {
  const middle = new Vector3().copy(run.along).multiplyScalar(run.length / 2).add(run.origin);
  middle.y = (bottom + top) / 2;
  return toPlainGeometry(new PlaneGeometry(run.length, top - bottom)).applyMatrix4(wallMatrix(run, middle));
}

function bandGeometries(roomIndex, finish) {
  return wallBands(roomIndex).filter((band) => band.finish === finish).map(bandGeometry);
}

function boxGeometries(boxes) {
  return boxes.map(({ center, size }) =>
    toPlainGeometry(new BoxGeometry(size.x, size.y, size.z)).translate(center.x, center.y, center.z));
}

/** One horizontal plane per room up to its wall centerlines, so doorways have no gap. */
function roomPlanes(y, rotationX) {
  return ROOMS.map(({ center, minX, maxX, minZ, maxZ }) =>
    new PlaneGeometry(maxX - minX, maxZ - minZ).rotateX(rotationX).translate(center.x, y, center.z));
}

/**
 * Floors of all rooms. UVs are world (x, z) in meters, as createParquetTexture() expects.
 * @returns {import("three").BufferGeometry}
 */
export function createFloorGeometry() {
  const geometry = mergeGeometries(roomPlanes(0, -Math.PI / 2));
  const { position, uv } = geometry.attributes;
  for (let i = 0; i < position.count; i++) uv.setXY(i, position.getX(i), position.getZ(i));
  return geometry;
}

/** Ceilings of all rooms. @returns {import("three").BufferGeometry} */
export function createCeilingGeometry() {
  return mergeGeometries(roomPlanes(CEILING_HEIGHT, Math.PI / 2));
}

/**
 * Era-coloured wall surface of one room, between the chair rail and the picture rail.
 * @param {number} roomIndex Room index.
 * @returns {import("three").BufferGeometry}
 */
export function createPaintGeometry(roomIndex) {
  return mergeGeometries(bandGeometries(roomIndex, "paint"));
}

/** Plaster wall above the picture rail, all rooms. @returns {import("three").BufferGeometry} */
export function createFriezeGeometry() {
  return mergeGeometries(ROOMS.flatMap(({ index }) => bandGeometries(index, "frieze")));
}

/**
 * All ivory woodwork of one room except the crown: wainscot wall, baseboard, chair rail, picture
 * rail and door casings.
 * @param {number} roomIndex Room index.
 * @returns {import("three").BufferGeometry}
 */
export function createTrimGeometry(roomIndex) {
  const { low, high } = trimRuns(roomIndex);
  return mergeGeometries([
    ...bandGeometries(roomIndex, "wainscot"),
    ...low.flatMap((run) => [extrudePiece(PROFILES.baseboard, run), extrudePiece(PROFILES.chairRail, run)]),
    ...high.map((run) => extrudePiece(PROFILES.pictureRail, run)),
    ...casingPieces(roomIndex).map((piece) => extrudePiece(PROFILES.casing, piece)),
  ]);
}

/**
 * Crown molding of one room, separate because it fades with the ceiling.
 * @param {number} roomIndex Room index.
 * @returns {import("three").BufferGeometry}
 */
export function createCrownGeometry(roomIndex) {
  return mergeGeometries(trimRuns(roomIndex).high.map((run) => extrudePiece(PROFILES.crown, run)));
}

/** Solid walls behind the wall surfaces, and the door linings. @returns {import("three").BufferGeometry} */
export function createWallCoreGeometry() {
  return mergeGeometries(boxGeometries([...wallCores(), ...doorLinings()]));
}

/** Stone slabs of all doorways. @returns {import("three").BufferGeometry} */
export function createThresholdGeometry() {
  return mergeGeometries(boxGeometries(thresholds()));
}

/** A raised panel 1 m wide with beveled edges, standing on the XY plane and facing +Z. */
function panelGeometry() {
  const shape = new Shape([
    { x: -0.5, y: PANEL_BOTTOM }, { x: 0.5, y: PANEL_BOTTOM }, { x: 0.5, y: PANEL_TOP }, { x: -0.5, y: PANEL_TOP },
  ]);
  return new ExtrudeGeometry(shape, {
    depth: PANEL_STEP,
    bevelThickness: PANEL_BEVEL_HEIGHT,
    bevelSize: PANEL_BEVEL_WIDTH,
    bevelOffset: -PANEL_BEVEL_WIDTH,
    bevelSegments: 1,
  });
}

/**
 * The raised wainscot panels of all rooms in one draw call. The caller disposes the mesh and its
 * geometry.
 * @param {import("three").Material} material Panel material.
 * @returns {InstancedMesh}
 */
export function createWainscotPanels(material) {
  const panels = ROOMS.flatMap(({ index }) => wainscotPanels(index));
  const mesh = new InstancedMesh(panelGeometry(), material, panels.length);
  const widthScale = new Vector3(1, 1, 1);
  panels.forEach((panel, i) => {
    widthScale.x = panel.width;
    mesh.setMatrixAt(i, wallMatrix(panel, panel.origin).scale(widthScale));
  });
  return mesh;
}
