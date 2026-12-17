// Sizes and places the gallery lighting (SPEC-08b, SPEC-09b, FR-23): the laylight of each room, and
// the brass picture light of each painting with its glowing strip and the light it throws on the
// wall, the frame and the canvas.
// Pure numbers in meters, world coordinates;
// shell/lighting.js turns them into meshes and lights.

import { WALL_THICKNESS } from "./floor-plan.js";
import { PROFILES } from "./millwork.js";

const LAYLIGHT_AREA_SHARE = 0.6;

/** How far floor-plan.js hangs slots in front of the wall face (checked by the tests). */
const SLOT_WALL_OFFSET = 0.05;

const BAR_WIDTH_SHARE = 0.6;
const BAR_RADIUS = 0.018;
/** Height of the fixture's axis above the frame. */
const FIXTURE_GAP = 0.06;
const ARM_LENGTH = 0.18;
const ARM_RADIUS = 0.007;
const PLATE_RADIUS = 0.03;
const PLATE_THICKNESS = 0.012;

/** The glowing strip is this share of the bar's length, so brass shows at both ends. */
const STRIP_LENGTH_SHARE = 0.94;
const STRIP_DEPTH = 0.028;
/** The strip starts this far below the bar's axis, inside the brass. */
const STRIP_TOP_DROP = 0.01;
/** How far the strip shows below the bar, so it is visible from eye height. */
const STRIP_SHOWN = 0.008;

const FAN_WALL_OFFSET = 0.015;
/** How far the fan reaches past each side of the painting. */
const FAN_SIDE_REACH = 0.15;
/** Slots are at least this far apart (2.0 m wide, 0.8 m gaps), so fans never overlap. */
const FAN_MAX_WIDTH = 2.8;
/** Keeps the fan of a small painting soft. */
const FAN_MIN_HEIGHT = 0.6;
/** The fan ends this share of the painting's height above its bottom edge. */
const FAN_END_SHARE = 1 / 3;
const FAN_RAIL_CLEARANCE = 0.02;
const FAN_BOTTOM_LIMIT = Math.max(...PROFILES.chairRail.map(({ y }) => y)) + FAN_RAIL_CLEARANCE;
const FAN_TOP_LIMIT = Math.min(...PROFILES.architrave.map(({ y }) => y)) - FAN_RAIL_CLEARANCE;
/** Opacity of the fan where it is brightest. */
export const FAN_PEAK = 0.22;

/** The wash covers this share of the painting, from its top edge down. */
const WASH_SHARE = 1 / 3;
/** Gap between the deepest part of the frame and the light in front of it. */
const FRAME_CLEARANCE = 0.004;
/** Opacity of the wash where it is brightest; at most 0.1, so artwork colours stay true. */
export const WASH_PEAK = 0.07;
/** Opacity of the catch on the frame's top molding where it is brightest. */
export const CATCH_PEAK = 0.35;

/** @typedef {{x:number, y:number, z:number}} Point */
/** A painting's outer size (with mat and frame), center height, frame depth and face width. @typedef {{centerY:number, width:number, height:number, depth:number, frameWidth:number}} OuterRect */
/** A cylinder; `axis` is a unit vector along its length. @typedef {{center:Point, axis:Point, radius:number, length:number}} Cylinder */

/** Horizontal unit vectors of a slot: `out` into the room, `along` the wall. */
function slotAxes({ rotationY }) {
  const sin = Math.sin(rotationY);
  const cos = Math.cos(rotationY);
  return { out: { x: sin, y: 0, z: cos }, along: { x: cos, y: 0, z: 0 - sin } };
}

/** Point in front of the slot's center line, at a height and a distance from the wall face. */
function pointAtSlot(slot, out, y, wallDistance) {
  const distance = wallDistance - SLOT_WALL_OFFSET;
  return { x: slot.x + out.x * distance, y, z: slot.z + out.z * distance };
}

/**
 * Size of a room's laylight: centered, with the proportions of the visible floor.
 * @param {import("./floor-plan.js").Room} room Entry of ROOMS.
 * @returns {{center:{x:number, z:number}, width:number, depth:number}} `width` is along x, `depth` along z.
 */
export function laylightRect({ center, minX, maxX, minZ, maxZ }) {
  const scale = Math.sqrt(LAYLIGHT_AREA_SHARE);
  return {
    center: { x: center.x, z: center.z },
    width: (maxX - minX - WALL_THICKNESS) * scale,
    depth: (maxZ - minZ - WALL_THICKNESS) * scale,
  };
}

/**
 * The outer rect of a hung painting.
 * @param {import("./frame-profiles.js").PaintingLayout} placement The painting's final layout.
 * @returns {OuterRect}
 */
export function outerRect({ centerY, outerWidth, outerHeight, depth, frameWidth }) {
  return { centerY, width: outerWidth, height: outerHeight, depth, frameWidth };
}

/** Height of the fixture's axis above the floor. */
function fixtureHeight(rect) {
  return rect.centerY + rect.height / 2 + FIXTURE_GAP;
}

/**
 * The picture light above a painting: a bar held in front of the frame by an arm from the wall.
 * @param {import("./floor-plan.js").Slot} slot Painting slot (gives the wall position).
 * @param {OuterRect} rect The painting's outer rect.
 * @returns {[Cylinder, Cylinder, Cylinder]} Bar, arm and wall plate.
 */
export function pictureLightParts(slot, rect) {
  const { out, along } = slotAxes(slot);
  const y = fixtureHeight(rect);
  return [
    { center: pointAtSlot(slot, out, y, ARM_LENGTH), axis: along, radius: BAR_RADIUS, length: rect.width * BAR_WIDTH_SHARE },
    { center: pointAtSlot(slot, out, y, ARM_LENGTH / 2), axis: out, radius: ARM_RADIUS, length: ARM_LENGTH },
    { center: pointAtSlot(slot, out, y, PLATE_THICKNESS / 2), axis: out, radius: PLATE_RADIUS, length: PLATE_THICKNESS },
  ];
}

