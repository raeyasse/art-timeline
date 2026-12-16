// Framed paintings in each room's hanging slots (SPEC-02 behaviors 5 and 6).
// Artworks come from core/aic-api.js; slots and sizing from core/floor-plan.js.

import {
  BoxGeometry,
  CanvasTexture,
  Group,
  Mesh,
  MeshBasicMaterial,
  MeshLambertMaterial,
  PlaneGeometry,
  SRGBColorSpace,
  TextureLoader,
} from "three";
import { fetchEraArtworks, iiifUrl } from "../core/aic-api.js";
import { fitInSlot, hangingSlots, slotCapacity } from "../core/floor-plan.js";

const IMAGE_SIZE = "400,";
const ZOOM_IMAGE_SIZE = "843,";
const CROSS_ORIGIN = "anonymous";
const LOADING_COLOR = 0x8a8378;
const LOADED_COLOR = 0xffffff;
const FRAME_COLOR = 0x3a2a1c;
const FRAME_BORDER = 0.06;
const FRAME_DEPTH = 0.04;
const PICTURE_OFFSET = FRAME_DEPTH / 2 + 0.001;
const PLACEHOLDER_CANVAS_WIDTH = 512;
const PLACEHOLDER_CANVAS_HEIGHT = 358;
const PLACEHOLDER_BACKGROUND = "#2a2724";
const PLACEHOLDER_TEXT_COLOR = "#cfc6b6";
const PLACEHOLDER_FONT = "300 40px 'Jost', Arial, sans-serif";
const PLACEHOLDER_TEXT = "Image unavailable";

/** Shared "Image unavailable" texture for paintings whose image fails (FR-10). */
function createPlaceholderTexture() {
  const canvas = document.createElement("canvas");
  canvas.width = PLACEHOLDER_CANVAS_WIDTH;
  canvas.height = PLACEHOLDER_CANVAS_HEIGHT;
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = PLACEHOLDER_BACKGROUND;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = PLACEHOLDER_TEXT_COLOR;
  ctx.font = PLACEHOLDER_FONT;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(PLACEHOLDER_TEXT, canvas.width / 2, canvas.height / 2);
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  return texture;
}

/** Scale picture and frame to a painting size in meters. */
function setPaintingSize(painting, size) {
  painting.picture.scale.set(size.width, size.height, 1);
  painting.frame.scale.set(size.width + 2 * FRAME_BORDER, size.height + 2 * FRAME_BORDER, FRAME_DEPTH);
}

/**
 * Create, place and add the paintings of one room, then load their textures.
 * Fetch and texture errors are contained here; they never reach the render loop.
 * @param {object} options
 * @param {import("three").Scene} options.scene Target scene.
 * @param {{id:string,url:string}} options.era ERAS entry for the room.
 * @param {number} options.roomIndex Room index.
 * @param {Map<string, Promise<object[]>>} options.eraCache Long-lived promise cache for fetchEraArtworks.
 * @param {object} options.shared Geometries, materials, loader and placeholder shared by all paintings.
 * @param {() => boolean} options.isDisposed True once the paintings have been disposed.
 * @returns {Promise<void>} Resolves when every texture has loaded or failed.
 */
async function loadRoomPaintings({ scene, era, roomIndex, eraCache, shared, isDisposed }) {
  const capacity = slotCapacity(roomIndex);
  const artworks = await fetchEraArtworks(era, { cache: eraCache, max: capacity });
  if (isDisposed()) return;
  const slots = hangingSlots(roomIndex, Math.min(capacity, artworks.length));
  const loads = slots.map((slot, k) => {
    const painting = createPainting(slot, artworks[k], shared);
    scene.add(painting.group);
    shared.paintings.push(painting);
    shared.pickables.push(painting.picture);
    return loadTexture(painting, iiifUrl(artworks[k].imageId, IMAGE_SIZE), slot, shared, isDisposed);
  });
  await Promise.all(loads);
}

/** Frame + picture plane at slot size with a neutral loading color. */
function createPainting(slot, artwork, shared) {
  const group = new Group();
  group.position.set(slot.x, slot.y, slot.z);
  group.rotation.y = slot.rotationY;
  const frame = new Mesh(shared.box, shared.frameMaterial);
  const material = new MeshBasicMaterial({ color: LOADING_COLOR, toneMapped: false });
  const picture = new Mesh(shared.plane, material);
  picture.position.z = PICTURE_OFFSET;
  group.add(frame, picture);
  const painting = {
    group, frame, picture, material, texture: null, artwork, slot,
    zoomTexture: null, zoomRequest: 0, baseMap: null, baseColor: LOADING_COLOR,
  };
  picture.userData.painting = painting;
  setPaintingSize(painting, { width: slot.maxWidth, height: slot.maxHeight });
  return painting;
}

