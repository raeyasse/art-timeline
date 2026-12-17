// Museum wall labels (SPEC-10, ADR-013): where they hang, how the lifted card moves and how its
// text wraps. Pure: numbers/objects in and out. World units are meters; card rects are CSS pixels.

import { easeInOut } from "./zoom-math.js";

/** How far floor-plan.js hangs slots in front of the wall face (checked by the tests). */
const SLOT_WALL_OFFSET = 0.05;
const ELLIPSIS = "…";
/** Blur of the card's text on the wall, in CSS pixels at the card's full size. */
const MAX_BLUR = 4;

/**
 * The label card. `gap` is its distance from the frame's outer edge; `standoff` is the distance
 * from the wall to its back, so it hangs in front of the shadows (SHADOW.wallOffset).
 */
export const LABEL = Object.freeze({ width: 0.15, height: 0.1, thickness: 0.005, gap: 0.1, standoff: 0.012 });

/** @typedef {{x:number, y:number, z:number}} Point */
/** Center of the card box; `rotationY` is its slot's. @typedef {{center:Point, rotationY:number}} LabelRect */
/** @typedef {{left:number, top:number, width:number, height:number}} ScreenRect */

/** Point offset from `origin` along the wall (to the viewer's right), up, and out of the wall. */
function offsetPoint(origin, rotationY, along, up, out) {
  const sin = Math.sin(rotationY);
  const cos = Math.cos(rotationY);
  return { x: origin.x + along * cos + out * sin, y: origin.y + up, z: origin.z - along * sin + out * cos };
}

/**
 * Where a painting's label hangs: right of the frame, bottoms aligned.
 * @param {{x:number, z:number, rotationY:number}} slot The painting's slot.
 * @param {{outerWidth:number, bottom:number}} placement The painting's final layout.
 * @returns {LabelRect}
 */
export function labelRect(slot, placement) {
  const along = placement.outerWidth / 2 + LABEL.gap + LABEL.width / 2;
  const out = LABEL.standoff + LABEL.thickness / 2 - SLOT_WALL_OFFSET;
  const base = { x: slot.x, y: placement.bottom + LABEL.height / 2, z: slot.z };
  return { center: offsetPoint(base, slot.rotationY, along, 0, out), rotationY: slot.rotationY };
}

/**
 * Corners of a label's front face.
 * @param {LabelRect} rect From labelRect().
 * @returns {[Point, Point, Point, Point]} Bottom left, bottom right, top right, top left.
 */
export function labelCorners({ center, rotationY }) {
  const w = LABEL.width / 2;
  const h = LABEL.height / 2;
  const out = LABEL.thickness / 2;
  return [[-w, -h], [w, -h], [w, h], [-w, h]].map(([along, up]) => offsetPoint(center, rotationY, along, up, out));
}

/**
 * How far the card is lifted: 0 = on the wall, 1 = at rest beside the painting.
 * @param {number} t Time share of the glide; clamped to [0, 1], NaN treated as 0.
 * @param {number} from Progress when the glide started.
 * @param {number} to Progress when it ends.
 * @returns {number} Eased progress.
 */
export function liftProgress(t, from, to) {
  return from + (to - from) * easeInOut(t);
}

function mix(a, b, k) {
  return a * (1 - k) + b * k;
}

/**
 * The card on screen at one moment of the lift. With `fade` (prefers-reduced-motion), or with no
 * label to lift from, it stays at rest and only its opacity changes.
 * @param {object} options
 * @param {ScreenRect|null} options.label The wall label's current screen rect.
 * @param {ScreenRect} options.rest The card's resting rect.
 * @param {number} options.progress From liftProgress().
 * @param {boolean} options.fade True to fade instead of moving.
 * @returns {{rect:ScreenRect, opacity:number}}
 */
export function cardFrame({ label, rest, progress, fade }) {
  if (fade || !label) return { rect: rest, opacity: progress };
  return {
    rect: {
      left: mix(label.left, rest.left, progress),
      top: mix(label.top, rest.top, progress),
      width: mix(label.width, rest.width, progress),
      height: mix(label.height, rest.height, progress),
    },
    opacity: 1,
  };
}

/**
 * How the card's text looks at one moment of the lift. The card changes shape on its way, so its
 * content is stretched back to keep the letters' proportions (what doesn't fit is clipped).
 * @param {object} options
 * @param {ScreenRect} options.rect The card's rect from cardFrame().
 * @param {ScreenRect} options.rest The card's resting rect.
 * @param {number} options.progress From liftProgress().
 * @param {boolean} options.fade True when the card fades instead of moving.
 * @returns {{stretch:number, blur:number}} Vertical scale for the content inside the scaled card,
 *   and its blur in CSS pixels before scaling.
 */
export function cardText({ rect, rest, progress, fade }) {
  if (fade) return { stretch: 1, blur: 0 };
  return { stretch: (rect.width / rest.width) / (rect.height / rest.height), blur: MAX_BLUR * (1 - progress) };
}

/** Shorten `text` until it fits with an ellipsis. */
function ellipsize(text, measure, maxWidth) {
  let kept = text;
  while (kept.length > 0 && measure(kept + ELLIPSIS) > maxWidth) kept = kept.slice(0, -1).trimEnd();
  return kept + ELLIPSIS;
}

/**
 * Break text into lines between words; what doesn't fit is cut with an ellipsis.
 * @param {string} text Plain text.
 * @param {(text:string) => number} measure Width of a piece of text.
 * @param {number} maxWidth Widest line, in the unit of `measure`.
 * @param {number} maxLines Most lines (≥ 1).
 * @returns {string[]} At most `maxLines` lines; empty for blank text.
 */
export function wrapText(text, measure, maxWidth, maxLines) {
  const words = text.split(/\s+/).filter(Boolean);
  const lines = [];
  let line = "";
  for (let i = 0; i < words.length; i += 1) {
    const longer = line ? `${line} ${words[i]}` : words[i];
    if (line && measure(longer) > maxWidth) {
      if (lines.length === maxLines - 1) return [...lines, ellipsize(longer, measure, maxWidth)];
      lines.push(line);
      line = words[i];
    } else {
      line = longer;
    }
    if (measure(line) > maxWidth) return [...lines, ellipsize(line, measure, maxWidth)];
  }
  return line ? [...lines, line] : lines;
}
