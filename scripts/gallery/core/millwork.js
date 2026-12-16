// Millwork of the gallery rooms (SPEC-08a, FR-22): molding profiles, where they run, wall
// finishes, wainscot panels, door casings and linings, thresholds and the parquet pattern.
// Pure numbers in meters, world coordinates; shell/millwork.js turns them into geometry.

import {
  CEILING_HEIGHT, collisionWalls, DOOR_HEIGHT, DOORWAYS, ROOMS, wallFaces, WALL_THICKNESS,
} from "./floor-plan.js";

const BASEBOARD_TOP = 0.16;
const CHAIR_RAIL_BOTTOM = 0.72;
const CHAIR_RAIL_TOP = 0.78;
const PICTURE_RAIL_BOTTOM = 3.55;
const PICTURE_RAIL_TOP = 3.6;
const CROWN_BOTTOM = 4.3;
/** Width of a door casing, measured away from the opening. */
export const CASING_WIDTH = 0.18;

/** Wall finishes change behind the middle of a rail, so the rail hides the joint. */
const WAINSCOT_TOP = (CHAIR_RAIL_BOTTOM + CHAIR_RAIL_TOP) / 2;
const PAINT_TOP = (PICTURE_RAIL_BOTTOM + PICTURE_RAIL_TOP) / 2;

/** Bottom edge of the raised wainscot panels. */
export const PANEL_BOTTOM = BASEBOARD_TOP + 0.08;
/** Top edge of the raised wainscot panels. */
export const PANEL_TOP = CHAIR_RAIL_BOTTOM - 0.08;
const PANEL_WIDTH = 1.1;
const PANEL_GAP = 0.12;

/** How far baseboard and chair rail continue under a casing's outer edge. */
const CASING_OVERLAP = 0.01;
const LINING_THICKNESS = 0.01;
/** Wall cores are this much smaller per side, so they never coincide with a wall face or lining. */
const CORE_INSET = 0.01;
const THRESHOLD_TOP = 0.012;
const THRESHOLD_BOTTOM = -0.01;
const THRESHOLD_OVERHANG = 0.02;

const ARC_SEGMENTS = 8;
const EPSILON = 1e-6;
const UP = Object.freeze({ x: 0, y: 1, z: 0 });
const DOWN = Object.freeze({ x: 0, y: -1, z: 0 });
const BOTH_SIDES = [1, -1];

/** @typedef {{x:number, y:number}} ProfilePoint */
/** @typedef {{x:number, y:number, z:number}} Point */
/**
 * A straight length of molding or wall. A profile point (x, y) at distance d along it is at
 * origin + x·out + y·across + d·along. The axes are unit vectors with along = out × across.
 * With `miterStart` / `miterEnd` that end is cut at 45°, see mitered().
 * @typedef {{origin:Point, out:Point, across:Point, along:Point, length:number,
 *   miterStart:boolean, miterEnd:boolean}} Piece
 */
/** An axis-aligned box. @typedef {{center:Point, size:Point}} Box */

/** Points of an elliptical arc, both ends included; angles in degrees, counter-clockwise positive. */
function arc(centerX, centerY, radiusX, radiusY, fromDegrees, toDegrees) {
  return Array.from({ length: ARC_SEGMENTS + 1 }, (_, k) => {
    const angle = ((fromDegrees + ((toDegrees - fromDegrees) * k) / ARC_SEGMENTS) * Math.PI) / 180;
    return point(centerX + radiusX * Math.cos(angle), centerY + radiusY * Math.sin(angle));
  });
}

function point(x, y) {
  return Object.freeze({ x, y });
}

/**
 * Molding cross-sections: closed outlines (last point joins the first), counter-clockwise, with
 * x = distance out from the wall face. For `casing`, y is the distance from the door opening;
 * for all others it is the height above the floor.
 * @type {Readonly<Record<"baseboard"|"chairRail"|"pictureRail"|"crown"|"casing", ReadonlyArray<ProfilePoint>>>}
 */
