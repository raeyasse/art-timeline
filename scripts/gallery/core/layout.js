// Painting sizing. Room geometry and slot positions are in floor-plan.js.

const MIN_ASPECT = 0.3;
const MAX_ASPECT = 3;

/**
 * Painting size that fits inside a slot while keeping its aspect ratio.
 * @param {number} aspect Image width / height; clamped to [0.3, 3]; NaN, ±∞, 0 or negative → 1.
 * @param {{maxWidth:number, maxHeight:number}} slot Slot limits in meters.
 * @returns {{width:number, height:number}} Size in meters, ≤ the slot's limits.
 */
export function fitInSlot(aspect, slot) {
  const valid = Number.isFinite(aspect) && aspect > 0 ? aspect : 1;
  const a = Math.min(MAX_ASPECT, Math.max(MIN_ASPECT, valid));
  const width = Math.min(slot.maxWidth, slot.maxHeight * a);
  return { width, height: width / a };
}
