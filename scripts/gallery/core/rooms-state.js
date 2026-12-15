// Frame timing for the gallery shell. Room lookup is in floor-plan.js.

const DEFAULT_MAX_DT = 0.1;

/**
 * Frame time safe for integration: long frames (tab switch, stall) are capped.
 * @param {number} dt Frame time in seconds.
 * @param {number} [max=0.1] Largest allowed frame time in seconds.
 * @returns {number} dt limited to [0, max]; 0 when dt is negative or not finite.
 */
export function clampDt(dt, max = DEFAULT_MAX_DT) {
  if (!Number.isFinite(dt) || dt < 0) return 0;
  return Math.min(dt, max);
}
