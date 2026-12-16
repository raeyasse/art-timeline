// Floor pattern and doorway inscriptions (SPEC-11, FR-31, FR-32): the boards of the Versailles
// panels on every floor, and where the era names sit in the frieze.
// Pure numbers in meters; shell/textures.js draws them and shell/rooms.js places them.

import { DOORWAYS, WALL_THICKNESS } from "./floor-plan.js";
import { PROFILES } from "./millwork.js";

const PANEL_SIZE = 1.05;
/** Width of the straight boards between panels. */
const BORDER_WIDTH = 0.1;
/** Width of a panel's outer frame. */
const FRAME_WIDTH = 0.1;
/** Width of the diagonal straps. */
const STRAP_WIDTH = 0.1;
const PANEL_PERIOD = PANEL_SIZE + BORDER_WIDTH;
const PANELS_PER_TILE = 3;
const PANEL_CENTER = BORDER_WIDTH + PANEL_SIZE / 2;
const LATTICE_HALF = PANEL_SIZE / 2 - FRAME_WIDTH;
/** Distance between strap centers: the outer straps cross at the middle of the frame's sides. */
const STRAP_PITCH = LATTICE_HALF / Math.SQRT2;
const STRAP_INDEXES = [-1, 0, 1];
const MIN_PIECE_AREA = 1e-6;
/** Corners closer than this are one corner. */
const MIN_EDGE = 1e-6;
const DIAGONAL = Math.PI / 4;

const LETTER_HEIGHT = 0.18;
const YEARS_HEIGHT = 0.075;
const LINE_GAP = 0.07;
const INSCRIPTION_WALL_OFFSET = 0.012;
const FRIEZE_BOTTOM = Math.max(...PROFILES.architrave.map(({ y }) => y));
const FRIEZE_TOP = Math.min(...PROFILES.crown.map(({ y }) => y));
const BOTH_SIDES = [1, -1];

/** One repeat of the Versailles texture: a square of `panels` × `panels` periods. */
export const VERSAILLES_TILE = Object.freeze({
  period: PANEL_PERIOD, panel: PANEL_SIZE, panels: PANELS_PER_TILE, size: PANELS_PER_TILE * PANEL_PERIOD,
});

/** Size of an inscription's rectangle, and the widest its lettering may be. */
export const INSCRIPTION = Object.freeze({ width: 3.5, height: 0.4375, textWidth: 3.4 });

/** @typedef {{x:number, y:number}} Point2 */
/** A flat piece of wood: a convex, counter-clockwise outline and the direction of its grain in radians. @typedef {{points:Point2[], angle:number}} FloorPiece */

/**
 * Texture coordinates of a floor point, so that a Versailles panel is centered on its room. One
 * unit is one texture tile.
 * @param {import("./floor-plan.js").Room} room Entry of ROOMS.
 * @param {number} x World x in meters.
 * @param {number} z World z in meters.
 * @returns {{u:number, v:number}}
 */
export function floorUv({ center }, x, z) {
  const { size } = VERSAILLES_TILE;
  return { u: (x - center.x + PANEL_CENTER) / size, v: (z - center.z + PANEL_CENTER) / size };
}

/** Corners of an axis-aligned rectangle, counter-clockwise. */
function rectangle(minX, minY, maxX, maxY) {
  return [{ x: minX, y: minY }, { x: maxX, y: minY }, { x: maxX, y: maxY }, { x: minX, y: maxY }];
}

/** The part of a convex polygon where `depth(point)` is 0 or more; `depth` must be linear. */
function clip(points, depth) {
  return points.flatMap((a, k) => {
    const b = points[(k + 1) % points.length];
    const depthA = depth(a);
    const depthB = depth(b);
    const kept = depthA >= 0 ? [a] : [];
    if (depthA >= 0 === depthB >= 0) return kept;
    const share = depthA / (depthA - depthB);
    return [...kept, { x: a.x + (b.x - a.x) * share, y: a.y + (b.y - a.y) * share }];
  });
}

/** Drop repeated corners, left where a cut runs exactly through a corner. */
function withoutRepeats(points) {
  return points.filter((p, k) => {
    const next = points[(k + 1) % points.length];
    return Math.hypot(next.x - p.x, next.y - p.y) > MIN_EDGE;
  });
}

/** Area of a counter-clockwise polygon. */
function polygonArea(points) {
  return points.reduce((area, p, k) => {
    const q = points[(k + 1) % points.length];
    return area + (p.x * q.y - q.x * p.y) / 2;
  }, 0);
}

/** Turn a rectangle of the diagonal lattice by 45°, move it to the panel and cut it at the frame. */
function latticePiece([minU, maxU], [minV, maxV], angle) {
  const turned = rectangle(minU, minV, maxU, maxV)
    .map(({ x: u, y: v }) => ({ x: (u - v) / Math.SQRT2, y: (u + v) / Math.SQRT2 }));
  const cut = [
    ({ x }) => LATTICE_HALF - x, ({ x }) => LATTICE_HALF + x,
    ({ y }) => LATTICE_HALF - y, ({ y }) => LATTICE_HALF + y,
  ].reduce(clip, turned);
  return { points: withoutRepeats(cut).map(({ x, y }) => ({ x: x + PANEL_CENTER, y: y + PANEL_CENTER })), angle };
}

