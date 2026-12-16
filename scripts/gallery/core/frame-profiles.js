// Picture-frame cross-sections, frame sizing, wall placement and the mitered sweep (SPEC-08c).
// Pure data and maths: shell/frames.js turns the sweep into a Three.js geometry.
// Units are meters. A profile point is [u, z]: u runs outward from the frame's inner edge,
// z runs out of the wall (0 = the back of the frame).

const GILT_ORNATE = "gilt-ornate";
const GILT_CLASSIC = "gilt-classic";
const SLIM = "slim";

/** Lowest allowed outer frame edge, clear of the wainscot (chair rail top is 0.78 m, SPEC-09c). */
export const MIN_OUTER_BOTTOM = 1.0;
/** Highest allowed outer frame edge (picture rail is 3.55 m, SPEC-08a). */
export const MAX_OUTER_TOP = 3.45;
/** Height available to a framed painting. */
export const HANGING_BAND = MAX_OUTER_TOP - MIN_OUTER_BOTTOM;

const REFERENCE_SHORT_SIDE = 0.4;
const REFERENCE_LONG_SIDE = 2.0;
const MIN_SCALE = 0.7;
const MAX_SCALE = 1.3;
const MAT_MIN_BORDER = 0.06;
const MAT_MAX_BORDER = 0.1;
const WIDEST_PICTURE = 2.0;
const SHRINK_STEPS = 12;
const SHRINK_MARGIN = 0.98;
const SMOOTH_DOT = Math.cos((35 * Math.PI) / 180);
const BACK_EPSILON = 1e-9;
const FIT_EPSILON = 1e-9;
const PROFILES_MAX_WIDTH = 0.14;
const WORKS_ON_PAPER = new Set(["print", "drawing and watercolor", "photograph", "book"]);

/** Widest outer frame: a 2.0 m picture with the widest mat and frame (SPEC-08c), so wall glows never touch. */
export const MAX_OUTER_WIDTH = WIDEST_PICTURE + 2 * (MAT_MAX_BORDER + PROFILES_MAX_WIDTH * MAX_SCALE);

/** Drop shadow behind each frame (SPEC-09c). `spread` and `feather` are shares of the shorter outer side. */
export const SHADOW = Object.freeze({ spread: 0.06, feather: 0.12, drop: 0.025, wallOffset: 0.01, opacity: 0.25 });

/**
 * @typedef {object} FrameProfile
 * @property {number} width  Face width in meters (largest u).
 * @property {number} depth  Depth in meters (largest z).
 * @property {ReadonlyArray<ReadonlyArray<number>>} points Closed counter-clockwise outline [u, z] (first point not repeated).
 */

const PROFILES = Object.freeze({
  [GILT_ORNATE]: Object.freeze({
    width: PROFILES_MAX_WIDTH,
    depth: 0.07,
    points: [
      [0, 0], [0.14, 0], [0.14, 0.04], [0.125, 0.05], [0.112, 0.05], [0.108, 0.036],
      [0.098, 0.028], [0.086, 0.022], [0.074, 0.02], [0.064, 0.026], [0.056, 0.038],
      [0.05, 0.056], [0.044, 0.068], [0.036, 0.07], [0.028, 0.066], [0.022, 0.054],
      [0.018, 0.044], [0.01, 0.046], [0.006, 0.056], [0, 0.056],
    ],
  }),
  [GILT_CLASSIC]: Object.freeze({
    width: 0.09,
    depth: 0.045,
    points: [
      [0, 0], [0.09, 0], [0.09, 0.03], [0.082, 0.036], [0.06, 0.036], [0.058, 0.026],
      [0.044, 0.026], [0.04, 0.034], [0.034, 0.042], [0.028, 0.045], [0.022, 0.042],
      [0.017, 0.034], [0.014, 0.028], [0.008, 0.03], [0.004, 0.04], [0, 0.04],
    ],
  }),
  [SLIM]: Object.freeze({
    width: 0.05,
    depth: 0.03,
    points: [
      [0, 0], [0.05, 0], [0.05, 0.014], [0.046, 0.022], [0.038, 0.028], [0.028, 0.03],
      [0.018, 0.028], [0.01, 0.024], [0.004, 0.026], [0, 0.026],
    ],
  }),
});

