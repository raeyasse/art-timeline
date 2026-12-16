// Click a painting to zoom in and read its info; Esc/Back returns (SPEC-03, FR-8, FR-9).
// States: idle → zooming-in → zoomed → zooming-out → idle. Poses come from core/zoom-math.js.

import {
  BoxGeometry, EdgesGeometry, LineBasicMaterial, LineSegments, Quaternion, Raycaster, Vector2, Vector3,
} from "three";
import { fetchArtworkDetail } from "../core/aic-api.js";
import { fitDistance, lerpPose, zoomTarget } from "../core/zoom-math.js";
import { createInfoPanel } from "./info-panel.js";

const PICK_DISTANCE = 12;
const ZOOM_DURATION = 0.6;
const OUTLINE_COLOR = 0xc8a96a;
const OUTLINE_GROW = 1.01;
const HOVER_CLASS = "is-painting-hover";
const ZOOMED_CLASS = "is-zoomed";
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
 * Zoom interaction: center-screen hover, click to zoom, info panel, Esc/Back to return.
 * Back re-locks the pointer (it is a user gesture) so walking resumes right after the tween;
 * Esc cannot re-lock (browsers refuse), so the visitor clicks the canvas to continue.
 * The caller must skip movement while isActive() is true.
 * @param {object} options
 * @param {HTMLElement} options.root The #gallery-root element (gets `is-zoomed`, holds the panel).
 * @param {import("three").PerspectiveCamera} options.camera Gallery camera.
 * @param {HTMLCanvasElement} options.canvas Renderer canvas (pointer-lock target).
 * @param {{getPickables:() => import("three").Mesh[], swapTexture:(painting:object) => void,
 *   restoreTexture:(painting:object) => void}} options.paintings Result of createPaintings().
 * @param {Map<number, Promise<object>>} options.detailCache Session cache for fetchArtworkDetail.
 * @param {() => void} options.requestLock Requests pointer lock; called from the Back click.
 * @returns {{update:(dt:number) => void, isActive:() => boolean, dispose:() => void}}
 */
export function createZoom({ root, camera, canvas, paintings, detailCache, requestLock }) {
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

  const panel = createInfoPanel(root, { onBack: handleBack });

  let state = IDLE;
  let hovered = null;
  let active = null;
  let savedPose = null;
  let tweenFrom = null;
  let tweenTo = null;
  let elapsed = 0;

  const isLocked = () => document.pointerLockElement === canvas;

  function setHovered(painting) {
    if (painting === hovered) return;
    outline.removeFromParent();
    hovered = painting;
    outline.visible = painting !== null;
    root.classList.toggle(HOVER_CLASS, painting !== null);
    if (painting) painting.group.add(outline);
  }

  /** Keep the shared outline on the hovered frame's outer edge (the frame is resized after its texture loads). */
  function syncOutline() {
    const { outerWidth, outerHeight, depth } = hovered.placement;
    outline.position.set(0, 0, depth / 2);
    outline.scale.set(outerWidth, outerHeight, depth).multiplyScalar(OUTLINE_GROW);
  }

  function pick() {
    hits.length = 0;
    raycaster.setFromCamera(screenCenter, camera);
    raycaster.intersectObjects(paintings.getPickables(), false, hits);
    return hits.length > 0 ? hits[0].object.userData.painting : null;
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

  function zoomIn(painting) {
    setHovered(null);
    active = painting;
    savedPose = currentPose();
    savedQuaternion.copy(camera.quaternion);
    root.classList.add(ZOOMED_CLASS);
    document.exitPointerLock();
    startTween(ZOOMING_IN, zoomTarget(painting.slot, fitDistance(painting.placement, camera.fov, camera.aspect)));
    const { artwork } = painting;
    panel.open(artwork, () => fetchArtworkDetail(artwork.id, { cache: detailCache }));
    paintings.swapTexture(painting);
  }

  /** Close the panel and tween back to the saved pose (Esc or Back). */
  function zoomOut() {
    if (state !== ZOOMING_IN && state !== ZOOMED) return;
    panel.close();
    paintings.restoreTexture(active);
    active = null;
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
    savedPose = null;
    state = IDLE;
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
    if (t >= 1) state = ZOOMED;
  }

  const handleClick = () => {
    if (state === IDLE && hovered && isLocked()) zoomIn(hovered);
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
    if (state === ZOOMING_IN || state === ZOOMING_OUT) {
      stepTween(dt);
      return;
    }
    if (state !== IDLE) return;
    setHovered(isLocked() ? pick() : null);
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
    if (active) paintings.restoreTexture(active);
    root.classList.remove(ZOOMED_CLASS);
    panel.dispose();
    outlineGeometry.dispose();
    outlineMaterial.dispose();
  }

  return { update, isActive, dispose };
}