export const PROFILES = Object.freeze({
  baseboard: Object.freeze([
    point(0, 0), point(0.02, 0), point(0.02, 0.115), point(0.015, 0.12), point(0.015, 0.138),
    point(0.009, 0.15), point(0.009, BASEBOARD_TOP), point(0, BASEBOARD_TOP),
  ]),
  chairRail: Object.freeze([
    point(0, CHAIR_RAIL_BOTTOM), point(0.01, CHAIR_RAIL_BOTTOM), point(0.01, 0.728),
    ...arc(0.012, 0.751, 0.018, 0.02, -90, 90),
    point(0.01, 0.774), point(0.01, CHAIR_RAIL_TOP), point(0, CHAIR_RAIL_TOP),
  ]),
  pictureRail: Object.freeze([
    point(0, PICTURE_RAIL_BOTTOM),
    ...arc(0.006, (PICTURE_RAIL_BOTTOM + PICTURE_RAIL_TOP) / 2, 0.016, 0.025, -90, 90),
    point(0, PICTURE_RAIL_TOP),
  ]),
  crown: Object.freeze([
    point(0, CROWN_BOTTOM), point(0.02, CROWN_BOTTOM), point(0.02, 4.32),
    ...arc(0.11, 4.325, 0.08, 0.145, 180, 90),
    point(0.12, 4.475), point(0.12, CEILING_HEIGHT), point(0, CEILING_HEIGHT),
  ]),
  casing: Object.freeze([
    point(0, 0), point(0.014, 0), point(0.018, 0.008), point(0.018, 0.1),
    ...arc(0.018, 0.13, 0.012, 0.02, -90, 0),
    point(0.035, 0.14), point(0.035, CASING_WIDTH), point(0, CASING_WIDTH),
  ]),
});

function makePiece(origin, out, across, along, length, miterStart = false, miterEnd = false) {
  return { origin, out, across, along, length, miterStart, miterEnd };
}

/** The point `distance` from `origin` in direction `axis`. */
function offset(origin, axis, distance) {
  return {
    x: origin.x + axis.x * distance,
    y: origin.y + axis.y * distance,
    z: origin.z + axis.z * distance,
  };
}

/** Horizontal direction of a run with this outward normal and +Y across: out × up. */
function runDirection(normal) {
  return { x: 0 - normal.z, y: 0, z: normal.x };
}

/** Floor-level run along a wall face, starting at whichever end makes its axes right-handed. */
function faceRun({ start, end, normal }) {
  const along = runDirection(normal);
  const signedLength = (end.x - start.x) * along.x + (end.z - start.z) * along.z;
  const from = signedLength > 0 ? start : end;
  return makePiece({ x: from.x, y: 0, z: from.z }, { x: normal.x, y: 0, z: normal.z }, UP, along, Math.abs(signedLength));
}

/** A room's doorways with the outward normal of the wall they are in, pointing into that room. */
function roomDoors(roomIndex) {
  const { center } = ROOMS[roomIndex];
  return DOORWAYS.filter(({ rooms }) => rooms.includes(roomIndex)).map((door) => ({
    door,
    normal: door.axis === "x"
      ? { x: 0, y: 0, z: Math.sign(center.z - door.center.z) }
      : { x: Math.sign(center.x - door.center.x), y: 0, z: 0 },
  }));
}

/** Middle of a doorway on the wall face that `normal` belongs to. */
function doorFaceCenter(door, normal) {
  return offset({ x: door.center.x, y: 0, z: door.center.z }, normal, WALL_THICKNESS / 2);
}

/** Floor-level runs across a room's doorways, for the wall and trim above them. */
function doorRuns(roomIndex) {
  return roomDoors(roomIndex).map(({ door, normal }) => {
    const along = runDirection(normal);
    const origin = offset(doorFaceCenter(door, normal), along, -door.width / 2);
    return makePiece(origin, normal, UP, along, door.width);
  });
}

/** True if a point on a wall face is the edge of a doorway in that wall. */
function isDoorEdge({ x, z }) {
  return DOORWAYS.some(({ axis, center, width }) => {
    const alongWall = axis === "x" ? x - center.x : z - center.z;
    const acrossWall = axis === "x" ? z - center.z : x - center.x;
    return Math.abs(Math.abs(alongWall) - width / 2) < EPSILON
      && Math.abs(acrossWall) < WALL_THICKNESS / 2 + EPSILON;
  });
}

/** Shorten a run where it meets a doorway, so it ends under the casing. */
function trimToCasings(run) {
  const inset = CASING_WIDTH - CASING_OVERLAP;
  const startInset = isDoorEdge(run.origin) ? inset : 0;
  const endInset = isDoorEdge(offset(run.origin, run.along, run.length)) ? inset : 0;
  return {
    ...run,
    origin: offset(run.origin, run.along, startInset),
    length: run.length - startInset - endInset,
  };
}

