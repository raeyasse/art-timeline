// Camera poses for zooming into a painting (SPEC-03), composed with its reading card (SPEC-10).
// Pure: numbers/objects in and out.
// A pose is { position:{x,y,z}, lookAt:{x,y,z} } in meters. Screen rects are CSS pixels.

const DEFAULT_ZOOM_DISTANCE = 1.2;
/** Visible size relative to the frame, so it doesn't touch the screen edges. */
const FIT_MARGIN = 1.08;
const NEAR = 0.1;

/** Space around the composed group, and between painting and card. */
const MARGIN = 24;
const CARD_GAP = 32;
/** Beside the painting the card is this share of the window's width, within limits. */
const CARD_WIDTH_SHARE = 0.2;
const CARD_MIN_WIDTH = 260;
const CARD_MAX_WIDTH = 360;
/** Height of the card's center as a share of the window's: slightly above the middle. */
const CARD_CENTER_SHARE = 0.48;
/** Below the painting the card is a wide strip, clear of the Exit button in the corner. */
const STRIP_HEIGHT_SHARE = 0.28;
const STRIP_MIN_HEIGHT = 180;
const STRIP_MAX_HEIGHT = 260;
const STRIP_MAX_WIDTH = 620;
const STRIP_SIDE_RESERVE = 120;
/** The card goes below when the painting beside it would be smaller than this share of its full size. */
const MIN_BESIDE_SHARE = 0.75;
/** Smallest painting scale, as a share of full size, for windows too small for any composition. */
const MIN_SCALE_SHARE = 0.1;

/** @typedef {{x:number,y:number,z:number}} Point */
/** @typedef {{position:Point, lookAt:Point}} Pose */
/** @typedef {{left:number, top:number, width:number, height:number}} ScreenRect */

/** Clamp t to [0, 1]; NaN becomes 0. */
function clamp01(t) {
  if (!(t > 0)) return 0;
  return t > 1 ? 1 : t;
}

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

/**
 * Smoothstep ease-in-out: monotonic, 0 → 0, 1 → 1.
 * @param {number} t Clamped to [0, 1]; NaN becomes 0.
 * @returns {number} Eased value.
 */
export function easeInOut(t) {
  const k = clamp01(t);
  return k * k * (3 - 2 * k);
}

/** The equivalent target yaw within half a turn of the current heading. */
export function nearestYaw(fromYaw, yaw) {
  const fullTurn = Math.PI * 2;
  return yaw - Math.round((yaw - fromYaw) / fullTurn) * fullTurn;
}

/** Half the view height at 1 m. */
function halfTangent(fovDegrees) {
  return Math.tan((fovDegrees * Math.PI) / 360);
}

function lerpPoint(a, b, k) {
  return { x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k, z: a.z + (b.z - a.z) * k };
}

/**
 * Camera pose that faces a painting from `distance` meters in front of it, along the
 * painting's wall normal, at the painting's height.
 * @param {{x:number,y:number,z:number,rotationY:number}} slot Painting slot from hangingSlots();
 *   the normal is (sin rotationY, 0, cos rotationY).
 * @param {number} [distance=1.2] Distance from the painting in meters.
 * @returns {Pose} Camera position and the point it looks at (the painting center).
 */
export function zoomTarget(slot, distance = DEFAULT_ZOOM_DISTANCE) {
  const nx = Math.sin(slot.rotationY);
  const nz = Math.cos(slot.rotationY);
  return {
    position: { x: slot.x + nx * distance, y: slot.y, z: slot.z + nz * distance },
    lookAt: { x: slot.x, y: slot.y, z: slot.z },
  };
}

/**
 * Distance from a painting's slot at which its whole outer frame is in view, never closer than 1.2 m.
 * @param {{outerWidth:number, outerHeight:number, depth:number}} [placement] The painting's final layout.
 * @param {number} fovDegrees Camera vertical field of view.
 * @param {number} aspect Viewport width / height.
 * @returns {number} Meters.
 */
