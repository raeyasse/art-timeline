// Bird's-eye map view (SPEC-07, FR-20, FR-21): M lifts the camera above the gallery, every room
// gets an era label, and clicking a room flies there. Camera math is in core/map-view-math.js.
// States: closed → opening → open → closing | flying → closed.
// All text is set with textContent only.

import { Euler, Plane, Raycaster, Vector2, Vector3 } from "three";
import { roomIndexAt, ROOMS } from "../core/floor-plan.js";
import { ceilingOpacity, flightPath, lerpView, overviewPose, roomEntryPose } from "../core/map-view-math.js";

const FLIGHT_DURATION = 1.2;
const LOOKING_DOWN = -Math.PI / 2;
const YAW_ORDER = "YXZ";
/** Step from a clicked wall face into the room that the face belongs to. */
const WALL_HIT_OFFSET = 0.05;
const MAP_KEY = "m";
const ESCAPE_KEY = "Escape";
const MAP_VIEW_CLASS = "is-map-view";
const HERE_TEXT = "You are here";
const HINT_TEXT = "Click a room to go there · M to return";
const CLOSED = "closed";
const OPENING = "opening";
const OPEN = "open";
const CLOSING = "closing";
const FLYING = "flying";

/** Create a span with a class and text. */
function createSpan(className, text) {
  const span = document.createElement("span");
  span.className = className;
  span.textContent = text;
  return span;
}

/** One room's label: a button (so it also works from the keyboard) with a hidden "You are here". */
function createLabel(era) {
  const button = document.createElement("button");
  button.type = "button";
  button.className = "map-view-label";
  const here = createSpan("map-view-here", HERE_TEXT);
  here.hidden = true;
  button.append(
    here,
    createSpan("map-view-era", era.label),
    createSpan("map-view-dates", era.dates),
    createSpan("map-view-description", era.description),
  );
  return { button, here };
}

/**
 * Create the map view. It listens for M and Esc itself. While isActive() is true the caller must
 * skip walking, click-to-lock and room tracking, and keep calling update().
 * @param {object} options
 * @param {HTMLElement} options.root The #gallery-root element (gets `is-map-view`).
 * @param {HTMLElement} options.container HUD container that receives the labels and hint.
 * @param {import("three").PerspectiveCamera} options.camera Gallery camera.
 * @param {HTMLCanvasElement} options.canvas Renderer canvas (pointer-lock and click target).
 * @param {ReadonlyArray<{label:string, dates:string, description:string}>} options.eras One per room (ERAS).
 * @param {import("three").Mesh[]} options.wallMeshes Walls and lintels from createRooms().
 * @param {(opacity:number) => void} options.setCeilingOpacity Fades every ceiling; 0 hides them.
 * @param {() => number} options.getCurrentRoom Room the visitor is in (the last one, in a doorway).
 * @param {() => boolean} options.canOpen False on the start card, while paused and while zoomed.
 * @param {(index:number) => void} options.onSelectRoom Runs when a flight to a room starts.
 * @returns {{update:(dt:number) => void, isActive:() => boolean, cancel:() => void, dispose:() => void}}
 *   `cancel` ends map view at once, without a tween (for Exit).
 */