/**
 * Where a room's horizontal moldings run, at floor level (profiles hold the heights).
 * @param {number} roomIndex Room index, 0–5.
 * @returns {{low:Piece[], high:Piece[]}} `low` (baseboard, chair rail) stops under the door
 *   casings; `high` (picture rail, crown) continues above the doorways. Runs meet at inside
 *   corners, where overlapping profiles form the miter. New objects on every call.
 * @throws {RangeError} If roomIndex is out of range.
 */
export function trimRuns(roomIndex) {
  const faces = wallFaces(roomIndex).map(faceRun);
  return { low: faces.map(trimToCasings), high: [...faces, ...doorRuns(roomIndex)] };
}

/**
 * Visible wall surfaces of a room, split by finish: "wainscot" below the chair rail, "paint"
 * (era colour) up to the picture rail, "frieze" (plaster) from there to the ceiling.
 * @param {number} roomIndex Room index, 0–5.
 * @returns {{finish:"wainscot"|"paint"|"frieze", run:Piece, bottom:number, top:number}[]}
 * @throws {RangeError} If roomIndex is out of range.
 */
export function wallBands(roomIndex) {
  const solid = wallFaces(roomIndex).map(faceRun);
  const upper = (run, bottom) => [
    { finish: "paint", run, bottom, top: PAINT_TOP },
    { finish: "frieze", run, bottom: PAINT_TOP, top: CEILING_HEIGHT },
  ];
  return [
    ...solid.flatMap((run) => [{ finish: "wainscot", run, bottom: 0, top: WAINSCOT_TOP }, ...upper(run, WAINSCOT_TOP)]),
    ...doorRuns(roomIndex).flatMap((run) => upper(run, DOOR_HEIGHT)),
  ];
}

/** Evenly spaced panels on one run: equal gaps, and widths as close to PANEL_WIDTH as fits. */
function panelsOnRun(run) {
  const count = Math.max(1, Math.round((run.length - PANEL_GAP) / (PANEL_WIDTH + PANEL_GAP)));
  const width = (run.length - (count + 1) * PANEL_GAP) / count;
  return Array.from({ length: count }, (_, k) => ({
    origin: offset(run.origin, run.along, PANEL_GAP + width / 2 + k * (width + PANEL_GAP)),
    out: run.out,
    across: run.across,
    along: run.along,
    width,
  }));
}

/**
 * Raised wainscot panels of a room, between PANEL_BOTTOM and PANEL_TOP.
 * @param {number} roomIndex Room index, 0–5.
 * @returns {{origin:Point, out:Point, across:Point, along:Point, width:number}[]} `origin` is the
 *   middle of the panel at floor level on the wall face; axes as in Piece.
 * @throws {RangeError} If roomIndex is out of range.
 */
export function wainscotPanels(roomIndex) {
  return trimRuns(roomIndex).low.flatMap(panelsOnRun);
}

/** Two jambs and a head around one side of a doorway, with 45° joints at the top corners. */
function doorCasing({ door, normal }) {
  const center = doorFaceCenter(door, normal);
  const along = runDirection(normal);
  const against = { x: 0 - along.x, y: 0, z: 0 - along.z };
  const startFoot = offset(center, along, -door.width / 2);
  const endFoot = offset(center, along, door.width / 2);
  return [
    makePiece(startFoot, normal, against, UP, DOOR_HEIGHT, false, true),
    makePiece(offset(endFoot, UP, DOOR_HEIGHT), normal, along, DOWN, DOOR_HEIGHT, true, false),
    makePiece(offset(startFoot, UP, DOOR_HEIGHT), normal, UP, along, door.width, true, true),
  ];
}

/**
 * Casing pieces around a room's side of each of its doorways; extrude PROFILES.casing along them.
 * @param {number} roomIndex Room index, 0–5.
 * @returns {Piece[]} Three per doorway.
 * @throws {RangeError} If roomIndex is out of range.
 */
export function casingPieces(roomIndex) {
  if (!ROOMS[roomIndex]) throw new RangeError(`Unknown roomIndex ${String(roomIndex)}`);
  return roomDoors(roomIndex).flatMap(doorCasing);
}

/**
 * Cut the mitered ends of an extruded piece at 45°.
 * @param {{length:number, miterStart:boolean, miterEnd:boolean}} piece Piece being extruded.
 * @param {number} distance Distance of a vertex along the piece: 0 or piece.length.
 * @param {number} across The vertex's profile y.
 * @returns {number} The vertex's new distance along the piece.
 */
