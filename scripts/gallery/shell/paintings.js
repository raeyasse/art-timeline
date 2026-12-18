// Framed paintings in each room's hanging slots (SPEC-02 behaviors 5 and 6).
// Artworks come from core/aic-api.js; slots and sizing from core/floor-plan.js.

import {
  CanvasTexture,
  Group,
  ImageBitmapLoader,
  Mesh,
  MeshBasicMaterial,
  PlaneGeometry,
  SRGBColorSpace,
  Texture,
  TextureLoader,
} from "three";
import { fetchEraArtworks, iiifUrl } from "../core/aic-api.js";
import { ERA_STYLES } from "../core/era-style.js";
import { fitInSlot, hangingSlots, ROOMS, slotCapacity } from "../core/floor-plan.js";
import { needsMat, paintingLayout } from "../core/frame-profiles.js";
import { createFrameShadows } from "./frame-shadows.js";
import { PICTURE_Z, createFrames } from "./frames.js";

const IMAGE_SIZE = "400,";
const ZOOM_IMAGE_SIZE = "843,";
const CROSS_ORIGIN = "anonymous";
const LOADING_COLOR = 0x8a8378;
const LOADED_COLOR = 0xffffff;
const PLACEHOLDER_CANVAS_WIDTH = 512;
const PLACEHOLDER_CANVAS_HEIGHT = 358;
const PLACEHOLDER_BACKGROUND = "#2a2724";
const PLACEHOLDER_TEXT_COLOR = "#cfc6b6";
const PLACEHOLDER_FONT = "300 40px 'Jost', Arial, sans-serif";
const PLACEHOLDER_TEXT = "Image unavailable";
/** Maximum painting texture uploads / frame rebuilds per animation frame to prevent micro-stutters. */
const MAX_UPLOADS_PER_FRAME = 2;
/** SPEC-15 rehang: pictures fade out, swap, and fade back in as each new image arrives. */
const REHANG_FADE_MS = 450;

/** Close any live ImageBitmap backing a texture before disposing GPU resources. */
function disposeTexture(texture) {
  if (!texture) return;
  texture.onUpdate = null;
  if (texture.image?.close) {
    texture.image.close();
    texture.image = null;
  }
  texture.dispose();
}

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

/**
 * Size a painting for an image shape so it fills its slot (SPEC-09c), lay out picture, mat and
 * frame, hang it at its final height, place its shadow and publish the result.
 * `painting.placement` is the final outer rect (see createPaintings); `painting.slot` follows the
 * hanging height so zooming aims at the picture's center.
 */
function setPaintingSize(painting, aspect, shared) {
  const size = fitInSlot(aspect, painting.baseSlot);
  const layout = paintingLayout({
    style: painting.style,
    hasMat: needsMat(painting.artwork.artworkType),
    pictureWidth: size.width,
    pictureHeight: size.height,
    preferredY: painting.baseSlot.y,
  });
  painting.picture.scale.set(layout.pictureWidth, layout.pictureHeight, 1);
  shared.frames.apply(painting.parts, layout);
  painting.group.position.y = layout.centerY;
  painting.slot = { ...painting.baseSlot, y: layout.centerY };
  painting.placement = layout;
  shared.shadows.set(painting.shadowIndex, painting.baseSlot, layout);
}

/** Load via standard TextureLoader (fallback when ImageBitmapLoader is unavailable or unsupported). */
function loadViaTextureLoader(url, shared, onLoad, onError) {
  shared.loader.load(
    url,
    (texture) => {
      texture.colorSpace = SRGBColorSpace;
      onLoad(texture);
    },
    undefined,
    onError,
  );
}

/**
 * Decode an image off the main thread via ImageBitmapLoader when supported, falling back to
 * TextureLoader if unavailable or if the browser rejects `{ imageOrientation: "flipY" }`.
 */
function loadImageTexture(url, shared, onLoad, onError) {
  if (shared.bitmapLoader) {
    shared.bitmapLoader.load(
      url,
      (bitmap) => {
        const texture = new Texture(bitmap);
        texture.colorSpace = SRGBColorSpace;
        texture.flipY = false;
        texture.needsUpdate = true;
        texture.onUpdate = () => {
          if (texture.image?.close) {
            texture.image.close();
            texture.image = null;
            texture.userData.bitmapClosed = true;
          }
          texture.onUpdate = null;
        };
        onLoad(texture);
      },
      undefined,
      (error) => {
        if (error && (error.name === "TypeError" || error.name === "NotSupportedError")) {
          shared.bitmapLoader = null;
        }
        loadViaTextureLoader(url, shared, onLoad, onError);
      },
    );
    return;
  }
  loadViaTextureLoader(url, shared, onLoad, onError);
}