/** Load one image; on success fit the painting to it, on failure show the placeholder. */
function loadTexture(painting, url, slot, shared, isDisposed) {
  return new Promise((resolve) => {
    shared.loader.load(
      url,
      (texture) => {
        if (isDisposed()) {
          texture.dispose();
          resolve();
          return;
        }
        texture.colorSpace = SRGBColorSpace;
        painting.texture = texture;
        painting.material.map = texture;
        painting.material.color.setHex(LOADED_COLOR);
        painting.material.needsUpdate = true;
        setPaintingSize(painting, fitInSlot(texture.image.width / texture.image.height, slot));
        resolve();
      },
      undefined,
      () => {
        if (!isDisposed()) {
          painting.material.map = shared.placeholder;
          painting.material.color.setHex(LOADED_COLOR);
          painting.material.needsUpdate = true;
        }
        resolve();
      },
    );
  });
}

/**
 * Paintings for all rooms, created one room at a time with loadRoom().
 * @param {import("three").Scene} scene Target scene.
 * @param {ReadonlyArray<{id:string,url:string}>} eras One entry per room (ERAS).
 * @param {object} options
 * @param {Map<string, Promise<object[]>>} options.eraCache Long-lived promise cache passed to every fetchEraArtworks call.
 * @param {(loadingRooms:number) => void} options.onLoadingChange Called with the number of rooms still loading.
 * @param {import("three").Mesh[]} options.pickBlockers Wall meshes with `userData.painting` = null: a pick
 *   that hits one first finds no painting, so paintings can't be picked through walls.
 * @returns {{loadRoom:(index:number) => void, getPickables:() => import("three").Mesh[],
 *   swapTexture:(painting:object) => void, restoreTexture:(painting:object) => void, dispose:() => void}}
 *   Each picture mesh in getPickables() has `userData.painting` = {artwork, slot, frame, picture, …};
 *   the pick blockers in it have `userData.painting` = null.
 */
export function createPaintings(scene, eras, { eraCache, onLoadingChange, pickBlockers }) {
  let disposed = false;
  const requested = new Set();
  const loading = new Set();
  const loader = new TextureLoader();
  loader.setCrossOrigin(CROSS_ORIGIN);
  const shared = {
    loader,
    plane: new PlaneGeometry(1, 1),
    box: new BoxGeometry(1, 1, 1),
    frameMaterial: new MeshLambertMaterial({ color: FRAME_COLOR }),
    placeholder: createPlaceholderTexture(),
    paintings: [],
    pickables: [...pickBlockers],
  };
  const isDisposed = () => disposed;

  function finishRoom(index) {
    loading.delete(index);
    if (!disposed) onLoadingChange(loading.size);
  }

  /**
   * Start loading a room's paintings; later calls for the same room do nothing.
   * A failed artwork request leaves the room empty (retry is SPEC-04b).
   */
  function loadRoom(index) {
    if (disposed || requested.has(index)) return;
    requested.add(index);
    loading.add(index);
    onLoadingChange(loading.size);
    const options = { scene, era: eras[index], roomIndex: index, eraCache, shared, isDisposed };
    loadRoomPaintings(options)
      .catch((error) => console.warn(`Gallery: could not load ${eras[index].label} artworks.`, error))
      .finally(() => finishRoom(index));
  }

  /** Pick blockers and the picture meshes of every painting created so far (live array; do not mutate). */
  function getPickables() {
    return shared.pickables;
  }

  /**
   * Load the 843 px image and show it on the painting (SPEC-03 behavior 4). A load that
   * finishes after restoreTexture() is disposed. A failed load keeps the current image.
   */
  function swapTexture(painting) {
    painting.zoomRequest += 1;
    const request = painting.zoomRequest;
    shared.loader.load(iiifUrl(painting.artwork.imageId, ZOOM_IMAGE_SIZE), (texture) => {
      if (disposed || request !== painting.zoomRequest) {
        texture.dispose();
        return;
      }
      texture.colorSpace = SRGBColorSpace;
      painting.baseMap = painting.material.map;
      painting.baseColor = painting.material.color.getHex();
      painting.zoomTexture = texture;
      painting.material.map = texture;
      painting.material.color.setHex(LOADED_COLOR);
      painting.material.needsUpdate = true;
    });
  }

  /**
   * Put the regular image back and dispose the 843 px texture. If the regular image
   * finished loading while zoomed, it already replaced the 843 px one and is kept.
   */
  function restoreTexture(painting) {
    painting.zoomRequest += 1;
    if (!painting.zoomTexture) return;
    if (painting.material.map === painting.zoomTexture) {
      painting.material.map = painting.baseMap;
      painting.material.color.setHex(painting.baseColor);
      painting.material.needsUpdate = true;
    }
    painting.baseMap = null;
    painting.zoomTexture.dispose();
    painting.zoomTexture = null;
  }

  function dispose() {
    disposed = true;
    for (const painting of shared.paintings) {
      scene.remove(painting.group);
      painting.material.dispose();
      painting.texture?.dispose();
      painting.zoomTexture?.dispose();
    }
    shared.pickables.length = 0;
    shared.plane.dispose();
    shared.box.dispose();
    shared.frameMaterial.dispose();
    shared.placeholder.dispose();
  }

  return { loadRoom, getPickables, swapTexture, restoreTexture, dispose };
}
