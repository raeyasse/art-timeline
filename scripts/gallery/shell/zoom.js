// Click a painting to zoom in and read its label; Esc/Back returns (SPEC-03, FR-8, FR-9).
// The wall label lifts into a reading card beside the painting and glides back (SPEC-10, FR-30).
// States: idle → zooming-in → zoomed → zooming-out → idle. Poses come from core/zoom-math.js,
// the card's path from core/wall-labels.js.

import {
  BoxGeometry, EdgesGeometry, LineBasicMaterial, LineSegments, Quaternion, Raycaster, Vector2, Vector3,
} from "three";
import { fetchArtworkDetail } from "../core/aic-api.js";
import { benchSeatAt } from "../core/furniture.js";
import { canOpenPainting } from "../core/hud-layout.js";
import { cardFrame, cardText, labelCorners, liftProgress } from "../core/wall-labels.js";
import { composeZoom, lerpPose, projectRect } from "../core/zoom-math.js";
import { createInfoPanel } from "./info-panel.js";

const PICK_DISTANCE = 12;
const SEAT_PICK_DISTANCE = 1.9;
const ZOOM_DURATION = 0.6;
const OUTLINE_COLOR = 0xc8a96a;
const OUTLINE_GROW = 1.01;
const HOVER_CLASS = "is-painting-hover";
const BENCH_HOVER_CLASS = "is-bench-hover";
const ZOOMED_CLASS = "is-zoomed";
const REDUCED_MOTION_QUERY = "(prefers-reduced-motion: reduce)";
const ESCAPE_KEY = "Escape";
const IDLE = "idle";
const ZOOMING_IN = "zooming-in";
const ZOOMED = "zoomed";
const ZOOMING_OUT = "zooming-out";

/** Copy a three.js vector into a plain {x,y,z}. */
function toPoint(vector) {
  return { x: vector.x, y: vector.y, z: vector.z };
}

/**
 * Zoom interaction: center-screen hover, click to zoom, reading card, Esc/Back to return.
 * Back re-locks the pointer (it is a user gesture) so walking resumes right after the tween;
 * Esc cannot re-lock (browsers refuse), so the visitor clicks the canvas to continue.
 * The caller must skip movement while isActive() is true.
 * @param {object} options
 * @param {HTMLElement} options.root The #gallery-root element (gets `is-zoomed`, holds the card).
 * @param {import("three").PerspectiveCamera} options.camera Gallery camera.
 * @param {HTMLCanvasElement} options.canvas Renderer canvas (pointer-lock target).
 * @param {{getPickables:() => import("three").Mesh[], swapTexture:(painting:object) => void,
 *   restoreTexture:(painting:object) => void}} options.paintings Result of createPaintings().
 * @param {ReturnType<typeof import("./wall-labels.js").createWallLabels>} options.wallLabels The wall labels.
 * @param {Map<number, Promise<object>>} options.detailCache Session cache for fetchArtworkDetail.
 * @param {() => void} options.requestLock Requests pointer lock; called from the Back click.
 * @param {() => boolean} options.isPickingBlocked True while the map view or a seat transition owns the camera.
 * @param {ReturnType<typeof import("./seating.js").createSeating>} options.seating Bench interaction.
 * @returns {{update:(dt:number) => void, isActive:() => boolean, openOn:(painting:object) => void, dispose:() => void}}
 */