export function fitDistance(placement, fovDegrees, aspect) {
  if (!placement) return DEFAULT_ZOOM_DISTANCE;
  const { outerWidth, outerHeight, depth } = placement;
  const halfTan = halfTangent(fovDegrees);
  const halfSize = Math.max(outerHeight, outerWidth / aspect) / 2;
  const distance = depth + (halfSize * FIT_MARGIN) / halfTan;
  return Number.isFinite(distance) ? Math.max(DEFAULT_ZOOM_DISTANCE, distance) : DEFAULT_ZOOM_DISTANCE;
}

/**
 * Eased interpolation between two poses.
 * @param {Pose} from Pose at t = 0.
 * @param {Pose} to Pose at t = 1.
 * @param {number} t Progress; clamped to [0, 1], NaN treated as 0.
 * @returns {Pose} New pose; inputs are not mutated. Exactly `from` at t ≤ 0 and `to` at t ≥ 1.
 */
export function lerpPose(from, to, t) {
  const clamped = clamp01(t);
  if (clamped === 0) return { position: { ...from.position }, lookAt: { ...from.lookAt } };
  if (clamped === 1) return { position: { ...to.position }, lookAt: { ...to.lookAt } };
  const k = easeInOut(clamped);
  return { position: lerpPoint(from.position, to.position, k), lookAt: lerpPoint(from.lookAt, to.lookAt, k) };
}

/** Card beside the painting. Scales are pixels per meter at the frame's front face. */
function besidePlan({ outerWidth }, fullScale, { width, height }) {
  const room = width - 2 * MARGIN - CARD_GAP;
  const cardMin = clamp(width * CARD_WIDTH_SHARE, CARD_MIN_WIDTH, CARD_MAX_WIDTH);
  const cardWidth = clamp(room - fullScale * outerWidth, cardMin, CARD_MAX_WIDTH);
  const scale = Math.min(fullScale, (room - cardWidth) / outerWidth);
  const groupLeft = (width - scale * outerWidth - CARD_GAP - cardWidth) / 2;
  return { mode: "beside", scale, cardWidth, centerX: groupLeft + (scale * outerWidth) / 2, centerY: height / 2 };
}

/** Card below the painting. */
function belowPlan({ outerWidth, outerHeight }, fullScale, { width, height }) {
  const cardHeight = clamp(height * STRIP_HEIGHT_SHARE, STRIP_MIN_HEIGHT, STRIP_MAX_HEIGHT);
  const cardWidth = clamp(width - 2 * STRIP_SIDE_RESERVE, CARD_MIN_WIDTH, STRIP_MAX_WIDTH);
  const room = height - 2 * MARGIN - CARD_GAP - cardHeight;
  const scale = Math.min(fullScale, (width - 2 * MARGIN) / outerWidth, room / outerHeight);
  return { mode: "below", scale, cardWidth, cardHeight, centerX: width / 2, centerY: MARGIN + room / 2 };
}

/** Bounds of a frame on screen: its front face, and its back face, which parallax moves toward the middle. */
function frameScreenRect({ outerWidth, outerHeight, depth }, plan, distance, { width, height }) {
  const span = (center, size, middle) => {
    const shrink = (distance - depth) / distance;
    const edges = [center - size / 2 - middle, center + size / 2 - middle];
    const all = [...edges, ...edges.map((edge) => edge * shrink)];
    return { start: middle + Math.min(...all), length: Math.max(...all) - Math.min(...all) };
  };
  const x = span(plan.centerX, plan.scale * outerWidth, width / 2);
  const y = span(plan.centerY, plan.scale * outerHeight, height / 2);
  return { left: x.start, top: y.start, width: x.length, height: y.length };
}

/** Area for the card next to the painting's screen rect. */
function cardArea(plan, painting, { width, height }) {
  if (plan.mode === "below") {
    const top = painting.top + painting.height + CARD_GAP;
    return {
      left: (width - plan.cardWidth) / 2, top, width: plan.cardWidth, height: Math.min(plan.cardHeight, height - MARGIN - top),
    };
  }
  const left = painting.left + painting.width + CARD_GAP;
  return {
    left, top: MARGIN, width: Math.min(plan.cardWidth, width - MARGIN - left), height: 2 * (height * CARD_CENTER_SHARE - MARGIN),
  };
}