/** Lengths of a strap between the crossings where it passes under another strap. */
function strapLengths(underIndexes) {
  const end = 2 * STRAP_PITCH;
  const cuts = underIndexes.flatMap((i) => [i * STRAP_PITCH - STRAP_WIDTH / 2, i * STRAP_PITCH + STRAP_WIDTH / 2]);
  const edges = [-end, ...cuts, end];
  return underIndexes.concat(0).map((_, k) => [edges[2 * k], edges[2 * k + 1]]);
}

/** Straps in both diagonal directions that alternately pass over and under each other. */
function strapPieces() {
  return STRAP_INDEXES.flatMap((strap) => {
    const across = [strap * STRAP_PITCH - STRAP_WIDTH / 2, strap * STRAP_PITCH + STRAP_WIDTH / 2];
    const isOdd = (i) => (strap + i) % 2 !== 0;
    const first = strapLengths(STRAP_INDEXES.filter(isOdd)).map((along) => latticePiece(along, across, DIAGONAL));
    const second = strapLengths(STRAP_INDEXES.filter((i) => !isOdd(i)))
      .map((along) => latticePiece(across, along, -DIAGONAL));
    return [...first, ...second];
  });
}

/** Small squares in the openings between the straps, with alternating grain. */
function fillPieces() {
  const opening = (i) => [i * STRAP_PITCH + STRAP_WIDTH / 2, (i + 1) * STRAP_PITCH - STRAP_WIDTH / 2];
  const openings = [-2, -1, 0, 1];
  return openings.flatMap((i) => openings.map((j) =>
    latticePiece(opening(i), opening(j), (i + j) % 2 === 0 ? DIAGONAL : -DIAGONAL)));
}

/** The straight boards between panels, then the panel's frame. */
function straightPieces() {
  const horizontal = (...sides) => ({ points: rectangle(...sides), angle: 0 });
  const vertical = (...sides) => ({ points: rectangle(...sides), angle: Math.PI / 2 });
  const outer = BORDER_WIDTH;
  const inner = BORDER_WIDTH + FRAME_WIDTH;
  const innerEnd = PANEL_PERIOD - FRAME_WIDTH;
  return [
    horizontal(0, 0, outer, outer),
    horizontal(outer, 0, PANEL_PERIOD, outer),
    vertical(0, outer, outer, PANEL_PERIOD),
    vertical(outer, outer, inner, PANEL_PERIOD),
    vertical(innerEnd, outer, PANEL_PERIOD, PANEL_PERIOD),
    horizontal(inner, outer, innerEnd, inner),
    horizontal(inner, innerEnd, innerEnd, PANEL_PERIOD),
  ];
}

/**
 * All pieces of one Versailles panel and the boards on two of its sides. Repeated every
 * VERSAILLES_TILE.period in both directions they cover the floor without gaps or overlaps.
 * @returns {FloorPiece[]} Outlines between 0 and the period, in meters.
 */
export function versaillesPieces() {
  return [...straightPieces(), ...strapPieces(), ...fillPieces()]
    .filter(({ points }) => polygonArea(points) > MIN_PIECE_AREA);
}

/**
 * Where the era names stand in the frieze: above both faces of every doorway, naming the room the
 * doorway leads to on the clockwise walk.
 * @returns {{center:{x:number, y:number, z:number}, rotationY:number, roomIndex:number}[]} Two per
 *   doorway, in DOORWAYS order. `rotationY` turns a +Z-facing plane to face away from the wall.
 */
export function inscriptionRects() {
  const distance = WALL_THICKNESS / 2 + INSCRIPTION_WALL_OFFSET;
  const y = (FRIEZE_BOTTOM + FRIEZE_TOP) / 2;
  return DOORWAYS.flatMap(({ axis, center, rooms }) => BOTH_SIDES.map((side) => {
    const normalX = axis === "z" ? side : 0;
    const normalZ = axis === "x" ? side : 0;
    return {
      center: { x: center.x + normalX * distance, y, z: center.z + normalZ * distance },
      rotationY: Math.atan2(normalX, normalZ),
      roomIndex: rooms[1],
    };
  }));
}

/**
 * Capital height shared by all era names, so that the widest one fits.
 * @param {number} widthPerCap Width of the widest name divided by its capital height.
 * @returns {number} Meters.
 */
export function inscriptionCapHeight(widthPerCap) {
  return Math.min(LETTER_HEIGHT, INSCRIPTION.textWidth / widthPerCap);
}

/**
 * Baselines of the name and the years below it, centered together in the inscription.
 * @param {number} capHeight Capital height of the name.
 * @returns {{nameBaseline:number, yearsBaseline:number, yearsCapHeight:number}} Baselines are
 *   meters below the inscription's top edge.
 */
export function inscriptionLines(capHeight) {
  const top = (INSCRIPTION.height - capHeight - LINE_GAP - YEARS_HEIGHT) / 2;
  const nameBaseline = top + capHeight;
  return { nameBaseline, yearsBaseline: nameBaseline + LINE_GAP + YEARS_HEIGHT, yearsCapHeight: YEARS_HEIGHT };
}
