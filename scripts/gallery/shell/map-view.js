// Bird's-eye map view (SPEC-07, FR-20, FR-21): M lifts the camera above the gallery, every room
// gets an era label inlaid on its floor, and clicking a room flies there. A caption bar describes
// the hovered or keyboard-focused room. Camera math is in core/map-view-math.js.
// States: closed → opening → open → closing | flying → closed.
// All text is set with textContent only.

import { Euler, Plane, Raycaster, Vector2, Vector3 } from "three";
import { roomIndexAt, ROOMS } from "../core/floor-plan.js";
import {
  ceilingOpacity,
  flightPath,
  labelScale,
  lerpView,
  overviewPose,
  roomEntryPose,
  visibleFloor,
} from "../core/map-view-math.js";

const FLIGHT_DURATION = 1.2;
const LOOKING_DOWN = -Math.PI / 2;
const YAW_ORDER = "YXZ";
/** Step from a clicked wall face into the room that the face belongs to. */
const WALL_HIT_OFFSET = 0.05;
/** Pixels kept free below the plan for the hint and caption bar (see styles/map-view.css). */
const BOTTOM_BAR_HEIGHT = 100;
const MAP_KEY = "m";
const ESCAPE_KEY = "Escape";
const MAP_VIEW_CLASS = "is-map-view";
const ACTIVE_LABEL_CLASS = "is-active";
const DESCRIPTION_ID_PREFIX = "map-view-description-";
const CAPTION_SEPARATOR = " · ";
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

/**
 * One room's label: a button (so it also works from the keyboard) with a hidden "You are here".
 * `description` is a hidden element that gives screen readers the caption's text.
 */
