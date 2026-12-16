// Painting sizing. Room geometry and slot positions are in floor-plan.js.

import { HANGING_BAND } from "./frame-profiles.js";

/** Works hang larger than life, because the rooms are large. */
const DISPLAY_SCALE = 1.6;
/** Shortest allowed longest picture side, so small works stay readable. */
const MIN_LONG_SIDE = 0.9;
const MAX_PICTURE_WIDTH = 2.0;
const MIN_VARIATION = 0.75;
const MAX_VARIATION = 1;
const CM_PER_M = 100;
const HASH_PRIME = 0x45d9f3b;
const UINT32_RANGE = 2 ** 32;

/**
 * Painting size that fits inside a slot while keeping its aspect ratio.
 * @param {number} aspect Image width / height, never altered; NaN, ±∞, 0 or negative → 1.
 * @param {{maxWidth:number, maxHeight:number}} slot Slot limits in meters.
 * @returns {{width:number, height:number}} Size in meters, ≤ the slot's limits.
 */
export function fitInSlot(aspect, slot) {
  const a = Number.isFinite(aspect) && aspect > 0 ? aspect : 1;
  const width = Math.min(slot.maxWidth, slot.maxHeight * a);
  return { width, height: width / a };
}

/**
 * Deterministic size factor for a work without dimensions.
 * @param {number} id Artwork id.
 * @returns {number} Factor in [0.75, 1], the same for the same id.
 */
export function sizeVariation(id) {
  let hash = Math.imul((id >>> 16) ^ id, HASH_PRIME);
  hash = Math.imul((hash >>> 16) ^ hash, HASH_PRIME);
  const unit = (((hash >>> 16) ^ hash) >>> 0) / UINT32_RANGE;
  return MIN_VARIATION + (MAX_VARIATION - MIN_VARIATION) * unit;
}

/**
 * Picture size on the wall (SPEC-09c): the image gives the shape, the artwork's real size the scale.
 * With dimensions: 1.6 times real size, then scaled as a whole so the longest side is at least
 * 0.9 m, the width at most 2.0 m and the height at most the hanging band (paintingLayout() makes
 * room for the frame).
 * Without: 75-100% of the slot fit, seeded by the artwork id.
 * @param {object} options
 * @param {number} options.aspect Image width / height; unusable values → 1.
 * @param {{maxWidth:number, maxHeight:number}} options.slot Slot limits, used by the fallback.
 * @param {number|null} [options.longSideCm] Real longest side in centimetres.
 * @param {number} options.id Artwork id.
 * @returns {{width:number, height:number}} Size in meters.
 */
export function pictureSize({ aspect, slot, longSideCm, id }) {
  if (!(Number.isFinite(longSideCm) && longSideCm > 0)) {
    const fit = fitInSlot(aspect, slot);
    const factor = sizeVariation(id);
    return { width: fit.width * factor, height: fit.height * factor };
  }
  const a = Number.isFinite(aspect) && aspect > 0 ? aspect : 1;
  const longSide = Math.max(MIN_LONG_SIDE, (longSideCm / CM_PER_M) * DISPLAY_SCALE);
  const wanted = a >= 1 ? longSide : longSide * a;
  const width = Math.min(wanted, MAX_PICTURE_WIDTH, HANGING_BAND * a);
  return { width, height: width / a };
}
