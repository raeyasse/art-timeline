// Gallery shell entry: wires scene, rooms, paintings, controls and HUD, and runs the
// render loop (SPEC-02 behavior 9). Loaded by main.js with a dynamic import.

import { ERAS } from "../core/eras.js";
import { roomLayout } from "../core/layout.js";
import { clampDt, roomIndexAt, roomsInRange } from "../core/rooms-state.js";
import { createScene } from "./scene.js";
import { createRooms } from "./rooms.js";
import { createPaintings } from "./paintings.js";
import { createControls } from "./controls.js";
import { createHud } from "./hud.js";

const MS_PER_SECOND = 1000;
const NO_ROOM = -1;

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
 * @param {{debug?:boolean}} [options] `debug` shows the stats.js panel.
 * @returns {Promise<void>}
 */
export async function startGallery(root, { debug = false } = {}) {
  const layout = roomLayout(ERAS.length);
  const view = createScene(root.querySelector("#gallery-canvas"), layout.rooms);
  createRooms(view.scene, layout, ERAS);

  const hud = createHud(root.querySelector("#gallery-hud"), root.querySelector("#gallery-crosshair"), {
    onStart: () => controls.requestLock(),
  });
  const controls = createControls(view.camera, view.renderer.domElement, layout.walls, {
    onLockChange: hud.setLocked,
  });
  view.renderer.domElement.addEventListener("click", controls.requestLock);

  const paintings = createPaintings(view.scene, ERAS, {
    eraCache,
    onLoadingChange: (loadingRooms) => hud.setLoading(loadingRooms > 0),
  });

  let currentRoom = NO_ROOM;
  function trackRoom() {
    const index = roomIndexAt(view.camera.position.z, ERAS.length);
    if (index === currentRoom) return;
    currentRoom = index;
    hud.setRoom(index, ERAS.length, ERAS[index].label);
    roomsInRange(index, ERAS.length).forEach(paintings.loadRoom);
  }

  const stats = debug ? await createStats(root) : null;
  let lastTime = null;
  view.renderer.setAnimationLoop((time) => {
    const dt = lastTime === null ? 0 : clampDt((time - lastTime) / MS_PER_SECOND);
    lastTime = time;
    controls.update(dt);
    trackRoom();
    view.renderer.render(view.scene, view.camera);
    stats?.update();
  });
}