/**
 * Base cross-section of a frame style.
 * @param {string} style One of "gilt-ornate", "gilt-classic", "slim".
 * @returns {Readonly<FrameProfile>} The profile.
 * @throws {RangeError} If the style is unknown.
 */
export function frameProfile(style) {
  const profile = PROFILES[style];
  if (!profile) throw new RangeError(`Unknown frame style: ${String(style)}`);
  return profile;
}

/** @param {number} value @param {number} min @param {number} max @returns {number} */
function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

/** 0 for the smallest pictures up to 1 for the largest, from the longer side. */
function sizeFraction(pictureWidth, pictureHeight) {
  const longSide = Math.max(pictureWidth, pictureHeight);
  return clamp((longSide - REFERENCE_SHORT_SIDE) / (REFERENCE_LONG_SIDE - REFERENCE_SHORT_SIDE), 0, 1);
}

/**
 * Factor applied to a style's base frame width for a picture: 0.7 for small pictures up to 1.3 for large ones.
 * @param {number} pictureWidth Picture width in meters.
 * @param {number} pictureHeight Picture height in meters.
 * @returns {number} Scale in [0.7, 1.3].
 */
export function frameScale(pictureWidth, pictureHeight) {
  return MIN_SCALE + (MAX_SCALE - MIN_SCALE) * sizeFraction(pictureWidth, pictureHeight);
}

/**
 * The style's profile scaled uniformly (width and depth).
 * @param {string} style Frame style.
 * @param {number} scale Scale factor (see frameScale).
 * @returns {FrameProfile} A new profile.
 */
export function scaledProfile(style, scale) {
  const base = frameProfile(style);
  return {
    width: base.width * scale,
    depth: base.depth * scale,
    points: base.points.map(([u, z]) => [u * scale, z * scale]),
  };
}

/**
 * Cream mat border for a picture on paper: 0.06 m for small pictures up to 0.10 m for large ones.
 * @param {number} pictureWidth Picture width in meters.
 * @param {number} pictureHeight Picture height in meters.
 * @returns {number} Border in meters.
 */
export function matBorderFor(pictureWidth, pictureHeight) {
  return MAT_MIN_BORDER + (MAT_MAX_BORDER - MAT_MIN_BORDER) * sizeFraction(pictureWidth, pictureHeight);
}

/**
 * Whether an AIC artwork type is a work on paper that gets a mat.
 * @param {string|null|undefined} artworkTypeTitle AIC `artwork_type_title`.
 * @returns {boolean} True for Print, Drawing and Watercolor, Photograph and Book (case-insensitive).
 */
export function needsMat(artworkTypeTitle) {
  if (typeof artworkTypeTitle !== "string") return false;
  return WORKS_ON_PAPER.has(artworkTypeTitle.trim().toLowerCase());
}

/**
 * Vertical placement of a frame's center so its outer edge stays between MIN_OUTER_BOTTOM and MAX_OUTER_TOP.
 * The center moves only as far as needed from the preferred height.
 * @param {number} outerHeight Outer frame height in meters.
 * @param {number} preferredY Preferred center height (the slot's).
 * @returns {{centerY:number, fits:boolean}} `fits` is false when no center satisfies both limits (centerY is then the middle of the band).
 */
export function hangCenterY(outerHeight, preferredY) {
  const lowest = MIN_OUTER_BOTTOM + outerHeight / 2;
  const highest = MAX_OUTER_TOP - outerHeight / 2;
  if (lowest > highest) return { centerY: (MIN_OUTER_BOTTOM + MAX_OUTER_TOP) / 2, fits: false };
  return { centerY: clamp(preferredY, lowest, highest), fits: true };
}

