// Gallery shell entry: wires scene, rooms, paintings, controls and HUD, and runs the
// render loop (SPEC-02 behavior 9). Loaded by main.js with a dynamic import.
// SPEC-04b: per-room API errors with Retry, and pause/resume for Exit and re-entry.
// SPEC-05c: six-room floor plan and progressive loading (ADR-010).
// SPEC-07: map view (M); walking, click-to-lock and room tracking pause while it is active.
// SPEC-08b: each painting gets its picture light once its final size is known.
// SPEC-10: each painting gets its wall label at the same moment; zoom lifts it into a card.
// SPEC-09a: benches and rugs; the benches collide, and all of it fades with the ceilings.

import { fetchEraPage } from "../core/aic-api.js";
import { REHANG_STORAGE_KEY, nextPage, pageFromStore, storeWithPage } from "../core/rehang.js";
import { parsePerfFlags } from "../core/perf-flags.js";
import { ERAS } from "../core/eras.js";
import { collisionWalls, DOORWAYS, neighbours, roomIndexAt, ROOMS, slotCapacity, spawnPoint } from "../core/floor-plan.js";
import { loadOrder, prioritize } from "../core/load-queue.js";
import { benchWalls } from "../core/furniture.js";
import { clampDt } from "../core/rooms-state.js";
import { createScene } from "./scene.js";
import { createRooms } from "./rooms.js";
import { createPaintings } from "./paintings.js";
import { createControls } from "./controls.js";
import { createHud } from "./hud.js";
import { createCornerMap } from "./corner-map.js";
import { createWallLabels } from "./wall-labels.js";
import { createZoom } from "./zoom.js";
import { createMapView } from "./map-view.js";
import { createFurniture } from "./furniture.js";
import { createSeating } from "./seating.js";
import { createCamera } from "./camera.js";
import { createReceipt } from "./receipt.js";
import { receiptModel, starButtonText, toggleStar } from "../core/receipt.js";

const MS_PER_SECOND = 1000;
const NO_ROOM = -1;
const MAX_CONCURRENT_FETCHES = 2;
const ROOM_FETCHING = "fetching";
const ROOM_LOADED = "loaded";
const ROOM_FAILED = "failed";

/** The remembered rehang pages (SPEC-15), or null if storage is unavailable. */
function readRehangStore() {
  try {
    return localStorage.getItem(REHANG_STORAGE_KEY);
  } catch {
    return null;
  }
}

function writeRehangStore(value) {
  try {
    localStorage.setItem(REHANG_STORAGE_KEY, value);
  } catch {
    // Storage unavailable: the page lasts for this visit only.
  }
}

/** Session cache for fetchEraArtworks: era id → promise of artworks. One per page load. */
const eraCache = new Map();
/** How often the ?debug draw-call readout refreshes. */
const INFO_EVERY_FRAMES = 30;
/** Session cache for fetchArtworkDetail (used by SPEC-03): artwork id → promise of detail. */
export const detailCache = new Map();

/** Load the stats.js panel and a draw-call / triangle readout (only with ?debug). */
async function createStats(root, bakeMs) {
  const { default: Stats } = await import("three/addons/libs/stats.module.js");
  const stats = new Stats();
  stats.dom.style.top = "auto";
  stats.dom.style.left = "auto";
  stats.dom.style.bottom = "84px";
  stats.dom.style.right = "0";
  root.appendChild(stats.dom);
  const info = document.createElement("div");
  info.style.cssText = "position:fixed;right:0;bottom:132px;padding:2px 6px;font:11px monospace;"
    + "color:#0ff;background:rgba(0,0,34,0.85);z-index:10000;pointer-events:none";
  root.appendChild(info);
  let frames = 0;
  return {
    update(renderer) {
      stats.update();
      frames += 1;
      if (frames % INFO_EVERY_FRAMES !== 0) return;
      const { calls, triangles } = renderer.info.render;
      info.textContent = `${calls} calls · ${Math.round(triangles / 1000)}k tris · bake ${Math.round(bakeMs)} ms`;
    },
  };
}

