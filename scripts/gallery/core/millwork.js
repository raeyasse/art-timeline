// Millwork of the gallery rooms (SPEC-08a, SPEC-09b, SPEC-11, FR-22, FR-27, FR-32): molding
// profiles, where they run, wall finishes, wainscot panels, baked contact shadows, door casings,
// overdoor cornices and linings, and thresholds.
// Pure numbers in meters, world coordinates; shell/millwork.js turns them into geometry.

import {
  CEILING_HEIGHT, collisionWalls, DOOR_HEIGHT, DOOR_WIDTH, DOORWAYS, ROOMS, wallFaces, WALL_THICKNESS,
} from "./floor-plan.js";

const BASEBOARD_TOP = 0.16;
const CHAIR_RAIL_BOTTOM = 0.72;
const CHAIR_RAIL_TOP = 0.78;
const ARCHITRAVE_BOTTOM = 3.55;
const ARCHITRAVE_TOP = 3.67;
const CROWN_BOTTOM = 4.3;
/** Width of a door casing, measured away from the opening. */
export const CASING_WIDTH = 0.18;

/** The overdoor starts this far inside the casing, which hides the joint. */
const OVERDOOR_BOTTOM = DOOR_HEIGHT + CASING_WIDTH - 0.005;
const OVERDOOR_TOP = 3.4;
const OVERDOOR_BOARD_DEPTH = 0.02;
/** The overdoor's board ends this far inside the casing's outer edge, so the two never flicker. */
const OVERDOOR_BOARD_INSET = 0.003;
const OVERDOOR_HALF_WIDTH = DOOR_WIDTH / 2 + CASING_WIDTH - OVERDOOR_BOARD_INSET - OVERDOOR_BOARD_DEPTH;
/** How far the overdoor's side returns continue into the wall. */
const OVERDOOR_RETURN_DEPTH = 0.05;

/** Wall finishes change behind the middle of a rail, so the rail hides the joint. */
const WAINSCOT_TOP = (CHAIR_RAIL_BOTTOM + CHAIR_RAIL_TOP) / 2;
const PAINT_TOP = (ARCHITRAVE_BOTTOM + ARCHITRAVE_TOP) / 2;

/** Bottom edge of the wainscot panels. */
export const PANEL_BOTTOM = BASEBOARD_TOP + 0.08;
/** Top edge of the wainscot panels. */
export const PANEL_TOP = CHAIR_RAIL_BOTTOM - 0.08;
const PANEL_WIDTH = 1.1;
const PANEL_GAP = 0.12;

/** Share of the light that reaches a wall right where it meets a molding. */
export const CONTACT_LIGHT = 0.6;
/**
 * Contact shadows on each wall finish: darkest at height `y`, gone after `reach` meters (upward if
 * positive, downward if negative). The other side of `y` is hidden behind the molding.
 */
const CONTACT_SHADOWS = Object.freeze({
  wainscot: [{ y: BASEBOARD_TOP, reach: 0.07 }, { y: CHAIR_RAIL_BOTTOM, reach: -0.08 }],
  paint: [{ y: ARCHITRAVE_BOTTOM, reach: -0.2 }],
  frieze: [{ y: CROWN_BOTTOM, reach: -0.15 }],
});
const CONTACT_STEPS = 4;

/** Profile points look this far (m) for surfaces that block their light. */
const OCCLUSION_REACH = 0.06;
const OCCLUSION_RAYS = 72;
const OCCLUSION_STRENGTH = 0.8;
/** Occlusion rays start this far (m) from their point, so they don't hit its own edges. */
const OCCLUSION_START = 1e-5;

/**
 * Rings of a wainscot panel from its outer edge inward: distance from that edge, height out of the
 * wall, light, and the finish from this ring to the next. A raised molding around a sunken field.
 */
