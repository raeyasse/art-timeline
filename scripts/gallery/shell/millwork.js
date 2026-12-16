// Turns the plain data of core/millwork.js and core/floors.js into merged geometries (SPEC-08a
// behaviors 1 and 2, SPEC-11).
// Every function returns geometry in world coordinates that the caller disposes. Walls and
// millwork have positions, normals and colours (the baked contact shadows of SPEC-09b), so they
// can all be merged; their materials need `vertexColors`.

import {
  BoxGeometry, BufferGeometry, Color, ExtrudeGeometry, Float32BufferAttribute, InstancedMesh, Matrix4,
  PlaneGeometry, Shape, Vector3,
} from "three";
import { mergeGeometries, toCreasedNormals } from "three/addons/utils/BufferGeometryUtils.js";
import { CEILING_HEIGHT, ROOMS } from "../core/floor-plan.js";
import { floorLayouts, floorUv } from "../core/floors.js";
import {
  bandStops, casingPieces, doorLinings, mitered, overdoorPieces, panelQuads, profileLight, PROFILES, thresholds,
  trimRuns, wainscotPanels, wallBands, wallCores,
} from "../core/millwork.js";

/** Profile edges that turn by less than this (radians) are shaded as one smooth curve. */
const CREASE_ANGLE = 0.7;
/** Corner order of the two triangles of a quad. */
const QUAD_TRIANGLES = [0, 1, 2, 0, 2, 3];

/** Baked light per point of each molding profile. */
const PROFILE_LIGHT = new Map(Object.values(PROFILES).map((profile) => [profile, profileLight(profile)]));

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

/** Store the baked light of every vertex as a grey vertex colour. */
function setLight(geometry, lightOf) {
  const { count } = geometry.attributes.position;
  const colors = Array.from({ length: count }, (_, i) => lightOf(i)).flatMap((light) => [light, light, light]);
  geometry.setAttribute("color", new Float32BufferAttribute(colors, 3));
}

/** Make a geometry mergeable with the others: no index, no UVs, fully lit unless already shaded. */
function toPlainGeometry(geometry) {
  const plain = geometry.index ? geometry.toNonIndexed() : geometry;
  plain.deleteAttribute("uv");
  if (!plain.attributes.color) setLight(plain, () => 1);
  return plain;
}

/** Index of the profile point nearest to (x, y); extruding stores points in single precision. */
function nearestPoint(profile, x, y) {
  let nearest = 0;
  let shortest = Infinity;
  profile.forEach((point, k) => {
    const distance = (point.x - x) ** 2 + (point.y - y) ** 2;
    if (distance < shortest) {
      nearest = k;
      shortest = distance;
    }
  });
  return nearest;
}

/** Extrude a closed profile along a piece, cut its miters and place it. */
function extrudePiece(profile, piece) {
  const geometry = toPlainGeometry(
    new ExtrudeGeometry(new Shape(profile), { depth: piece.length, steps: 1, bevelEnabled: false }),
  );
  const { position } = geometry.attributes;
  const light = PROFILE_LIGHT.get(profile);
  setLight(geometry, (i) => light[nearestPoint(profile, position.getX(i), position.getY(i))]);
  for (let i = 0; i < position.count; i++) {
    const across = piece.miterBy === "x" ? position.getX(i) : position.getY(i);
    position.setZ(i, mitered(piece, position.getZ(i), across));
  }
  return toCreasedNormals(geometry, CREASE_ANGLE)
    .applyMatrix4(basisMatrix(piece.out, piece.across, piece.along, piece.origin));
}

/** One flat wall surface between two heights of a run, shaded where it meets the moldings. */
function bandGeometry({ finish, run, bottom, top }) {
  const middle = new Vector3().copy(run.along).multiplyScalar(run.length / 2).add(run.origin);
  middle.y = 0;
  const stops = bandStops(finish, bottom, top).reverse();
  const geometry = new PlaneGeometry(run.length, top - bottom, 1, stops.length - 1);
  // A plane has two vertices per row, from the top row down.
  const stopOf = (i) => stops[Math.floor(i / 2)];
  const { position } = geometry.attributes;
  for (let i = 0; i < position.count; i++) position.setY(i, stopOf(i).y);
  setLight(geometry, (i) => stopOf(i).light);
  return toPlainGeometry(geometry).applyMatrix4(wallMatrix(run, middle));
}

function bandGeometries(roomIndex, finish) {
  return wallBands(roomIndex).filter((band) => band.finish === finish).map(bandGeometry);
}

