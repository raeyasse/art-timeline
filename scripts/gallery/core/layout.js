// Painting sizing. Room geometry and slot positions are in floor-plan.js.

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
