// Gallery shell entry: wires scene, rooms, paintings, controls and HUD, and runs the
// render loop (SPEC-02 behavior 9). Loaded by main.js with a dynamic import.
// SPEC-04b: per-room API errors with Retry, and pause/resume for Exit and re-entry.

import { fetchEraArtworks } from "../core/aic-api.js";
import { ERAS } from "../core/eras.js";
import { roomLayout } from "../core/layout.js";
import { clampDt, roomIndexAt, roomsInRange } from "../core/rooms-state.js";
import { createScene } from "./scene.js";
import { createRooms } from "./rooms.js";
import { createPaintings } from "./paintings.js";
import { createControls } from "./controls.js";
import { createHud } from "./hud.js";
import { createZoom } from "./zoom.js";

const MS_PER_SECOND = 1000;
const NO_ROOM = -1;
const ROOM_FETCHING = "fetching";
const ROOM_LOADED = "loaded";
const ROOM_FAILED = "failed";

/** Session cache for fetchEraArtworks: era id → promise of artworks. One per page load. */
const eraCache = new Map();
/** Session cache for fetchArtworkDetail (used by SPEC-03): artwork id → promise of detail. */
export const detailCache = new Map();

/** Load the stats.js panel (only with ?debug). */
async function createStats(root) {
  const { default: Stats } = await import("three/addons/libs/stats.module.js");
  const stats = new Stats();
  root.appendChild(stats.dom);
  return stats;
}

/**
 * Start the 3D gallery inside #gallery-root.
 * @param {HTMLElement} root The #gallery-root element (already visible).
 * @param {{debug?:boolean, onExit?:() => void}} [options] `debug` shows the stats.js panel;
 *   `onExit` runs after the visitor clicks "← Exit" (the gallery is already paused).
 * @returns {Promise<{pause:() => void, resume:() => void}>} `pause` releases pointer lock and
 *   stops the render loop; `resume` restarts it with the visitor where they were.
 */
export async function startGallery(root, { debug = false, onExit = () => {} } = {}) {
  const layout = roomLayout(ERAS.length);
  const view = createScene(root.querySelector("#gallery-canvas"), layout.rooms);
  createRooms(view.scene, layout, ERAS);

  const hud = createHud(root.querySelector("#gallery-hud"), root.querySelector("#gallery-crosshair"), {
    onStart: () => controls.requestLock(),
    onExit: handleExit,
  });
  const controls = createControls(view.camera, view.renderer.domElement, layout.walls, {
    onLockChange: hud.setLocked,
  });
  view.renderer.domElement.addEventListener("click", () => {
    if (!zoom.isActive()) controls.requestLock();
  });

  let fetchingRooms = 0;
  let paintingRoomsLoading = 0;
  const updateLoading = () => hud.setLoading(fetchingRooms + paintingRoomsLoading > 0);
  const paintings = createPaintings(view.scene, ERAS, {
    eraCache,
    onLoadingChange: (loadingRooms) => {
      paintingRoomsLoading = loadingRooms;
      updateLoading();
    },
  });
  const canvas = view.renderer.domElement;
  const zoom = createZoom({
    root, camera: view.camera, canvas, paintings, detailCache, requestLock: controls.requestLock,
  });

  /** Room index → ROOM_FETCHING | ROOM_LOADED | ROOM_FAILED. */
  const roomStatus = new Map();

  /**
   * Fetch a room's artworks (one request per room, shared with paintings.js through
   * eraCache), then hang them. A failure shows an error chip whose Retry fetches again.
   */
  function requestRoom(index) {
    if (roomStatus.has(index)) return;
    roomStatus.set(index, ROOM_FETCHING);
    hud.clearRoomError(index);
    fetchingRooms += 1;
    updateLoading();
    fetchEraArtworks(ERAS[index], { cache: eraCache }).then(
      () => {
        roomStatus.set(index, ROOM_LOADED);
        paintings.loadRoom(index);
        finishFetch();
      },
      (error) => {
        console.warn(`Gallery: could not load ${ERAS[index].label} artworks.`, error);
        roomStatus.set(index, ROOM_FAILED);
        hud.showRoomError(index, ERAS[index].label, () => retryRoom(index));
        finishFetch();
      },
    );
  }

  function finishFetch() {
    fetchingRooms -= 1;
    updateLoading();
  }

  function retryRoom(index) {
    if (roomStatus.get(index) !== ROOM_FAILED) return;
    roomStatus.delete(index);
    requestRoom(index);
  }

  let currentRoom = NO_ROOM;
  function trackRoom() {
    const index = roomIndexAt(view.camera.position.z, ERAS.length);
    if (index === currentRoom) return;
    currentRoom = index;
    hud.setRoom(index, ERAS.length, ERAS[index].label);
    roomsInRange(index, ERAS.length).forEach(requestRoom);
  }

  let running = true;
  let lastTime = null;
  let stats = null;
  function renderFrame(time) {
    const dt = lastTime === null ? 0 : clampDt((time - lastTime) / MS_PER_SECOND);
    lastTime = time;
    if (!zoom.isActive()) controls.update(dt);
    zoom.update(dt);
    trackRoom();
    view.renderer.render(view.scene, view.camera);
    stats?.update();
  }

  function pause() {
    if (document.pointerLockElement === view.renderer.domElement) document.exitPointerLock();
    running = false;
    view.renderer.setAnimationLoop(null);
  }

  function resume() {
    running = true;
    lastTime = null;
    view.renderer.setAnimationLoop(renderFrame);
  }

  function handleExit() {
    hud.showStartCard();
    pause();
    onExit();
  }

  if (debug) stats = await createStats(root);
  if (running) resume();
  return { pause, resume };
}