/**
 * @typedef {object} PaintingLayout
 * @property {string} style Frame style.
 * @property {number} pictureWidth Final picture width (shrunk only if it cannot fit the wall band).
 * @property {number} pictureHeight Final picture height.
 * @property {number} matBorder Mat border, 0 when there is no mat.
 * @property {number} frameScale Factor applied to the style's profile.
 * @property {number} frameWidth Frame face width.
 * @property {number} depth Frame depth out of the wall.
 * @property {number} outerWidth Outer width: picture + mat + frame.
 * @property {number} outerHeight Outer height.
 * @property {number} centerY Height of the painting's center above the floor.
 * @property {number} bottom Height of the outer bottom edge.
 * @property {number} top Height of the outer top edge.
 */

function measure(style, hasMat, pictureWidth, pictureHeight) {
  const scale = frameScale(pictureWidth, pictureHeight);
  const matBorder = hasMat ? matBorderFor(pictureWidth, pictureHeight) : 0;
  const frameWidth = frameProfile(style).width * scale;
  const extra = 2 * (matBorder + frameWidth);
  return { scale, matBorder, frameWidth, outerWidth: pictureWidth + extra, outerHeight: pictureHeight + extra };
}

/**
 * Final size and height of a framed painting. The fitted picture size is kept; the center is raised
 * (or lowered) from `preferredY` only as much as needed to keep the outer edge in the wall band.
 * The picture shrinks only when the band is too small or the frame would pass MAX_OUTER_WIDTH.
 * @param {object} options
 * @param {string} options.style Frame style.
 * @param {boolean} options.hasMat True for works on paper.
 * @param {number} options.pictureWidth Fitted picture width in meters.
 * @param {number} options.pictureHeight Fitted picture height in meters.
 * @param {number} options.preferredY Slot center height in meters.
 * @returns {PaintingLayout} The layout.
 */
export function paintingLayout({ style, hasMat, pictureWidth, pictureHeight, preferredY }) {
  const tooBig = ({ outerWidth, outerHeight }) =>
    outerHeight > HANGING_BAND + FIT_EPSILON || outerWidth > MAX_OUTER_WIDTH + FIT_EPSILON;
  let width = pictureWidth;
  let height = pictureHeight;
  let sizes = measure(style, hasMat, width, height);
  for (let step = 0; step < SHRINK_STEPS && tooBig(sizes); step += 1) {
    const factor = Math.min(HANGING_BAND / sizes.outerHeight, MAX_OUTER_WIDTH / sizes.outerWidth) * SHRINK_MARGIN;
    width *= factor;
    height *= factor;
    sizes = measure(style, hasMat, width, height);
  }
  const { centerY } = hangCenterY(sizes.outerHeight, preferredY);
  return {
    style,
    pictureWidth: width,
    pictureHeight: height,
    matBorder: sizes.matBorder,
    frameScale: sizes.scale,
    frameWidth: sizes.frameWidth,
    depth: frameProfile(style).depth * sizes.scale,
    outerWidth: sizes.outerWidth,
    outerHeight: sizes.outerHeight,
    centerY,
    bottom: centerY - sizes.outerHeight / 2,
    top: centerY + sizes.outerHeight / 2,
  };
}

/**
 * Size and center height of the soft shadow behind a painting: a little larger than its outer
 * frame and shifted down, as the light comes from the fixture above.
 * @param {{outerWidth:number, outerHeight:number, centerY:number}} layout The painting's final layout.
 * @returns {{width:number, height:number, centerY:number}} Meters.
 */
export function shadowRect({ outerWidth, outerHeight, centerY }) {
  const spread = SHADOW.spread * Math.min(outerWidth, outerHeight);
  return { width: outerWidth + 2 * spread, height: outerHeight + 2 * spread, centerY: centerY - SHADOW.drop };
}

/** Unit outward normal [nu, nz] of the profile edge a → b (counter-clockwise outline), or null if it has no length. */
function edgeNormal(a, b) {
  const du = b[0] - a[0];
  const dz = b[1] - a[1];
  const length = Math.hypot(du, dz);
  return length < BACK_EPSILON ? null : [dz / length, -du / length];
}