export function createZoom({
  root, camera, canvas, paintings, wallLabels, detailCache, requestLock, isPickingBlocked, seating,
  orbAction = null,
}) {
  const raycaster = new Raycaster();
  raycaster.far = PICK_DISTANCE;
  const screenCenter = new Vector2(0, 0);
  const hits = [];
  const lookTarget = new Vector3();
  const forward = new Vector3();
  const savedQuaternion = new Quaternion();
  const outlineGeometry = new EdgesGeometry(new BoxGeometry(1, 1, 1));
  const outlineMaterial = new LineBasicMaterial({ color: OUTLINE_COLOR });
  const outline = new LineSegments(outlineGeometry, outlineMaterial);
  outline.visible = false;

  // SPEC-18: the card's orb button acts on the painting being read.
  const panel = createInfoPanel(root, {
    onBack: handleBack,
    orbAction: orbAction && {
      label: () => orbAction.label(active),
      toggle: () => orbAction.toggle(active),
    },
  });

  let state = IDLE;
  let hovered = null;
  let outlinePlacement = null;
  let active = null;
  let savedPose = null;
  let tweenFrom = null;
  let tweenTo = null;
  let elapsed = 0;
  /** Screen corners of the active wall label, or null while it has none. */
  let corners = null;
  /** True when the card only fades: reduced motion, or no label in view to lift from. */
  let isFading = false;
  let lift = 0;
  let liftFrom = 0;
  /** What the framing was composed for; it is composed again when any of these change. */
  const viewport = { width: 0, height: 0 };
  let framedPlacement = null;

  /** Cached camera pose and pickable list length to skip redundant raycasts while standing still. */
  let lastCanPick = false;
  let lastPickableCount = -1;
  let lastCamX = NaN;
  let lastCamY = NaN;
  let lastCamZ = NaN;
  let lastQuatX = NaN;
  let lastQuatY = NaN;
  let lastQuatZ = NaN;
  let lastQuatW = NaN;

  const isLocked = () => document.pointerLockElement === canvas;

  function setHovered(painting) {
    if (painting === hovered) return;
    outline.removeFromParent();
    hovered = painting;
    outlinePlacement = null;
    outline.visible = painting !== null;
    root.classList.toggle(HOVER_CLASS, painting !== null);
    if (painting) painting.group.add(outline);
  }

  /** Keep the shared outline on the hovered frame's outer edge (the frame is resized after its texture loads). */
  function syncOutline() {
    if (hovered.placement === outlinePlacement) return;
    outlinePlacement = hovered.placement;
    const { outerWidth, outerHeight, depth } = outlinePlacement;
    outline.position.set(0, 0, depth / 2);
    outline.scale.set(outerWidth, outerHeight, depth).multiplyScalar(OUTLINE_GROW);
  }

  function pick(pickables) {
    hits.length = 0;
    camera.updateMatrixWorld();
    raycaster.setFromCamera(screenCenter, camera);
    raycaster.intersectObjects(pickables, false, hits);
    return hits[0];
  }

  function seatAt(hit) {
    if (!hit?.object.userData.isBench || hit.distance > SEAT_PICK_DISTANCE || seating.isActive()) return null;
    return benchSeatAt(hit.point, camera.position);
  }

  /** Current camera pose; lookAt is 1 m ahead along the view direction. */
  function currentPose() {
    camera.getWorldDirection(forward);
    return { position: toPoint(camera.position), lookAt: toPoint(forward.add(camera.position)) };
  }

  function startTween(nextState, to) {
    state = nextState;
    tweenFrom = currentPose();
    tweenTo = to;
    elapsed = 0;
  }

  function applyPose(pose) {
    camera.position.set(pose.position.x, pose.position.y, pose.position.z);
    lookTarget.set(pose.lookAt.x, pose.lookAt.y, pose.lookAt.z);
    camera.lookAt(lookTarget);
  }

  /** Compose painting and card for the current window, and give the card its resting place. */
  function composeFraming() {
    viewport.width = window.innerWidth;
    viewport.height = window.innerHeight;
    framedPlacement = active.placement;
    const { slot, placement } = active;
    const framing = composeZoom({ slot, placement, fov: camera.fov, viewport });
    panel.place(framing.card, framing.mode);
    return framing.pose;
  }

  /** Keep the composition right when the window is resized or the painting gets its final size. */
  function refreshFraming() {
    const isCurrent = viewport.width === window.innerWidth && viewport.height === window.innerHeight
      && framedPlacement === active.placement;
    if (isCurrent || window.innerWidth === 0 || window.innerHeight === 0) return;
    tweenTo = composeFraming();
    if (state === ZOOMED) applyPose(tweenTo);
  }

  /** Decide how the card travels between the wall and its resting place, seen from the visitor's pose. */
  function startLift() {
    const rect = wallLabels.getRect(active);
    corners = rect && labelCorners(rect);
    isFading = window.matchMedia(REDUCED_MOTION_QUERY).matches
      || !corners || projectRect(corners, savedPose, camera.fov, viewport) === null;
    liftFrom = lift;
  }

  /** Draw the card at time share t of the glide to `target` (1 = at rest, 0 = on the wall). */
  function moveCard(t, target) {
    lift = liftProgress(t, liftFrom, target);
    const label = isFading ? null : projectRect(corners, currentPose(), camera.fov, viewport);
    const rest = panel.getRest();
    const frame = cardFrame({ label, rest, progress: lift, fade: isFading });
    panel.show(frame, cardText({ rect: frame.rect, rest, progress: lift, fade: isFading }));
  }

  /** Load the details once for both the card and the wall label. */
  function loadText(painting) {
    const { artwork } = painting;
    const detail = Promise.resolve().then(() => fetchArtworkDetail(artwork.id, { cache: detailCache }));
    const { title, artist, date } = artwork;
    panel.open(artwork, detail);
    wallLabels.setText(painting, { title, artist, date });
    detail.then(
      ({ medium, origin }) => wallLabels.setText(painting, { title, artist, date, medium, origin }),
      () => {},
    );
  }

  function zoomIn(painting) {
    setHovered(null);
    active = painting;
    savedPose = currentPose();
    savedQuaternion.copy(camera.quaternion);
    root.classList.add(ZOOMED_CLASS);
    document.exitPointerLock();
    wallLabels.lift(painting);
    loadText(painting);
    startTween(ZOOMING_IN, composeFraming());
    lift = 0;
    startLift();
    moveCard(0, 1);
    paintings.swapTexture(painting);
  }

  /** Send the card back to the wall and tween back to the saved pose (Esc or Back). */
  function zoomOut() {
    if (state !== ZOOMING_IN && state !== ZOOMED) return;
    panel.startClose();
    startLift();
    paintings.restoreTexture(active);
    startTween(ZOOMING_OUT, savedPose);
  }

  /** Back click: re-lock inside the user gesture, then return. */
  function handleBack() {
    if (state !== ZOOMING_IN && state !== ZOOMED) return;
    requestLock();
    zoomOut();
  }

  function finishZoomOut() {
    camera.position.set(savedPose.position.x, savedPose.position.y, savedPose.position.z);
    camera.quaternion.copy(savedQuaternion);
    panel.close();
    wallLabels.land();
    active = null;
    corners = null;
    savedPose = null;
    state = IDLE;
    lastCanPick = false;
    root.classList.remove(ZOOMED_CLASS);
  }

  function stepTween(dt) {
    elapsed += dt;
    const t = elapsed / ZOOM_DURATION;
    if (state === ZOOMING_OUT && t >= 1) {
      finishZoomOut();
      return;
    }
    applyPose(lerpPose(tweenFrom, tweenTo, t));
    moveCard(t, state === ZOOMING_IN ? 1 : 0);
    if (t >= 1) {
      state = ZOOMED;
      panel.settle();
    }
  }

  const handleClick = () => {
    const click = {
      locked: isLocked(), idle: state === IDLE, inMapView: isPickingBlocked(),
      hovering: hovered !== null || root.classList.contains(BENCH_HOVER_CLASS),
    };
    if (!canOpenPainting(click)) return;
    const hit = pick(paintings.getPickables());
    const seat = seatAt(hit);
    if (seat) {
      root.classList.remove(BENCH_HOVER_CLASS);
      setHovered(null);
      lastCanPick = false;
      seating.sit(seat);
      return;
    }
    const painting = hit?.object.userData.painting;
    if (painting) zoomIn(painting);
  };
  const handleKeyDown = (event) => {
    if (event.key !== ESCAPE_KEY || (state !== ZOOMING_IN && state !== ZOOMED)) return;
    event.preventDefault();
    zoomOut();
  };

  canvas.addEventListener("click", handleClick);
  document.addEventListener("keydown", handleKeyDown);

  /**
   * Per-frame work: hover picking while walking, or the zoom tween.
   * @param {number} dt Seconds since the last frame (already clamped).
   */
  function update(dt) {
    if (state === ZOOMING_IN || state === ZOOMED) refreshFraming();
    if (state === ZOOMING_IN || state === ZOOMING_OUT) {
      stepTween(dt);
      return;
    }
    if (state !== IDLE) return;
    const canPick = isLocked() && !isPickingBlocked();
    if (!canPick) {
      lastCanPick = false;
      setHovered(null);
      root.classList.remove(BENCH_HOVER_CLASS);
      return;
    }
    const pickables = paintings.getPickables();
    const { x, y, z } = camera.position;
    const { x: qx, y: qy, z: qz, w: qw } = camera.quaternion;
    const dirty = !lastCanPick
      || pickables.length !== lastPickableCount
      || x !== lastCamX || y !== lastCamY || z !== lastCamZ
      || qx !== lastQuatX || qy !== lastQuatY || qz !== lastQuatZ || qw !== lastQuatW;
    if (dirty) {
      lastCanPick = true;
      lastPickableCount = pickables.length;
      lastCamX = x;
      lastCamY = y;
      lastCamZ = z;
      lastQuatX = qx;
      lastQuatY = qy;
      lastQuatZ = qz;
      lastQuatW = qw;
      const hit = pick(pickables);
      setHovered(hit?.object.userData.painting ?? null);
      root.classList.toggle(BENCH_HOVER_CLASS, seatAt(hit) !== null);
    }
    if (hovered) syncOutline();
  }

  /** True from the zoom click until the camera is back at the saved pose. */
  function isActive() {
    return state !== IDLE;
  }

  function dispose() {
    canvas.removeEventListener("click", handleClick);
    document.removeEventListener("keydown", handleKeyDown);
    setHovered(null);
    root.classList.remove(BENCH_HOVER_CLASS);
    if (active) paintings.restoreTexture(active);
    root.classList.remove(ZOOMED_CLASS);
    panel.dispose();
    outlineGeometry.dispose();
    outlineMaterial.dispose();
  }

  /**
   * SPEC-18: zoom into a painting from wherever the visitor stands (the orb's slots). Back
   * returns them to where they were.
   * @param {object} painting A hung painting from paintings.js.
   */
  function openOn(painting) {
    if (state !== IDLE || !painting) return;
    zoomIn(painting);
  }

  return { update, isActive, openOn, dispose };
}