const PANEL_RINGS = Object.freeze([
  { inset: 0, z: 0, light: CONTACT_LIGHT, finish: "trim" },
  { inset: 0.003, z: 0.012, light: 1, finish: "trim" },
  { inset: 0.012, z: 0.016, light: 1, finish: "trim" },
  { inset: 0.024, z: 0.012, light: 0.9, finish: "trim" },
  { inset: 0.034, z: 0.003, light: CONTACT_LIGHT, finish: "panel" },
  { inset: 0.06, z: 0.003, light: 0.82, finish: "panel" },
  { inset: 0.11, z: 0.003, light: 1, finish: "panel" },
]);
/** Shadows at a panel's bottom edge are this share of those at its top, as light comes from above. */
const PANEL_BOTTOM_SHADE = 0.5;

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
 * With `miterStart` / `miterEnd` that end is cut at 45°, see mitered(); `miterBy` names the profile
 * coordinate the cut follows: "y" for joints in the wall's plane, "x" for outside corners.
 * @typedef {{origin:Point, out:Point, across:Point, along:Point, length:number,
 *   miterStart:boolean, miterEnd:boolean, miterBy:"x"|"y"}} Piece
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
 * @type {Readonly<Record<"baseboard"|"chairRail"|"architrave"|"crown"|"casing"|"overdoor", ReadonlyArray<ProfilePoint>>>}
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
  architrave: Object.freeze([
    point(0, ARCHITRAVE_BOTTOM), point(0.014, ARCHITRAVE_BOTTOM), point(0.014, 3.588), point(0.02, 3.588),
    ...arc(0.028, 3.628, 0.008, 0.0135, 180, 90),
    ...arc(0.028, 3.655, 0.008, 0.0135, -90, 0).slice(1),
    point(0.04, 3.655), point(0.04, ARCHITRAVE_TOP), point(0, ARCHITRAVE_TOP),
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
  overdoor: Object.freeze([
    point(0, OVERDOOR_BOTTOM), point(OVERDOOR_BOARD_DEPTH, OVERDOOR_BOTTOM), point(OVERDOOR_BOARD_DEPTH, 3.31),
    point(0.026, 3.31), point(0.026, 3.322),
    ...arc(0.06, 3.322, 0.03, 0.05, 180, 90),
    point(0.07, 3.372), point(0.07, OVERDOOR_TOP), point(0, OVERDOOR_TOP),
  ]),
});