export function mitered({ length, miterStart, miterEnd }, distance, across) {
  if (distance < length / 2) return miterStart ? distance - across : distance;
  return miterEnd ? distance + across : distance;
}

/** Box in a wall that runs along `axis`: sizes along the wall, up, and through the wall. */
function wallBox(axis, center, alongSize, height, throughSize) {
  const size = axis === "x"
    ? { x: alongSize, y: height, z: throughSize }
    : { x: throughSize, y: height, z: alongSize };
  return { center, size };
}

/**
 * Thin boards covering the inside of each doorway opening, flush with it so its clear size is kept.
 * @returns {Box[]} Two sides and a head per doorway, in DOORWAYS order.
 */
export function doorLinings() {
  return DOORWAYS.flatMap(({ axis, center, width }) => {
    const alongWall = axis === "x" ? { x: 1, y: 0, z: 0 } : { x: 0, y: 0, z: 1 };
    const middle = { x: center.x, y: DOOR_HEIGHT / 2, z: center.z };
    const sides = BOTH_SIDES.map((side) => wallBox(
      axis, offset(middle, alongWall, (side * (width + LINING_THICKNESS)) / 2),
      LINING_THICKNESS, DOOR_HEIGHT, WALL_THICKNESS,
    ));
    const headCenter = { x: center.x, y: DOOR_HEIGHT + LINING_THICKNESS / 2, z: center.z };
    return [...sides, wallBox(axis, headCenter, width, LINING_THICKNESS, WALL_THICKNESS)];
  });
}

/**
 * Solid walls and door heads behind the wall faces. They are seen from above in map view, and
 * from the closed gap between rooms 1 and 4.
 * @returns {Box[]} Slightly thinner than the real walls, so they never flicker against a face.
 */
export function wallCores() {
  const thickness = WALL_THICKNESS - 2 * CORE_INSET;
  const walls = collisionWalls().map(({ start, end }) => {
    const axis = start.z === end.z ? "x" : "z";
    const length = Math.abs(end.x - start.x) + Math.abs(end.z - start.z);
    const center = { x: (start.x + end.x) / 2, y: CEILING_HEIGHT / 2, z: (start.z + end.z) / 2 };
    return wallBox(axis, center, length - 2 * CORE_INSET, CEILING_HEIGHT, thickness);
  });
  const headHeight = CEILING_HEIGHT - DOOR_HEIGHT - CORE_INSET;
  const heads = DOORWAYS.map(({ axis, center, width }) => wallBox(
    axis, { x: center.x, y: CEILING_HEIGHT - headHeight / 2, z: center.z },
    width + 2 * CORE_INSET, headHeight, thickness,
  ));
  return [...walls, ...heads];
}

/**
 * Stone slabs across the doorway floors.
 * @returns {Box[]} One per doorway, in DOORWAYS order.
 */
export function thresholds() {
  return DOORWAYS.map(({ axis, center, width }) => wallBox(
    axis, { x: center.x, y: (THRESHOLD_TOP + THRESHOLD_BOTTOM) / 2, z: center.z },
    width, THRESHOLD_TOP - THRESHOLD_BOTTOM, WALL_THICKNESS + 2 * THRESHOLD_OVERHANG,
  ));
}

/**
 * Herringbone planks of a square tile that repeats seamlessly. Units are plank widths. A plank
 * that crosses the right or bottom edge continues at the opposite edge.
 * @param {number} cells Tile size; a multiple of 2 × ratio.
 * @param {number} ratio Plank length / plank width.
 * @returns {{column:number, row:number, columns:number, rows:number}[]} Start cell (in the tile)
 *   and size of every plank.
 * @throws {RangeError} If the pattern would not repeat at that tile size.
 */
export function parquetPlanks(cells, ratio) {
  const period = 2 * ratio;
  if (cells <= 0 || cells % period !== 0) {
    throw new RangeError(`cells must be a positive multiple of ${period}, got ${String(cells)}`);
  }
  const planks = [];
  for (let row = 0; row < cells; row++) {
    for (let column = 0; column < cells; column++) {
      const phase = (column - row + cells) % period;
      if (phase === 0) planks.push({ column, row, columns: ratio, rows: 1 });
      if (phase === period - 1) planks.push({ column, row, columns: 1, rows: ratio });
    }
  }
  return planks;
}