/**
 * Start the 3D gallery inside #gallery-root.
 * @param {HTMLElement} root The #gallery-root element (already visible).
 * @param {{debug?:boolean, search?:string, onExit?:() => void}} [options] `debug` shows the stats.js panel;
 *   `search` is the page's query string, for the dev-only performance switches (core/perf-flags.js);
 *   `onExit` runs after the visitor clicks "← Exit" (the gallery is already paused).
 * @returns {Promise<{pause:() => void, resume:() => void, requestRoomFirst:(index:number) => void}>}
 *   `pause` releases pointer lock and stops the render loop; `resume` restarts it with the visitor
 *   where they were; `requestRoomFirst` moves a room that isn't loaded yet to the front of the queue.
 */
export async function startGallery(root, { debug = false, search = "", onExit = () => {} } = {}) {
  const perf = parsePerfFlags(search);
  const view = createScene(root.querySelector("#gallery-canvas"), ROOMS, spawnPoint(), perf);
  const rooms = createRooms(view.scene, ERAS);
  const furniture = createFurniture(view.scene);
  const seating = createSeating(root, view.camera);
  const setCeilingOpacity = (opacity) => {
    rooms.setCeilingOpacity(opacity);
    furniture.setOpacity(opacity);
  };

  const hud = createHud(root.querySelector("#gallery-hud"), root.querySelector("#gallery-crosshair"), {
    onExit: handleExit,
    onRehang: () => rehang(),
  });
  /** Page of each room's ranked list (SPEC-15) and how many pages AIC reports for it. */
  const pages = new Map(ERAS.map((era, index) => [index, pageFromStore(readRehangStore(), era.id)]));
  const totalPages = new Map();
  const getPage = (index) => pages.get(index) ?? 1;
  const cornerMap = createCornerMap(root.querySelector("#gallery-hud"), ROOMS, DOORWAYS, view.camera);
  const controls = createControls(view.camera, view.renderer.domElement, [...collisionWalls(), ...benchWalls()], {
    onLockChange: hud.setLocked,
    onMove: () => {
      if (running && !zoom.isActive() && !mapView.isActive()) seating.stand();
    },
  });
  view.renderer.domElement.addEventListener("click", () => {
    if (document.pointerLockElement !== canvas && !zoom.isActive() && !mapView.isActive()) controls.requestLock();
  });

  let fetchingRooms = 0;
  let paintingRoomsLoading = 0;
  const updateLoading = () => hud.setLoading(fetchingRooms + paintingRoomsLoading > 0);
  const wallLabels = createWallLabels(view.scene, ROOMS.reduce((sum, room) => sum + slotCapacity(room.index), 0));
  const paintings = createPaintings(view.scene, ERAS, {
    eraCache,
    pickBlockers: [...rooms.wallMeshes, ...furniture.benchPickables],
    getPage,
    onSized: (painting) => {
      view.pictureLights.add(painting);
      wallLabels.add(painting);
      wallLabels.forget(painting);
    },
    onHidden: (painting) => {
      view.pictureLights.hide(painting);
      wallLabels.hide(painting);
    },
    onLoadingChange: (loadingRooms) => {
      paintingRoomsLoading = loadingRooms;
      updateLoading();
    },
  });
  const canvas = view.renderer.domElement;
  canvas.addEventListener("webglcontextlost", (event) => event.preventDefault());
  canvas.addEventListener("webglcontextrestored", () => paintings.onContextRestored());
  // Owner request: paintings starred on the reading card print on the exit receipt.
  let stars = [];
  let visitStartedAt = new Date();
  const roomsVisited = new Set();
  const receipt = createReceipt(root);
  const zoom = createZoom({
    root, camera: view.camera, canvas, paintings, wallLabels, detailCache, requestLock: controls.requestLock,
    isPickingBlocked: () => mapView.isActive() || seating.isMoving() || photoCamera.isActive(),
    seating,
    starAction: {
      label: (painting) => (painting ? starButtonText(stars, painting.artwork.id) : ""),
      toggle: (painting) => {
        if (!painting) return "";
        stars = toggleStar(stars, painting.artwork, ERAS[painting.roomIndex]?.label ?? "");
        hud.setStars(stars.length);
        return starButtonText(stars, painting.artwork.id);
      },
    },
  });
  const mapView = createMapView({
    root,
    container: root.querySelector("#gallery-hud"),
    camera: view.camera,
    canvas,
    eras: ERAS,
    wallMeshes: rooms.wallMeshes,
    setCeilingOpacity,
    getCurrentRoom: () => currentRoom,
    canOpen: () => running && !zoom.isActive() && !seating.isMoving() && !photoCamera.isActive(),
    onSelectRoom: (index) => {
      seating.clear();
      requestRoomFirst(index);
    },
    onLeave: () => {
      controls.leaveMap();
      hud.leaveMap();
      tryLock();
    },
  });
  // SPEC-17: camera mode (C). While it is up there is no painting zoom and no map; walking goes on.
  const photoCamera = createCamera({
    root,
    hudContainer: root.querySelector("#gallery-hud"),
    renderer: view.renderer,
    scene: view.scene,
    camera: view.camera,
    canRaise: () => running && !zoom.isActive() && !mapView.isActive() && !seating.isMoving(),
    getEraLabel: () => ERAS[Math.max(currentRoom, 0)].label,
    requestLock: controls.requestLock,
  });
  // Owner: no "Click to continue" after a painting, and any movement key re-captures the mouse
  // (a key press counts as a user gesture; Esc itself never does, so it can't re-lock).
  let wasZoomed = false;
  document.addEventListener("keydown", (event) => {
    if (!running || root.hidden || event.repeat || event.ctrlKey || event.metaKey || event.altKey) return;
    if (document.pointerLockElement === canvas || !controls.isMovementKey(event.code)) return;
    if (zoom.isActive() || mapView.isActive() || photoCamera.isSheetOpen() || seating.isMoving()) return;
    controls.requestLock();
  });

  /**
   * Ask for mouse-look without waiting for a canvas click, while the browser still counts the
   * last click or key press. A refusal is silent: the next canvas click asks again.
   */
  function tryLock() {
    if (navigator.userActivation?.isActive !== false) controls.requestLock();
  }

  /** Room index → ROOM_FETCHING | ROOM_LOADED | ROOM_FAILED; no entry while still queued. */
  const roomStatus = new Map();
  /** Rooms not requested yet, in loading order. */
  let pendingRooms = [];

  /** Start requests from the front of the queue, at most MAX_CONCURRENT_FETCHES at a time. */
  function fetchNextRooms() {
    while (fetchingRooms < MAX_CONCURRENT_FETCHES && pendingRooms.length > 0) {
      fetchRoom(pendingRooms.shift());
    }
    updateLoading();
  }

  /**
   * Fetch a room's artworks (one request per room, shared with paintings.js through
   * eraCache), then hang them. A failure shows an error chip whose Retry fetches again.
   */
  function fetchRoom(index) {
    roomStatus.set(index, ROOM_FETCHING);
    fetchingRooms += 1;
    fetchEraPage(ERAS[index], { cache: eraCache, max: slotCapacity(index), page: getPage(index) }).then(
      (result) => {
        totalPages.set(index, result.totalPages);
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
    fetchNextRooms();
  }

  /** Load a queued room next. Rooms already requested (loading, loaded or failed) are left alone. */
  function requestRoomFirst(index) {
    if (roomStatus.has(index)) return;
    pendingRooms = prioritize(pendingRooms, index);
    fetchNextRooms();
  }

  function retryRoom(index) {
    if (roomStatus.get(index) !== ROOM_FAILED) return;
    hud.clearRoomError(index);
    roomStatus.delete(index);
    requestRoomFirst(index);
  }

  /** Re-order the rooms still to be requested, nearest to `index` first. */
  function queueRoomsFrom(index) {
    pendingRooms = loadOrder(index, ROOMS.length, neighbours).filter((i) => !roomStatus.has(i));
    fetchNextRooms();
  }

  let rehanging = false;
  /**
   * SPEC-15: hang the next page of the current room's ranked list (one live search). A failure
   * keeps the current hang and shows the room's error chip, whose Retry tries again.
   */
  async function rehang() {
    const index = currentRoom;
    if (index === NO_ROOM || rehanging || roomStatus.get(index) !== ROOM_LOADED) return;
    rehanging = true;
    const page = nextPage(getPage(index), totalPages.get(index) ?? 1);
    try {
      const result = await fetchEraPage(ERAS[index], { cache: eraCache, max: slotCapacity(index), page });
      totalPages.set(index, result.totalPages);
      const target = result.artworks.length > 0 ? page : 1;
      pages.set(index, target);
      writeRehangStore(storeWithPage(readRehangStore(), ERAS[index].id, target));
      hud.clearRoomError(index);
      if (result.artworks.length > 0) await paintings.rehangRoom(index, result.artworks);
    } catch (error) {
      console.warn(`Gallery: could not rehang ${ERAS[index].label}.`, error);
      hud.showRoomError(index, ERAS[index].label, () => {
        hud.clearRoomError(index);
        rehang();
      });
    } finally {
      rehanging = false;
    }
  }

  let currentRoom = NO_ROOM;
  /** Follow the visitor; inside a doorway (null) the last room stays current. */
  function trackRoom() {
    const index = roomIndexAt(view.camera.position.x, view.camera.position.z);
    if (index === null || index === currentRoom) return;
    currentRoom = index;
    roomsVisited.add(index);
    hud.setRoom(index, ROOMS.length, ERAS[index].label);
    queueRoomsFrom(index);
  }

  let running = true;
  let lastTime = null;
  let stats = null;
  function renderFrame(time) {
    const dt = lastTime === null ? 0 : clampDt((time - lastTime) / MS_PER_SECOND);
    lastTime = time;
    if (!zoom.isActive() && !mapView.isActive()) {
      seating.update(dt);
      if (!seating.isActive() && !photoCamera.isSheetOpen()) controls.update(dt);
    }
    zoom.update(dt);
    const zoomed = zoom.isActive();
    if (wasZoomed && !zoomed && document.pointerLockElement !== canvas) {
      controls.leaveZoom();
      hud.leaveZoom();
    }
    wasZoomed = zoomed;
    mapView.update(dt);
    photoCamera.update(dt);
    if (!mapView.isActive()) trackRoom();
    paintings.flushUploads();
    cornerMap.setHidden(zoom.isActive() || mapView.isActive());
    cornerMap.update(view.camera.position.x, view.camera.position.z, controls.getYaw(), currentRoom);
    view.renderer.render(view.scene, view.camera);
    stats?.update(view.renderer);
  }

  function pause() {
    photoCamera.lower();
    if (document.pointerLockElement === view.renderer.domElement) document.exitPointerLock();
    running = false;
    controls.pause();
    view.renderer.setAnimationLoop(null);
  }

  function resume() {
    running = true;
    lastTime = null;
    view.renderer.setAnimationLoop(renderFrame);
    controls.arrive();
    hud.arrive();
    tryLock();
  }

  /**
   * Exit: with starred paintings the receipt prints first (owner request); Leave goes on to the
   * landing page and starts a new visit, Keep exploring returns to the gallery.
   */
  async function handleExit() {
    mapView.cancel();
    pause();
    if (stars.length > 0) {
      const endedAt = new Date();
      const model = receiptModel({
        stars, startedAt: visitStartedAt, endedAt, roomsVisited: Math.max(roomsVisited.size, 1),
        roomCount: ROOMS.length, visitNumber: Math.floor(endedAt.getTime() / 1000) % 1000000,
      });
      if ((await receipt.show(model, endedAt)) === "stay") {
        resume();
        return;
      }
      stars = [];
      hud.setStars(0);
      roomsVisited.clear();
      visitStartedAt = new Date();
    }
    onExit();
  }

  if (debug) stats = await createStats(root, rooms.bakeMs + furniture.bakeMs);
  if (running) resume();
  return { pause, resume, requestRoomFirst };
}