/**
 * Create, place and add the paintings of one room, then load their textures.
 * Fetch and texture errors are contained here; they never reach the render loop.
 */
async function loadRoomPaintings({ scene, era, roomIndex, eraCache, shared, isDisposed }) {
  const capacity = slotCapacity(roomIndex);
  const artworks = await fetchEraArtworks(era, { cache: eraCache, max: capacity, page: shared.getPage(roomIndex) });
  if (isDisposed()) return;
  const slots = hangingSlots(roomIndex, Math.min(capacity, artworks.length));
  const loads = slots.map((slot, k) => {
    const painting = createPainting(slot, artworks[k], era, shared, roomIndex);
    scene.add(painting.group);
    shared.paintings.push(painting);
    shared.pickables.push(painting.picture);
    return loadTexture(painting, iiifUrl(artworks[k].imageId, IMAGE_SIZE), shared, isDisposed);
  });
  await Promise.all(loads);
}

/** Frame + picture plane at slot size with a neutral loading color. */
function createPainting(slot, artwork, era, shared, roomIndex) {
  const group = new Group();
  group.position.set(slot.x, slot.y, slot.z);
  group.rotation.y = slot.rotationY;
  const parts = shared.frames.create();
  const material = new MeshBasicMaterial({ color: LOADING_COLOR, toneMapped: false });
  const picture = new Mesh(shared.plane, material);
  picture.position.z = PICTURE_Z;
  group.add(parts.group, picture);
  const painting = {
    group, frame: parts.group, parts, picture, material, texture: null, artwork, slot, baseSlot: slot,
    style: ERA_STYLES[era.id].frameStyle, placement: null,
    zoomTexture: null, zoomRequest: 0, baseMap: null, baseColor: LOADING_COLOR,
    shadowIndex: shared.shadows.add(),
    roomIndex, hang: 0, fade: null,
  };
  picture.userData.painting = painting;
  setPaintingSize(painting, slot.maxWidth / slot.maxHeight, shared);
  return painting;
}

/** Load one image and enqueue its GPU upload/frame resize so frames stay smooth. */
function loadTexture(painting, url, shared, isDisposed) {
  // A rehang bumps painting.hang; images requested for an older hang are dropped.
  const hang = painting.hang;
  const isStale = () => isDisposed() || painting.hang !== hang;
  return new Promise((resolve) => {
    loadImageTexture(
      url,
      shared,
      (texture) => {
        if (isStale()) {
          disposeTexture(texture);
          resolve();
          return;
        }
        shared.uploadQueue.push({
          apply: () => {
            if (isStale()) {
              disposeTexture(texture);
              return;
            }
            const aspect = texture.image.width / texture.image.height;
            painting.texture = texture;
            painting.material.map = texture;
            painting.material.color.setHex(LOADED_COLOR);
            painting.material.needsUpdate = true;
            setPaintingSize(painting, aspect, shared);
            shared.onSized(painting);
            if (painting.hang > 0) fadePicture(painting, 1);
          },
          cancel: () => disposeTexture(texture),
        });
        resolve();
      },
      () => {
        if (!isStale()) {
          shared.uploadQueue.push({
            apply: () => {
              if (isStale()) return;
              painting.material.map = shared.placeholder;
              painting.material.color.setHex(LOADED_COLOR);
              painting.material.needsUpdate = true;
              shared.onSized(painting);
              if (painting.hang > 0) fadePicture(painting, 1);
            },
            cancel: () => {},
          });
        }
        resolve();
      },
    );
  });
}

/** Start fading a picture to opacity `to` (0 or 1); flushUploads() steps it. */
function fadePicture(painting, to) {
  const { material } = painting;
  if (!material.transparent) {
    material.transparent = true;
    material.needsUpdate = true;
  }
  painting.fade = { from: material.opacity, to, start: performance.now() };
}