/** Normal at the end of an edge: averaged with its neighbour's when the turn is gentle, else the edge's own. */
function endNormal(own, neighbour) {
  if (!neighbour || own[0] * neighbour[0] + own[1] * neighbour[1] < SMOOTH_DOT) return own;
  const nu = own[0] + neighbour[0];
  const nz = own[1] + neighbour[1];
  const length = Math.hypot(nu, nz);
  return [nu / length, nz / length];
}

/** Corner positions [x, y] of the profile ring at offset u, per side, ordered along the side. */
function sideCorners(hx, hy) {
  return [
    { a: [-hx, hy], b: [hx, hy], out: [0, 1] },
    { a: [hx, hy], b: [hx, -hy], out: [1, 0] },
    { a: [hx, -hy], b: [-hx, -hy], out: [0, -1] },
    { a: [-hx, -hy], b: [-hx, hy], out: [-1, 0] },
  ];
}

/**
 * Sweep a profile around a rectangle: four sides that share their corner rings, so the corners are
 * exact 45° miters. The hidden back face is left out. Triangles face along their vertex normals.
 * @param {FrameProfile} profile Cross-section, e.g. from scaledProfile().
 * @param {number} innerHalfWidth Half the width of the opening the frame surrounds (picture + mat).
 * @param {number} innerHalfHeight Half the height of that opening.
 * @returns {{positions:number[], normals:number[], indices:number[]}} Indexed triangles; z = 0 is the back plane.
 */
export function sweepFrame(profile, innerHalfWidth, innerHalfHeight) {
  const points = profile.points;
  const count = points.length;
  const normals2d = points.map((p, i) => edgeNormal(p, points[(i + 1) % count]));
  const positions = [];
  const normals = [];
  const indices = [];
  for (let i = 0; i < count; i += 1) {
    const own = normals2d[i];
    if (!own) continue;
    const from = points[i];
    const to = points[(i + 1) % count];
    if (from[1] < BACK_EPSILON && to[1] < BACK_EPSILON) continue;
    const before = normals2d[(i + count - 1) % count];
    const after = normals2d[(i + 1) % count];
    const startNormal = endNormal(own, before);
    const endNormalValue = endNormal(own, after);
    const ringA = sideCorners(innerHalfWidth + from[0], innerHalfHeight + from[0]);
    const ringB = sideCorners(innerHalfWidth + to[0], innerHalfHeight + to[0]);
    for (let side = 0; side < 4; side += 1) {
      addQuad(positions, normals, indices, ringA[side], ringB[side], from[1], to[1], startNormal, endNormalValue);
    }
  }
  return { positions, normals, indices };
}

/** Append one quad between two rings (A at height za, B at zb) and wind it to face its normals. */
function addQuad(positions, normals, indices, sideA, sideB, za, zb, normalA, normalB) {
  const base = positions.length / 3;
  const [ox, oy] = sideA.out;
  const corners = [
    [sideA.a[0], sideA.a[1], za, normalA],
    [sideA.b[0], sideA.b[1], za, normalA],
    [sideB.a[0], sideB.a[1], zb, normalB],
    [sideB.b[0], sideB.b[1], zb, normalB],
  ];
  for (const [x, y, z, n] of corners) {
    positions.push(x, y, z);
    normals.push(n[0] * ox, n[0] * oy, n[1]);
  }
  const mean = [(normalA[0] + normalB[0]) * ox, (normalA[0] + normalB[0]) * oy, normalA[1] + normalB[1]];
  const e1 = [corners[1][0] - corners[0][0], corners[1][1] - corners[0][1], corners[1][2] - corners[0][2]];
  const e2 = [corners[3][0] - corners[0][0], corners[3][1] - corners[0][1], corners[3][2] - corners[0][2]];
  const cross = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]];
  const facing = cross[0] * mean[0] + cross[1] * mean[1] + cross[2] * mean[2] >= 0;
  if (facing) indices.push(base, base + 1, base + 3, base, base + 3, base + 2);
  else indices.push(base, base + 3, base + 1, base, base + 2, base + 3);
}