/**
 * Zoom framing that leaves free space for the reading card. The card goes to the right of the
 * painting, or below it when the window is so narrow that the painting beside it would shrink to
 * less than 75% of the size fitDistance() gives and it can be larger above the card. The camera
 * looks straight at the wall, so the painting stays a rectangle.
 * @param {object} options
 * @param {{x:number,y:number,z:number,rotationY:number}} options.slot The painting's slot.
 * @param {{outerWidth:number, outerHeight:number, depth:number}} options.placement Its final layout.
 * @param {number} options.fov Camera vertical field of view in degrees.
 * @param {{width:number, height:number}} options.viewport Window size in pixels, both > 0.
 * @returns {{mode:"beside"|"below", pose:Pose, painting:ScreenRect, card:ScreenRect}} `painting` is
 *   the frame's rect on screen; `card` is the area the card may use (it centers in it when beside).
 */
export function composeZoom({ slot, placement, fov, viewport }) {
  const focal = viewport.height / 2 / halfTangent(fov);
  const fullDistance = fitDistance(placement, fov, viewport.width / viewport.height);
  const fullScale = focal / (fullDistance - placement.depth);
  const beside = besidePlan(placement, fullScale, viewport);
  const below = belowPlan(placement, fullScale, viewport);
  const isTight = beside.scale < fullScale * MIN_BESIDE_SHARE;
  const plan = isTight && below.scale > beside.scale ? below : beside;
  plan.scale = Math.max(plan.scale, fullScale * MIN_SCALE_SHARE);

  const distance = placement.depth + focal / plan.scale;
  const along = (viewport.width / 2 - plan.centerX) / plan.scale;
  const pose = zoomTarget({
    x: slot.x + along * Math.cos(slot.rotationY),
    y: slot.y + (plan.centerY - viewport.height / 2) / plan.scale,
    z: slot.z - along * Math.sin(slot.rotationY),
    rotationY: slot.rotationY,
  }, distance);
  const painting = frameScreenRect(placement, plan, distance, viewport);
  return { mode: plan.mode, pose, painting, card: cardArea(plan, painting, viewport) };
}

/**
 * Bounds of world points on screen, for a level-headed camera (no roll).
 * @param {Point[]} points World points.
 * @param {Pose} pose Camera pose; must not look straight up or down.
 * @param {number} fovDegrees Camera vertical field of view.
 * @param {{width:number, height:number}} viewport Window size in pixels.
 * @returns {ScreenRect|null} Pixels from the top left; null when a point is behind the camera.
 */
export function projectRect(points, { position, lookAt }, fovDegrees, { width, height }) {
  const dx = lookAt.x - position.x;
  const dy = lookAt.y - position.y;
  const dz = lookAt.z - position.z;
  const flat = Math.hypot(dx, dz);
  const length = Math.hypot(flat, dy);
  const [sinYaw, cosYaw] = [dx / flat, dz / flat];
  const [sinPitch, cosPitch] = [dy / length, flat / length];
  const focal = height / 2 / halfTangent(fovDegrees);
  let [minX, minY, maxX, maxY] = [Infinity, Infinity, -Infinity, -Infinity];
  for (const point of points) {
    const px = point.x - position.x;
    const py = point.y - position.y;
    const pz = point.z - position.z;
    const ahead = px * sinYaw + pz * cosYaw;
    const depth = ahead * cosPitch + py * sinPitch;
    if (!(depth > NEAR)) return null;
    const x = width / 2 + (focal * (pz * sinYaw - px * cosYaw)) / depth;
    const y = height / 2 - (focal * (py * cosPitch - ahead * sinPitch)) / depth;
    minX = Math.min(minX, x);
    maxX = Math.max(maxX, x);
    minY = Math.min(minY, y);
    maxY = Math.max(maxY, y);
  }
  return { left: minX, top: minY, width: maxX - minX, height: maxY - minY };
}