/** Step one picture's fade; opaque again once fully faded in. */
function stepFade(painting, now) {
  const { fade, material } = painting;
  const t = Math.min(1, (now - fade.start) / REHANG_FADE_MS);
  material.opacity = fade.from + (fade.to - fade.from) * t;
  if (t < 1) return;
  painting.fade = null;
  if (fade.to === 1) {
    material.transparent = false;
    material.needsUpdate = true;
  }
}

/**
 * Paintings for all rooms, created one room at a time with loadRoom().
 * @param {import("three").Scene} scene Target scene.
 * @param {ReadonlyArray<{id:string,url:string}>} eras One entry per room (ERAS).
 * @param {object} options
 * @param {Map<string, Promise<object[]>>} options.eraCache Long-lived promise cache passed to every fetchEraArtworks call.
 * @param {(loadingRooms:number) => void} options.onLoadingChange Called with the number of rooms still loading.
 * @param {(painting:object) => void} [options.onSized] Called once per painting when its final size is known
 *   (texture loaded, or the placeholder shown after a failure); read `painting.placement` or getPlacement().
 * @param {(roomIndex:number) => number} [options.getPage] Page of the era's ranked list a room hangs (SPEC-15).
 * @param {(painting:object) => void} [options.onHidden] Called when a rehang leaves a slot empty.
 * @param {import("three").Mesh[]} options.pickBlockers Wall meshes with `userData.painting` = null: a pick
 *   that hits one first finds no painting, so paintings can't be picked through walls.
 * @returns {{loadRoom:(index:number) => void, rehangRoom:(index:number, artworks:object[]) => Promise<void>,
 *   flushUploads:() => void, onContextRestored:() => void,
 *   getPickables:() => import("three").Mesh[], getPlacement:(painting:object) => object,
 *   swapTexture:(painting:object) => void, restoreTexture:(painting:object) => void, dispose:() => void}}
 */
