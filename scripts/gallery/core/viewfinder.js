// Camera mode (SPEC-17, ADR-016): the square window of the waist-level viewfinder, how to capture
// exactly that square, and the zoom range. Pure.

/** The window's side as a share of the viewport height. */
export const WINDOW_SHARE = 0.7;
/** It never gets closer than this to the viewport's sides. */
const SIDE_MARGIN = 0.05;
/** Saved photos are at least this many pixels per side. */
export const MIN_PHOTO_SIZE = 1600;
/** Highest pixel ratio used for the one capture frame. */
export const MAX_CAPTURE_PIXEL_RATIO = 3;
/** Zoom range (vertical field of view, degrees). */
export const FOV_MIN = 30;
export const FOV_MAX = 70;
/** Degrees of field of view per wheel pixel. */
const ZOOM_PER_PIXEL = 0.02;

/**
 * The square viewfinder window, centred in the viewport (CSS pixels).
 * @param {{width:number, height:number}} viewport
 * @returns {{left:number, top:number, size:number}}
 */
export function squareWindow({ width, height }) {
  const size = Math.round(Math.min(height * WINDOW_SHARE, width * (1 - 2 * SIDE_MARGIN)));
  return { left: Math.round((width - size) / 2), top: Math.round((height - size) / 2), size };
}

/**
 * Pixel ratio for the capture frame, so the square comes out at least MIN_PHOTO_SIZE pixels.
 * @param {number} windowSize The window's side in CSS pixels.
 * @param {number} pixelRatio The renderer's current pixel ratio.
 * @returns {number} Never below `pixelRatio`, never above MAX_CAPTURE_PIXEL_RATIO (unless already above).
 */
export function capturePixelRatio(windowSize, pixelRatio) {
  if (windowSize <= 0) return pixelRatio;
  const needed = MIN_PHOTO_SIZE / windowSize;
  return Math.max(pixelRatio, Math.min(needed, MAX_CAPTURE_PIXEL_RATIO));
}

/**
 * The square in drawing-buffer pixels at a pixel ratio.
 * @param {{left:number, top:number, size:number}} frame CSS pixels.
 * @param {number} pixelRatio
 * @returns {{x:number, y:number, size:number}} From the top-left corner of the canvas.
 */
export function captureRect(frame, pixelRatio) {
  return {
    x: Math.round(frame.left * pixelRatio),
    y: Math.round(frame.top * pixelRatio),
    size: Math.round(frame.size * pixelRatio),
  };
}

/**
 * The field of view after a wheel turn; scrolling up zooms in.
 * @param {number} fov Current field of view (degrees).
 * @param {number} deltaY WheelEvent.deltaY in pixels.
 * @returns {number} Clamped to [FOV_MIN, FOV_MAX].
 */
export function zoomFov(fov, deltaY) {
  return Math.min(FOV_MAX, Math.max(FOV_MIN, fov + deltaY * ZOOM_PER_PIXEL));
}