function createLabel(era, index) {
  const button = document.createElement("button");
  button.type = "button";
  button.className = "map-view-label";
  const here = createSpan("map-view-here", HERE_TEXT);
  here.hidden = true;
  button.append(createSpan("map-view-era", era.label), createSpan("map-view-dates", era.dates), here);
  const description = createSpan("map-view-description", era.description);
  description.id = DESCRIPTION_ID_PREFIX + index;
  description.hidden = true;
  button.setAttribute("aria-describedby", description.id);
  return { button, here, description };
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
 * @param {() => boolean} options.canOpen False while paused and while zoomed.
 * @param {() => void} options.onLeave Runs as the visitor starts to leave (M, Esc or a room),
 *   inside that key press or click.
 * @param {(index:number) => void} options.onSelectRoom Runs when a flight to a room starts.
 * @returns {{update:(dt:number) => void, isActive:() => boolean, cancel:() => void, dispose:() => void}}
 *   `cancel` ends map view at once, without a tween (for Exit).
 */
export function createMapView({
  root, container, camera, canvas, eras, wallMeshes, setCeilingOpacity, getCurrentRoom, canOpen, onSelectRoom, onLeave,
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
  let overviewWidth = 0;
  let overviewHeight = 0;
  /** Visible floor of each room in the current overview. */
  let floors = [];
  /** Room shown in the caption bar, or null. */
  let activeRoom = null;
  const floorSize = { width: 0, height: 0 };

  const layer = document.createElement("div");
  layer.className = "map-view";
  layer.hidden = true;
  const labels = eras.map(createLabel);
  const measuredSizes = labels.map(() => ({ width: 0, height: 0 }));
  const hint = document.createElement("p");
  hint.className = "map-view-hint";
  hint.textContent = HINT_TEXT;
  const caption = document.createElement("p");
  caption.className = "map-view-caption";
  caption.setAttribute("aria-hidden", "true");
  caption.hidden = true;
  layer.append(...labels.flatMap(({ button, description }) => [button, description]), caption, hint);
  container.append(layer);

  /** Describe a room in the caption bar and brighten its label; null clears both. */
  function setActiveRoom(index) {
    if (index === activeRoom) return;
    if (activeRoom !== null) labels[activeRoom].button.classList.remove(ACTIVE_LABEL_CLASS);
    activeRoom = index;
    caption.hidden = index === null;
    if (index === null) return;
    const { label, dates, description } = eras[index];
    caption.textContent = [label, dates, description].join(CAPTION_SEPARATOR);
    labels[index].button.classList.add(ACTIVE_LABEL_CLASS);
  }

  /** Room whose label has keyboard focus, or null. */
  function focusedRoom() {
    const index = labels.findIndex(({ button }) => button === document.activeElement);
    return index === -1 ? null : index;
  }

  function setState(nextState) {
    state = nextState;
    if (state !== OPEN) setActiveRoom(null);
    layer.hidden = state !== OPEN;
    root.classList.toggle(MAP_VIEW_CLASS, state !== CLOSED);
    if (state === OPEN) placeLabels();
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
    overviewWidth = canvas.clientWidth;
    overviewHeight = canvas.clientHeight;
    const { position } = overviewPose(ROOMS, camera.fov, camera.aspect, BOTTOM_BAR_HEIGHT / overviewHeight);
    floors = ROOMS.map((room) => visibleFloor(room, position));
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
    onLeave();
  }

  function flyToRoom(index) {
    if (state !== OPEN) return;
    onSelectRoom(index);
    const previousRoom = (index + ROOMS.length - 1) % ROOMS.length;
    endView = { ...roomEntryPose(index, previousRoom), pitch: 0 };
    startFlight(FLYING, endView);
    onLeave();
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

  /**
   * Center each label on its room's visible floor, scaled to fit it. The camera looks straight
   * down with north up, so two opposite corners give the floor's rectangle on screen.
   * Reads all DOM sizes before writing transforms to avoid forced synchronous layout thrashing.
   */
  function placeLabels() {
    camera.updateMatrixWorld();
    const { clientWidth, clientHeight } = canvas;
    for (let index = 0; index < labels.length; index += 1) {
      const { button } = labels[index];
      measuredSizes[index].width = button.offsetWidth;
      measuredSizes[index].height = button.offsetHeight;
    }
    for (let index = 0; index < labels.length; index += 1) {
      const { button } = labels[index];
      const floor = floors[index];
      projected.set(floor.minX, 0, floor.minZ).project(camera);
      const left = ((projected.x + 1) / 2) * clientWidth;
      const top = ((1 - projected.y) / 2) * clientHeight;
      projected.set(floor.maxX, 0, floor.maxZ).project(camera);
      floorSize.width = ((projected.x + 1) / 2) * clientWidth - left;
      floorSize.height = ((1 - projected.y) / 2) * clientHeight - top;
      const x = left + floorSize.width / 2;
      const y = top + floorSize.height / 2;
      const scale = labelScale(measuredSizes[index], floorSize);
      button.style.transform = `translate(${x}px, ${y}px) translate(-50%, -50%) scale(${scale})`;
    }
  }

  /** Room under the pointer: the one a visible wall face belongs to, otherwise the floor's; or null. */
  function roomAtPointer(event) {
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
    const index = roomAtPointer(event);
    if (index !== null) flyToRoom(index);
  };
  const handlePointerMove = (event) => {
    if (state === OPEN) setActiveRoom(roomAtPointer(event) ?? focusedRoom());
  };
  /** The pointer or keyboard focus left a room: fall back to the focused one, if any. */
  const handleLeave = () => setActiveRoom(focusedRoom());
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

  labels.forEach(({ button }, index) => {
    const activate = () => setActiveRoom(index);
    button.addEventListener("click", () => flyToRoom(index));
    button.addEventListener("pointerenter", activate);
    button.addEventListener("pointerleave", handleLeave);
    button.addEventListener("focus", activate);
    button.addEventListener("blur", handleLeave);
  });
  canvas.addEventListener("click", handleCanvasClick);
  canvas.addEventListener("pointermove", handlePointerMove);
  canvas.addEventListener("pointerleave", handleLeave);
  document.addEventListener("keydown", handleKeyDown);

  /**
   * Per-frame work: the camera flight, or keeping the overview and labels fitted to the window.
   * @param {number} dt Seconds since the last frame (already clamped).
   */
  function update(dt) {
    if (state === CLOSED) return;
    if (state !== OPEN) stepFlight(dt);
    if (state !== OPEN) return;
    const resized = camera.aspect !== overviewAspect
      || canvas.clientWidth !== overviewWidth
      || canvas.clientHeight !== overviewHeight;
    if (resized) {
      applyView(overviewView());
      placeLabels();
    }
  }

  /** True from the M press until the visitor stands in a room again. */
  function isActive() {
    return state !== CLOSED;
  }

  function dispose() {
    cancel();
    canvas.removeEventListener("click", handleCanvasClick);
    canvas.removeEventListener("pointermove", handlePointerMove);
    canvas.removeEventListener("pointerleave", handleLeave);
    document.removeEventListener("keydown", handleKeyDown);
    layer.remove();
  }

  return { update, isActive, cancel, dispose };
}