function makePiece(origin, out, across, along, length, miterStart = false, miterEnd = false, miterBy = "y") {
  return { origin, out, across, along, length, miterStart, miterEnd, miterBy };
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
 *   casings; `high` (architrave, crown) continues above the doorways. Runs meet at inside
 *   corners, where overlapping profiles form the miter. New objects on every call.
 * @throws {RangeError} If roomIndex is out of range.
 */
export function trimRuns(roomIndex) {
  const faces = wallFaces(roomIndex).map(faceRun);
  return { low: faces.map(trimToCasings), high: [...faces, ...doorRuns(roomIndex)] };
}

/**
 * Visible wall surfaces of a room, split by finish: "wainscot" below the chair rail, "paint"
 * (era colour) up to the architrave, "frieze" (plaster) from there to the ceiling.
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

/** Share of light on a wall at height y next to one contact shadow. */
function contactLight({ y: contactY, reach }, y) {
  const distance = Math.min(1, Math.max(0, (y - contactY) / reach));
  return 1 - (1 - CONTACT_LIGHT) * (1 - distance) ** 2;
}

/**
 * Heights at which a wall band changes brightness, with the baked contact shadow at each one.
 * Light varies linearly between stops.
 * @param {"wainscot"|"paint"|"frieze"} finish The band's finish.
 * @param {number} bottom Bottom of the band.
 * @param {number} top Top of the band.
 * @returns {{y:number, light:number}[]} From `bottom` to `top`, rising; `light` is 0 (black) to 1.
 */
export function bandStops(finish, bottom, top) {
  const shadows = CONTACT_SHADOWS[finish];
  const steps = Array.from({ length: CONTACT_STEPS + 1 }, (_, k) => k / CONTACT_STEPS);
  const inner = shadows
    .flatMap(({ y, reach }) => steps.map((step) => y + reach * step))
    .filter((y) => y > bottom + EPSILON && y < top - EPSILON)
    .sort((a, b) => a - b);
  return [bottom, ...inner, top]
    .map((y) => ({ y, light: Math.min(...shadows.map((shadow) => contactLight(shadow, y))) }));
}

/** True if the segment from `from` to `to` crosses the outline edge a–b. */
function crossesEdge(from, to, a, b) {
  const side = (p, q, r) => (q.x - p.x) * (r.y - p.y) - (q.y - p.y) * (r.x - p.x);
  return side(from, to, a) > 0 !== side(from, to, b) > 0 && side(a, b, from) > 0 !== side(a, b, to) > 0;
}

/** True if a point lies inside a closed outline (even-odd rule). */
function isInside(outline, { x, y }) {
  return outline.reduce((inside, a, i) => {
    const b = outline[(i + 1) % outline.length];
    const crosses = a.y > y !== b.y > y && x < a.x + ((b.x - a.x) * (y - a.y)) / (b.y - a.y);
    return crosses ? !inside : inside;
  }, false);
}

/** True if light from direction `angle` reaches a profile point past the molding and the wall. */
function isOpen(outline, { x, y }, angle) {
  const at = (distance) => point(x + Math.cos(angle) * distance, y + Math.sin(angle) * distance);
  const from = at(OCCLUSION_START);
  const to = at(OCCLUSION_REACH);
  if (to.x < 0 || isInside(outline, from)) return false;
  return !outline.some((a, i) => crossesEdge(from, to, a, outline[(i + 1) % outline.length]));
}

/**
 * Baked contact shadow at each point of a molding profile: inner corners and grooves are dark,
 * flat faces and outer edges are fully lit. The wall behind the molding (x < 0) blocks light too.
 * @param {ReadonlyArray<ProfilePoint>} outline Closed outline, as in PROFILES.
 * @returns {number[]} Light per point, 0 (black) to 1.
 */
export function profileLight(outline) {
  return outline.map((origin) => {
    let open = 0;
    for (let k = 0; k < OCCLUSION_RAYS; k++) {
      if (isOpen(outline, origin, ((k + 0.5) * 2 * Math.PI) / OCCLUSION_RAYS)) open += 1;
    }
    const openness = Math.min(1, (2 * open) / OCCLUSION_RAYS);
    return 1 - OCCLUSION_STRENGTH * (1 - openness);
  });
}

/** Corners of one panel ring, counter-clockwise from the bottom left. */
function ringCorners({ inset, z, light }) {
  const x = 0.5 - inset;
  const bottom = { y: PANEL_BOTTOM + inset, z, light: 1 - (1 - light) * PANEL_BOTTOM_SHADE };
  const top = { y: PANEL_TOP - inset, z, light };
  return [{ x: -x, ...bottom }, { x, ...bottom }, { x, ...top }, { x: -x, ...top }];
}

/**
 * Surface of a wainscot panel 1 m wide, standing on the XY plane around x = 0 and facing +Z: a
 * raised molding around a sunken field, with baked contact shadows.
 * @returns {{finish:"trim"|"panel", corners:{x:number, y:number, z:number, light:number}[]}[]}
 *   Quads, counter-clockwise.
 */
export function panelQuads() {
  const rings = PANEL_RINGS.map(ringCorners);
  const borders = rings.slice(1).flatMap((inner, k) => inner.map((_, i) => {
    const next = (i + 1) % inner.length;
    return { finish: PANEL_RINGS[k].finish, corners: [rings[k][i], rings[k][next], inner[next], inner[i]] };
  }));
  return [...borders, { finish: PANEL_RINGS.at(-1).finish, corners: rings.at(-1) }];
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
 * Wainscot panels of a room, between PANEL_BOTTOM and PANEL_TOP.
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

/** A cornice front above one side of a doorway, and the two returns that carry it back to the wall. */
function doorOverdoor({ door, normal }) {
  const center = doorFaceCenter(door, normal);
  const along = runDirection(normal);
  const against = { x: 0 - along.x, y: 0, z: 0 - along.z };
  const intoWall = { x: 0 - normal.x, y: 0, z: 0 - normal.z };
  const start = offset(center, along, -OVERDOOR_HALF_WIDTH);
  const end = offset(center, along, OVERDOOR_HALF_WIDTH);
  const startInWall = offset(start, intoWall, OVERDOOR_RETURN_DEPTH);
  return [
    makePiece(start, normal, UP, along, 2 * OVERDOOR_HALF_WIDTH, true, true, "x"),
    makePiece(startInWall, against, UP, normal, OVERDOOR_RETURN_DEPTH, false, true, "x"),
    makePiece(end, along, UP, intoWall, OVERDOOR_RETURN_DEPTH, true, false, "x"),
  ];
}

/**
 * Cornices above a room's side of each of its doorways; extrude PROFILES.overdoor along them.
 * @param {number} roomIndex Room index, 0–5.
 * @returns {Piece[]} Front, start return and end return per doorway.
 * @throws {RangeError} If roomIndex is out of range.
 */
export function overdoorPieces(roomIndex) {
  if (!ROOMS[roomIndex]) throw new RangeError(`Unknown roomIndex ${String(roomIndex)}`);
  return roomDoors(roomIndex).flatMap(doorOverdoor);
}

/**
 * Cut the mitered ends of an extruded piece at 45°.
 * @param {{length:number, miterStart:boolean, miterEnd:boolean}} piece Piece being extruded.
 * @param {number} distance Distance of a vertex along the piece: 0 or piece.length.
 * @param {number} across The vertex's profile coordinate named by the piece's `miterBy`.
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