export function createMapView({
  root, container, camera, canvas, eras, wallMeshes, setCeilingOpacity, getCurrentRoom, canOpen, onSelectRoom,
}) {
  const raycaster = new Raycaster();
  const pointer = new Vector2();
  const projected = new Vector3();
  const floorPoint = new Vector3();
  const floorPlane = new Plane(new Vector3(0, 1, 0), 0);
  const rotation = new Euler(0, 0, 0, YAW_ORDER);

  let state = CLOSED;
  let view = null;
  /** Where the visitor stands once map view ends: the saved view, or the chosen room's entry. */
  let endView = null;
  let path = null;
  let elapsed = 0;
  let overviewAspect = 0;

  const layer = document.createElement("div");
  layer.className = "map-view";
  layer.hidden = true;
  const labels = eras.map(createLabel);
  const hint = document.createElement("p");
  hint.className = "map-view-hint";
  hint.textContent = HINT_TEXT;
  layer.append(...labels.map(({ button }) => button), hint);
  container.append(layer);

  function setState(nextState) {
    state = nextState;
    layer.hidden = state !== OPEN;
    root.classList.toggle(MAP_VIEW_CLASS, state !== CLOSED);
  }

  function readCamera() {
    rotation.setFromQuaternion(camera.quaternion, YAW_ORDER);
    const { x, y, z } = camera.position;
    return { position: { x, y, z }, yaw: rotation.y, pitch: rotation.x };
  }

  function applyView(nextView) {
    view = nextView;
    camera.position.set(view.position.x, view.position.y, view.position.z);
    rotation.set(view.pitch, view.yaw, 0);
    camera.quaternion.setFromEuler(rotation);
    setCeilingOpacity(ceilingOpacity(view.position.y));
  }

  function overviewView() {
    overviewAspect = camera.aspect;
    const { position } = overviewPose(ROOMS, camera.fov, camera.aspect);
    return { position, yaw: 0, pitch: LOOKING_DOWN };
  }

  function startFlight(nextState, to) {
    path = flightPath(view, to);
    elapsed = 0;
    setState(nextState);
  }

  function open() {
    view = readCamera();
    endView = view;
    const currentRoom = getCurrentRoom();
    labels.forEach(({ here }, index) => {
      here.hidden = index !== currentRoom;
    });
    startFlight(OPENING, overviewView());
    if (document.pointerLockElement === canvas) document.exitPointerLock();
  }

  function close() {
    startFlight(CLOSING, endView);
  }

  function flyToRoom(index) {
    if (state !== OPEN) return;
    onSelectRoom(index);
    const previousRoom = (index + ROOMS.length - 1) % ROOMS.length;
    endView = { ...roomEntryPose(index, previousRoom), pitch: 0 };
    startFlight(FLYING, endView);
  }

  /** End map view at once, standing where the visitor would have ended up. */
  function cancel() {
    if (state === CLOSED) return;
    applyView(endView);
    view = null;
    endView = null;
    path = null;
    setState(CLOSED);
  }

  function stepFlight(dt) {
    elapsed += dt;
    const t = elapsed / FLIGHT_DURATION;
    if (t >= 1 && state !== OPENING) {
      cancel();
      return;
    }
    applyView(lerpView(path, t));
    if (t >= 1) setState(OPEN);
  }

  /** Move each label to its room's center on screen. */
  function placeLabels() {
    camera.updateMatrixWorld();
    labels.forEach(({ button }, index) => {
      const { center } = ROOMS[index];
      projected.set(center.x, 0, center.z).project(camera);
      const x = ((projected.x + 1) / 2) * canvas.clientWidth;
      const y = ((1 - projected.y) / 2) * canvas.clientHeight;
      button.style.transform = `translate(${x}px, ${y}px) translate(-50%, -50%)`;
    });
  }

  /** Room under a click: the one a visible wall face belongs to, otherwise the floor's; or null. */
  function roomAtClick(event) {
    pointer.set((event.offsetX / canvas.clientWidth) * 2 - 1, 1 - (event.offsetY / canvas.clientHeight) * 2);
    raycaster.setFromCamera(pointer, camera);
    const [hit] = raycaster.intersectObjects(wallMeshes, false);
    if (hit) {
      const { normal } = hit.face;
      return roomIndexAt(hit.point.x + normal.x * WALL_HIT_OFFSET, hit.point.z + normal.z * WALL_HIT_OFFSET);
    }
    const point = raycaster.ray.intersectPlane(floorPlane, floorPoint);
    return point ? roomIndexAt(point.x, point.z) : null;
  }

  const handleCanvasClick = (event) => {
    if (state !== OPEN) return;
    const index = roomAtClick(event);
    if (index !== null) flyToRoom(index);
  };
  const handleKeyDown = (event) => {
    if (event.repeat || event.ctrlKey || event.metaKey || event.altKey) return;
    const isMapKey = event.key.toLowerCase() === MAP_KEY;
    if (state === CLOSED) {
      if (isMapKey && canOpen()) open();
      return;
    }
    if (!isMapKey && event.key !== ESCAPE_KEY) return;
    event.preventDefault();
    if (state === OPENING || state === OPEN) close();
  };

  labels.forEach(({ button }, index) => button.addEventListener("click", () => flyToRoom(index)));
  canvas.addEventListener("click", handleCanvasClick);
  document.addEventListener("keydown", handleKeyDown);

  /**
   * Per-frame work: the camera flight, or keeping the overview and labels fitted to the window.
   * @param {number} dt Seconds since the last frame (already clamped).
   */
  function update(dt) {
    if (state === CLOSED) return;
    if (state !== OPEN) stepFlight(dt);
    if (state !== OPEN) return;
    if (camera.aspect !== overviewAspect) applyView(overviewView());
    placeLabels();
  }

  /** True from the M press until the visitor stands in a room again. */
  function isActive() {
    return state !== CLOSED;
  }

  function dispose() {
    cancel();
    canvas.removeEventListener("click", handleCanvasClick);
    document.removeEventListener("keydown", handleKeyDown);
    layer.remove();
  }

  return { update, isActive, cancel, dispose };
}