export function createPaintings(scene, eras, {
  eraCache, onLoadingChange, pickBlockers, onSized = () => {}, getPage = () => 1, onHidden = () => {},
}) {
  let disposed = false;
  const requested = new Set();
  const loading = new Set();
  const loader = new TextureLoader();
  loader.setCrossOrigin(CROSS_ORIGIN);
  let bitmapLoader = null;
  if (typeof createImageBitmap === "function") {
    bitmapLoader = new ImageBitmapLoader();
    bitmapLoader.setCrossOrigin(CROSS_ORIGIN);
    bitmapLoader.setOptions({ imageOrientation: "flipY" });
  }
  const shared = {
    loader,
    bitmapLoader,
    plane: new PlaneGeometry(1, 1),
    frames: createFrames(),
    shadows: createFrameShadows(scene, ROOMS.reduce((sum, room) => sum + slotCapacity(room.index), 0)),
    onSized,
    getPage,
    placeholder: createPlaceholderTexture(),
    paintings: [],
    pickables: [...pickBlockers],
    uploadQueue: [],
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

  /** Drain up to MAX_UPLOADS_PER_FRAME queued texture applications per animation frame. */
  function flushUploads() {
    const now = performance.now();
    for (const painting of shared.paintings) if (painting.fade) stepFade(painting, now);
    let count = 0;
    while (count < MAX_UPLOADS_PER_FRAME && shared.uploadQueue.length > 0) {
      shared.uploadQueue.shift().apply();
      count += 1;
    }
  }

  /**
   * After a WebGL context loss and restoration, re-request any painting texture whose
   * ImageBitmap was already closed post-upload so Three.js can re-upload it cleanly.
   */
  function onContextRestored() {
    if (disposed) return;
    for (const painting of shared.paintings) {
      const oldTexture = painting.texture;
      if (oldTexture?.userData?.bitmapClosed) {
        loadImageTexture(
          iiifUrl(painting.artwork.imageId, IMAGE_SIZE),
          shared,
          (nextTexture) => {
            if (disposed || painting.texture !== oldTexture) {
              disposeTexture(nextTexture);
              return;
            }
            shared.uploadQueue.push({
              apply: () => {
                if (disposed || painting.texture !== oldTexture) {
                  disposeTexture(nextTexture);
                  return;
                }
                painting.texture = nextTexture;
                if (painting.material.map === oldTexture) {
                  painting.material.map = nextTexture;
                  painting.material.needsUpdate = true;
                }
                if (painting.baseMap === oldTexture) painting.baseMap = nextTexture;
                disposeTexture(oldTexture);
              },
              cancel: () => disposeTexture(nextTexture),
            });
          },
          () => {},
        );
      }

      const oldZoom = painting.zoomTexture;
      if (oldZoom?.userData?.bitmapClosed) {
        const request = painting.zoomRequest;
        loadImageTexture(
          iiifUrl(painting.artwork.imageId, ZOOM_IMAGE_SIZE),
          shared,
          (nextTexture) => {
            if (disposed || request !== painting.zoomRequest || painting.zoomTexture !== oldZoom) {
              disposeTexture(nextTexture);
              return;
            }
            painting.zoomTexture = nextTexture;
            if (painting.material.map === oldZoom) {
              painting.material.map = nextTexture;
              painting.material.needsUpdate = true;
            }
            disposeTexture(oldZoom);
          },
          () => {},
        );
      }
    }
  }

  /** Pick blockers and the picture meshes of every painting created so far (live array; do not mutate). */
  function getPickables() {
    return shared.pickables;
  }

  /**
   * SPEC-15: hang `artworks` in a room that is already hung. Its pictures fade out, then each slot
   * takes the next artwork and fades back in when its image arrives; slots left over are hidden.
   * @param {number} index Room index.
   * @param {object[]} artworks The room's new selection (fetchEraArtworks).
   * @returns {Promise<void>} Resolves once the new images have been requested.
   */
  function rehangRoom(index, artworks) {
    const room = shared.paintings.filter((painting) => painting.roomIndex === index);
    for (const painting of room) fadePicture(painting, 0);
    return new Promise((resolve) => {
      setTimeout(() => {
        if (disposed) {
          resolve();
          return;
        }
        room.forEach((painting, k) => {
          painting.hang += 1;
          restoreTexture(painting);
          disposeTexture(painting.texture);
          painting.texture = null;
          painting.material.map = null;
          painting.material.color.setHex(LOADING_COLOR);
          painting.material.needsUpdate = true;
          const artwork = artworks[k];
          const pickIndex = shared.pickables.indexOf(painting.picture);
          if (!artwork) {
            painting.group.visible = false;
            if (pickIndex !== -1) shared.pickables.splice(pickIndex, 1);
            onHidden(painting);
            return;
          }
          painting.artwork = artwork;
          painting.group.visible = true;
          if (pickIndex === -1) shared.pickables.push(painting.picture);
          loadTexture(painting, iiifUrl(artwork.imageId, IMAGE_SIZE), shared, isDisposed);
        });
        resolve();
      }, REHANG_FADE_MS);
    });
  }

  /** Final outer rect of a painting (see the function JSDoc). */
  function getPlacement(painting) {
    return painting.placement;
  }

  /**
   * Load the 843 px image and show it on the painting (SPEC-03 behavior 4). A load that
   * finishes after restoreTexture() is disposed. A failed load keeps the current image.
   */
  function swapTexture(painting) {
    painting.zoomRequest += 1;
    const request = painting.zoomRequest;
    loadImageTexture(
      iiifUrl(painting.artwork.imageId, ZOOM_IMAGE_SIZE),
      shared,
      (texture) => {
        if (disposed || request !== painting.zoomRequest) {
          disposeTexture(texture);
          return;
        }
        painting.baseMap = painting.material.map;
        painting.baseColor = painting.material.color.getHex();
        painting.zoomTexture = texture;
        painting.material.map = texture;
        painting.material.color.setHex(LOADED_COLOR);
        painting.material.needsUpdate = true;
      },
      () => {},
    );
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
    disposeTexture(painting.zoomTexture);
    painting.zoomTexture = null;
  }

  function dispose() {
    disposed = true;
    for (const entry of shared.uploadQueue) entry.cancel();
    shared.uploadQueue.length = 0;
    for (const painting of shared.paintings) {
      scene.remove(painting.group);
      shared.frames.release(painting.parts);
      painting.material.dispose();
      disposeTexture(painting.texture);
      disposeTexture(painting.zoomTexture);
    }
    shared.plane.dispose();
    shared.frames.dispose();
    shared.shadows.dispose();
    shared.placeholder.dispose();
  }

  return {
    loadRoom, rehangRoom, flushUploads, onContextRestored, getPickables, getPlacement, swapTexture, restoreTexture, dispose,
  };
}