function boxGeometries(boxes) {
  return boxes.map(({ center, size }) =>
    toPlainGeometry(new BoxGeometry(size.x, size.y, size.z)).translate(center.x, center.y, center.z));
}

/** Horizontal plane of one room up to its wall centerlines, so doorways have no gap. */
function roomPlane({ center, minX, maxX, minZ, maxZ }, y, rotationX) {
  return new PlaneGeometry(maxX - minX, maxZ - minZ).rotateX(rotationX).translate(center.x, y, center.z);
}

/** Floor of one room with the UVs of floorUv(). */
function floorPlane(layout) {
  const geometry = roomPlane(ROOMS[layout.roomIndex], 0, -Math.PI / 2);
  const { position, uv } = geometry.attributes;
  for (let i = 0; i < position.count; i++) {
    const { u, v } = floorUv(layout, position.getX(i), position.getZ(i));
    uv.setXY(i, u, v);
  }
  return geometry;
}

/**
 * Floors of all rooms with one pattern.
 * @param {"versailles"|"planks"} pattern VERSAILLES or PLANKS of core/floors.js.
 * @returns {import("three").BufferGeometry}
 */
export function createFloorGeometry(pattern) {
  return mergeGeometries(floorLayouts().filter((layout) => layout.pattern === pattern).map(floorPlane));
}

/** Ceilings of all rooms. @returns {import("three").BufferGeometry} */
export function createCeilingGeometry() {
  return mergeGeometries(ROOMS.map((room) => roomPlane(room, CEILING_HEIGHT, Math.PI / 2)));
}

/**
 * Era-coloured wall surface of one room, between the chair rail and the architrave.
 * @param {number} roomIndex Room index.
 * @returns {import("three").BufferGeometry}
 */
export function createPaintGeometry(roomIndex) {
  return mergeGeometries(bandGeometries(roomIndex, "paint"));
}

/** Plaster wall above the architrave, all rooms. @returns {import("three").BufferGeometry} */
export function createFriezeGeometry() {
  return mergeGeometries(ROOMS.flatMap(({ index }) => bandGeometries(index, "frieze")));
}

/**
 * All ivory woodwork of one room except the crown: wainscot wall, baseboard, chair rail,
 * architrave, door casings and overdoor cornices.
 * @param {number} roomIndex Room index.
 * @returns {import("three").BufferGeometry}
 */
export function createTrimGeometry(roomIndex) {
  const { low, high } = trimRuns(roomIndex);
  return mergeGeometries([
    ...bandGeometries(roomIndex, "wainscot"),
    ...low.flatMap((run) => [extrudePiece(PROFILES.baseboard, run), extrudePiece(PROFILES.chairRail, run)]),
    ...high.map((run) => extrudePiece(PROFILES.architrave, run)),
    ...casingPieces(roomIndex).map((piece) => extrudePiece(PROFILES.casing, piece)),
    ...overdoorPieces(roomIndex).map((piece) => extrudePiece(PROFILES.overdoor, piece)),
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

/** The panel of panelQuads() with its finish colours, darkened by the baked light. */
function panelGeometry(finishColors) {
  const positions = [];
  const colors = [];
  for (const { finish, corners } of panelQuads()) {
    const { r, g, b } = new Color(finishColors[finish]);
    for (const { x, y, z, light } of QUAD_TRIANGLES.map((k) => corners[k])) {
      positions.push(x, y, z);
      colors.push(r * light, g * light, b * light);
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(positions, 3));
  geometry.setAttribute("color", new Float32BufferAttribute(colors, 3));
  geometry.computeVertexNormals();
  return geometry;
}

/**
 * The wainscot panels of all rooms in one draw call. The caller disposes the mesh and its
 * geometry.
 * @param {import("three").Material} material White material with `vertexColors`.
 * @param {{trim:string, panel:string}} finishColors Colours of the molding and of the field inside it.
 * @returns {InstancedMesh}
 */
export function createWainscotPanels(material, finishColors) {
  const panels = ROOMS.flatMap(({ index }) => wainscotPanels(index));
  const mesh = new InstancedMesh(panelGeometry(finishColors), material, panels.length);
  const widthScale = new Vector3(1, 1, 1);
  panels.forEach((panel, i) => {
    widthScale.x = panel.width;
    mesh.setMatrixAt(i, wallMatrix(panel, panel.origin).scale(widthScale));
  });
  return mesh;
}