/**
 * The glowing strip set into the underside of a picture light's bar.
 * @param {import("./floor-plan.js").Slot} slot Painting slot (gives the wall position).
 * @param {OuterRect} rect The painting's outer rect.
 * @returns {{center:Point, width:number, height:number, depth:number}} A box turned by
 *   slot.rotationY; `width` runs along the bar.
 */
export function lightStrip(slot, rect) {
  const { out } = slotAxes(slot);
  const height = BAR_RADIUS + STRIP_SHOWN - STRIP_TOP_DROP;
  return {
    center: pointAtSlot(slot, out, fixtureHeight(rect) - STRIP_TOP_DROP - height / 2, ARM_LENGTH),
    width: rect.width * BAR_WIDTH_SHARE * STRIP_LENGTH_SHARE,
    height,
    depth: STRIP_DEPTH,
  };
}

/**
 * The light on the wall around a painting: it falls from the fixture's axis to the lower third of
 * the frame. It never reaches above the fixture, below the chair rail or a neighbour's fan.
 * @param {import("./floor-plan.js").Slot} slot Painting slot (gives the wall position).
 * @param {OuterRect} rect The painting's outer rect.
 * @returns {{center:Point, width:number, height:number}} A rectangle facing along slot.rotationY.
 */
export function lightFan(slot, rect) {
  const { out } = slotAxes(slot);
  const top = Math.min(FAN_TOP_LIMIT, fixtureHeight(rect));
  const end = rect.centerY - rect.height / 2 + rect.height * FAN_END_SHARE;
  const bottom = Math.max(FAN_BOTTOM_LIMIT, Math.min(end, top - FAN_MIN_HEIGHT));
  return {
    center: pointAtSlot(slot, out, (top + bottom) / 2, FAN_WALL_OFFSET),
    width: Math.min(FAN_MAX_WIDTH, rect.width + 2 * FAN_SIDE_REACH),
    height: top - bottom,
  };
}

/** A rectangle of light just in front of the frame, reaching `height` down from its top edge. */
function lightOnFrame(slot, rect, height) {
  const { out } = slotAxes(slot);
  const y = rect.centerY + rect.height / 2 - height / 2;
  return {
    center: pointAtSlot(slot, out, y, SLOT_WALL_OFFSET + rect.depth + FRAME_CLEARANCE),
    width: rect.width,
    height,
  };
}

/**
 * The faint light on the top third of a painting and its frame, just in front of the frame.
 * @param {import("./floor-plan.js").Slot} slot Painting slot (gives the wall position).
 * @param {OuterRect} rect The painting's outer rect.
 * @returns {{center:Point, width:number, height:number}} A rectangle facing along slot.rotationY.
 */
export function canvasWash(slot, rect) {
  return lightOnFrame(slot, rect, rect.height * WASH_SHARE);
}

/**
 * The bright catch on the frame's top molding. It ends where the molding does, so the mat and the
 * artwork keep their colours.
 * @param {import("./floor-plan.js").Slot} slot Painting slot (gives the wall position).
 * @param {OuterRect} rect The painting's outer rect.
 * @returns {{center:Point, width:number, height:number}} A rectangle facing along slot.rotationY.
 */
export function frameCatch(slot, rect) {
  return lightOnFrame(slot, rect, rect.frameWidth);
}

/** 0 up to `from`, 1 from `to` on, with a smooth S-curve between. */
function smoothstep(from, to, value) {
  const t = Math.min(1, Math.max(0, (value - from) / (to - from)));
  return t * t * (3 - 2 * t);
}

/**
 * Shape of the fan: as wide as the bar at the fixture, spreading to the full width below it.
 * @param {number} across Position across the fan, -1 (left edge) to 1 (right edge).
 * @param {number} down Position down the fan, 0 (fixture) to 1 (bottom edge).
 * @returns {number} Strength from 0 to 1; 0 on every edge.
 */
export function fanStrength(across, down) {
  const halfWidth = BAR_WIDTH_SHARE + (1 - BAR_WIDTH_SHARE) * smoothstep(0, 0.35, down);
  const sides = 1 - smoothstep(0.7 * halfWidth, halfWidth, Math.abs(across));
  return sides * smoothstep(0, 0.12, down) * (1 - smoothstep(0.12, 1, down));
}

/**
 * Shape of the wash: strongest just under the top of the frame, fading downward and to the sides.
 * @param {number} across Position across the wash, -1 (left edge) to 1 (right edge).
 * @param {number} down Position down the wash, 0 (top of the frame) to 1 (bottom edge).
 * @returns {number} Strength from 0 to 1; 0 on every edge.
 */
export function washStrength(across, down) {
  const sides = 1 - smoothstep(0.7, 1, Math.abs(across));
  return sides * smoothstep(0, 0.1, down) * (1 - smoothstep(0.1, 1, down));
}

/**
 * Shape of the catch: brightest near the middle of the frame's top edge, fading softly all around.
 * @param {number} across Position across the catch, -1 (left edge) to 1 (right edge).
 * @param {number} down Position down the molding, 0 (top of the frame) to 1 (its inner edge).
 * @returns {number} Strength from 0 to 1; 0 on every edge.
 */
export function catchStrength(across, down) {
  const sides = 1 - smoothstep(0.4, 1, Math.abs(across));
  return sides * smoothstep(0, 0.3, down) * (1 - smoothstep(0.3, 1, down));
}
