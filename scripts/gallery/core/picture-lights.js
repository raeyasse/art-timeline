// Sizes and places the gallery lighting (SPEC-08b, FR-23): the laylight of each room, and the
// brass picture light and wall glow of each painting. Pure numbers in meters, world coordinates;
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

const POOL_WALL_OFFSET = 0.015;
/** How far the glow reaches past each side of the painting. */
const POOL_SIDE_REACH = 0.4;
/** Slots are at least this far apart (2.0 m wide, 0.8 m gaps), so glows never overlap. */
const POOL_MAX_WIDTH = 2.8;
const POOL_MAX_HALF_HEIGHT = 1.2;
const POOL_MIN_HALF_HEIGHT = 0.8;
const POOL_RAIL_CLEARANCE = 0.02;
const POOL_BOTTOM_LIMIT = Math.max(...PROFILES.chairRail.map(({ y }) => y)) + POOL_RAIL_CLEARANCE;
const POOL_TOP_LIMIT = Math.min(...PROFILES.pictureRail.map(({ y }) => y)) - POOL_RAIL_CLEARANCE;

/** @typedef {{x:number, y:number, z:number}} Point */
/** A painting's outer size (with mat and frame) and center height. @typedef {{centerY:number, width:number, height:number}} OuterRect */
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
export function outerRect({ centerY, outerWidth, outerHeight }) {
  return { centerY, width: outerWidth, height: outerHeight };
}

/**
 * The picture light above a painting: a bar held in front of the frame by an arm from the wall.
 * @param {import("./floor-plan.js").Slot} slot Painting slot (gives the wall position).
 * @param {OuterRect} rect The painting's outer rect.
 * @returns {[Cylinder, Cylinder, Cylinder]} Bar, arm and wall plate.
 */
export function pictureLightParts(slot, rect) {
  const { out, along } = slotAxes(slot);
  const y = rect.centerY + rect.height / 2 + FIXTURE_GAP;
  return [
    { center: pointAtSlot(slot, out, y, ARM_LENGTH), axis: along, radius: BAR_RADIUS, length: rect.width * BAR_WIDTH_SHARE },
    { center: pointAtSlot(slot, out, y, ARM_LENGTH / 2), axis: out, radius: ARM_RADIUS, length: ARM_LENGTH },
    { center: pointAtSlot(slot, out, y, PLATE_THICKNESS / 2), axis: out, radius: PLATE_RADIUS, length: PLATE_THICKNESS },
  ];
}

/**
 * The glow on the wall behind a painting, brightest at the top of the frame. It ends between the
 * chair rail and the picture rail, and never reaches a neighbouring painting's glow.
 * @param {import("./floor-plan.js").Slot} slot Painting slot (gives the wall position).
 * @param {OuterRect} rect The painting's outer rect.
 * @returns {{center:Point, width:number, height:number}} A rectangle facing along slot.rotationY.
 */
export function lightPool(slot, rect) {
  const { out } = slotAxes(slot);
  const top = rect.centerY + rect.height / 2;
  const y = Math.min(POOL_TOP_LIMIT - POOL_MIN_HALF_HEIGHT, Math.max(POOL_BOTTOM_LIMIT + POOL_MIN_HALF_HEIGHT, top));
  const halfHeight = Math.min(POOL_MAX_HALF_HEIGHT, POOL_TOP_LIMIT - y, y - POOL_BOTTOM_LIMIT);
  return {
    center: pointAtSlot(slot, out, y, POOL_WALL_OFFSET),
    width: Math.min(POOL_MAX_WIDTH, rect.width + 2 * POOL_SIDE_REACH),
    height: 2 * halfHeight,
  };
}
