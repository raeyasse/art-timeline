// Camera mode (SPEC-17, ADR-016): a waist-level, square-format camera. C raises it; C or Esc lowers
// it. Scroll zooms, click or Space shoots exactly the square window, F opens the contact sheet.
// The film button (left of the camera button) opens the contact sheet from anywhere in the gallery.
// Photos go on a 10-exposure roll in IndexedDB; if storage is blocked they live until the page closes.
// The viewfinder is drawn in SVG (no images, no brand names); the HUD hides while the camera is up.

import { ROLL_DB, canShoot, counterText, photoFileName } from "../core/camera-roll.js";
import { captureRect, capturePixelRatio, squareWindow, zoomFov } from "../core/viewfinder.js";
import { isSoundOn } from "../core/sound.js";

const CAMERA_KEY = "c";
const SHEET_KEY = "f";
const ACTIVE_CLASS = "is-camera";
const SVG_NS = "http://www.w3.org/2000/svg";
/** The hood's opening, as a multiple of the square window. */
const HOOD_SCALE = 1.24;
/** How fast the lens eases to the scrolled field of view (per second). */
const ZOOM_EASE = 9;
const JPEG_QUALITY = 0.9;
const FLASH_MS = 260;
const NOT_KEPT_TEXT = "Photos can't be saved in this browser mode: they'll be gone when you leave.";
const BUTTON_LABEL = "Camera (C)";
const FILM_LABEL = "Your photos";
const BACK_TO_CAMERA = "Back to camera";
const BACK_TO_GALLERY = "Back to the gallery";
const EMPTY_WITH_CAMERA = "No photos yet. Click to shoot.";
const EMPTY_IN_GALLERY = "No photos yet. Press C to raise the camera.";

function element(tag, className, text = "") {
  const node = document.createElement(tag);
  if (className) node.className = className;
  node.textContent = text;
  return node;
}

function svg(tag, attributes = {}) {
  const node = document.createElementNS(SVG_NS, tag);
  for (const [name, value] of Object.entries(attributes)) node.setAttribute(name, String(value));
  return node;
}

function button(className, text) {
  const node = element("button", className, text);
  node.type = "button";
  return node;
}

/** The roll: IndexedDB, or a list in memory when storage is blocked (private mode). */
function openRoll() {
  const memory = [];
  let nextId = 1;
  const fallback = {
    kept: false,
    all: async () => memory.slice(),
    add: async (photo) => { memory.push({ ...photo, id: nextId++ }); },
    remove: async (id) => { memory.splice(memory.findIndex((p) => p.id === id), 1); },
  };
  const ready = new Promise((resolve) => {
    let request;
    try {
      request = indexedDB.open(ROLL_DB.name, ROLL_DB.version);
    } catch {
      resolve(fallback);
      return;
    }
    request.onupgradeneeded = () => {
      if (!request.result.objectStoreNames.contains(ROLL_DB.store)) {
        request.result.createObjectStore(ROLL_DB.store, { keyPath: "id", autoIncrement: true });
      }
    };
    request.onerror = () => resolve(fallback);
    request.onblocked = () => resolve(fallback);
    request.onsuccess = () => {
      const db = request.result;
      const run = (mode, action) => new Promise((done, fail) => {
        const tx = db.transaction(ROLL_DB.store, mode);
        const result = action(tx.objectStore(ROLL_DB.store));
        tx.oncomplete = () => done(result?.result);
        tx.onerror = () => fail(tx.error);
      });
      resolve({
        kept: true,
        all: () => run("readonly", (store) => store.getAll()),
        add: (photo) => run("readwrite", (store) => store.add(photo)),
        remove: (id) => run("readwrite", (store) => store.delete(id)),
      });
    };
  });
  return ready;
}

/** A short mechanical shutter: two filtered noise clicks. Silent when the sound is off. */
let audio = null;
function playShutter() {
  if (!isSoundOn(document.documentElement.dataset.sound)) return;
  try {
    audio ??= new AudioContext();
    const now = audio.currentTime;
    const length = Math.floor(audio.sampleRate * 0.03);
    const buffer = audio.createBuffer(1, length, audio.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / length) ** 3;
    for (const [at, gain, freq] of [[0, 0.5, 2400], [0.075, 0.35, 1500]]) {
      const source = audio.createBufferSource();
      source.buffer = buffer;
      const filter = audio.createBiquadFilter();
      filter.type = "bandpass";
      filter.frequency.value = freq;
      filter.Q.value = 0.9;
      const level = audio.createGain();
      level.gain.value = gain;
      source.connect(filter).connect(level).connect(audio.destination);
      source.start(now + at);
    }
  } catch {
    // No Web Audio: the flash is enough.
  }
}

/**
 * Draw the camera top around the square window: leatherette body, chrome hood rim, the hood's
 * inner walls falling to the ground glass, and the glass's faint guides.
 * @param {SVGSVGElement} drawing
 * @param {{left:number, top:number, size:number}} frame
 */
function drawCamera(drawing, frame) {
  drawing.replaceChildren();
  const width = window.innerWidth;
  const height = window.innerHeight;
  drawing.setAttribute("viewBox", `0 0 ${width} ${height}`);
  const cx = frame.left + frame.size / 2;
  const cy = frame.top + frame.size / 2;
  const hood = frame.size * HOOD_SCALE;
  const h = { left: cx - hood / 2, top: cy - hood / 2, right: cx + hood / 2, bottom: cy + hood / 2 };
  const w = { left: frame.left, top: frame.top, right: frame.left + frame.size, bottom: frame.top + frame.size };

  const defs = svg("defs");
  const grain = svg("filter", { id: "vf-leather", x: 0, y: 0, width: 1, height: 1 });
  grain.append(
    svg("feTurbulence", { type: "fractalNoise", baseFrequency: 1.4, numOctaves: 2, seed: 4, result: "noise" }),
    svg("feColorMatrix", { in: "noise", type: "matrix", values: "0 0 0 0 0.03  0 0 0 0 0.028  0 0 0 0 0.026  0 0 0 0.75 0", result: "pebble" }),
    svg("feComposite", { in: "pebble", in2: "SourceGraphic", operator: "atop" }),
  );
  const brushed = svg("filter", { id: "vf-brushed", x: 0, y: 0, width: 1, height: 1 });
  brushed.append(
    svg("feTurbulence", { type: "fractalNoise", baseFrequency: "0.002 0.9", numOctaves: 1, seed: 2, result: "lines" }),
    svg("feColorMatrix", { in: "lines", type: "matrix", values: "0 0 0 0 1  0 0 0 0 1  0 0 0 0 1  0 0 0 0.1 0", result: "sheen" }),
    svg("feComposite", { in: "sheen", in2: "SourceGraphic", operator: "atop" }),
  );
  const chrome = svg("linearGradient", { id: "vf-chrome", x1: 0, y1: 0, x2: 1, y2: 1 });
  [["0", "#c9c7c2"], ["0.3", "#6f6d69"], ["0.5", "#d8d6d1"], ["0.72", "#5f5d5a"], ["1", "#a9a7a2"]]
    .forEach(([offset, color]) => chrome.append(svg("stop", { offset, "stop-color": color })));
  const glass = svg("radialGradient", { id: "vf-glass", cx: 0.5, cy: 0.5, r: 0.72 });
  [["0.5", "rgba(0,0,0,0)"], ["1", "rgba(0,0,0,0.5)"]]
    .forEach(([offset, color]) => glass.append(svg("stop", { offset, "stop-color": color })));
  defs.append(grain, brushed, chrome, glass);
  drawing.append(defs);

  // Body: leatherette everywhere outside the hood.
  const outside = `M0 0H${width}V${height}H0Z M${h.left} ${h.top}V${h.bottom}H${h.right}V${h.top}Z`;
  drawing.append(svg("path", { d: outside, fill: "#191816", filter: "url(#vf-leather)", "fill-rule": "evenodd" }));
  const shade = svg("radialGradient", { id: "vf-shade", cx: 0.5, cy: 0.5, r: 0.75 });
  [["0.45", "rgba(0,0,0,0)"], ["1", "rgba(0,0,0,0.55)"]]
    .forEach(([offset, color]) => shade.append(svg("stop", { offset, "stop-color": color })));
  defs.append(shade);
  drawing.append(svg("path", { d: outside, fill: "url(#vf-shade)", "fill-rule": "evenodd" }));
  // Hood inner walls: four trapezoids from the rim down to the glass, lit from the top.
  const walls = [
    [[h.left, h.top], [h.right, h.top], [w.right, w.top], [w.left, w.top], "#1d1c1a"],
    [[h.right, h.top], [h.right, h.bottom], [w.right, w.bottom], [w.right, w.top], "#121110"],
    [[h.right, h.bottom], [h.left, h.bottom], [w.left, w.bottom], [w.right, w.bottom], "#0a0908"],
    [[h.left, h.bottom], [h.left, h.top], [w.left, w.top], [w.left, w.bottom], "#171614"],
  ];
  for (const [a, b, c, d, fill] of walls) {
    drawing.append(svg("path", { d: `M${a} L${b} L${c} L${d} Z`, fill, stroke: fill, "stroke-width": 0.5 }));
  }
  // A faint sheen where the walls fold, and a lip of light on the top wall.
  drawing.append(
    svg("path", { d: `M${h.left} ${h.top} L${w.left} ${w.top} M${h.right} ${h.top} L${w.right} ${w.top}`, stroke: "rgba(255,255,255,0.07)", "stroke-width": 1 }),
    svg("line", { x1: h.left, y1: h.top + 1.5, x2: h.right, y2: h.top + 1.5, stroke: "rgba(255,255,255,0.12)", "stroke-width": 1 }),
  );
  // Chrome rim around the hood opening, with a soft bevel.
  const rim = Math.max(4, frame.size * 0.012);
  drawing.append(
    svg("rect", {
      x: h.left - rim, y: h.top - rim, width: hood + rim * 2, height: hood + rim * 2, rx: rim * 0.9,
      fill: "none", stroke: "url(#vf-chrome)", "stroke-width": rim * 2, filter: "url(#vf-brushed)",
    }),
    svg("rect", {
      x: h.left - 0.5, y: h.top - 0.5, width: hood + 1, height: hood + 1,
      fill: "none", stroke: "rgba(0,0,0,0.55)", "stroke-width": 1.5,
    }),
    svg("rect", {
      x: h.left - rim * 2, y: h.top - rim * 2, width: hood + rim * 4, height: hood + rim * 4, rx: rim * 1.6,
      fill: "none", stroke: "rgba(255,255,255,0.08)", "stroke-width": 1,
    }),
  );
  // Ground glass: thin black mask edge, vignette, rule-of-thirds guides and a centre circle.
  drawing.append(
    svg("rect", { x: w.left, y: w.top, width: frame.size, height: frame.size, fill: "url(#vf-glass)" }),
    svg("rect", { x: w.left, y: w.top, width: frame.size, height: frame.size, fill: "none", stroke: "#0b0a09", "stroke-width": 3 }),
  );
  const third = frame.size / 3;
  const guides = svg("g", { stroke: "rgba(255,255,255,0.22)", "stroke-width": 0.75 });
  for (const i of [1, 2]) {
    guides.append(
      svg("line", { x1: w.left + third * i, y1: w.top, x2: w.left + third * i, y2: w.bottom }),
      svg("line", { x1: w.left, y1: w.top + third * i, x2: w.right, y2: w.top + third * i }),
    );
  }
  guides.append(svg("circle", { cx, cy, r: frame.size * 0.07, fill: "none" }));
  drawing.append(guides);
}

/**
 * Create camera mode.
 * @param {object} options
 * @param {HTMLElement} options.root #gallery-root.
 * @param {HTMLElement} options.hudContainer #gallery-hud (the camera button goes in its corner).
 * @param {import("three").WebGLRenderer} options.renderer
 * @param {import("three").Scene} options.scene
 * @param {import("three").PerspectiveCamera} options.camera
 * @param {() => boolean} options.canRaise Whether the camera may come up now (walking, nothing else open).
 * @param {() => string} options.getEraLabel The current room's era, for file names.
 * @param {() => void} options.requestLock Re-captures the mouse (from a click).
 * @returns {{isActive:() => boolean, isSheetOpen:() => boolean, update:(dt:number) => void,
 *   lower:() => void, dispose:() => void}} isActive is true while the camera is up or the
 *   contact sheet is open (no zoom, map or orb then).
 */
export function createCamera({ root, hudContainer, renderer, scene, camera, canRaise, getEraLabel, requestLock }) {
  const canvas = renderer.domElement;
  const rollReady = openRoll();
  let photos = [];
  let active = false;
  let sheetOpen = false;
  let releasingForSheet = false;
  let baseFov = camera.fov;
  let targetFov = camera.fov;
  let frame = squareWindow({ width: window.innerWidth, height: window.innerHeight });

  const cameraButton = button("gallery-camera-button");
  cameraButton.setAttribute("aria-label", BUTTON_LABEL);
  cameraButton.title = BUTTON_LABEL;
  const icon = svg("svg", { viewBox: "0 0 24 24", "aria-hidden": "true" });
  icon.append(
    svg("rect", { x: 5, y: 6, width: 14, height: 13, rx: 1.5 }),
    svg("path", { d: "M7 6V4h10v2" }),
    svg("circle", { cx: 12, cy: 13, r: 3.6 }),
  );
  cameraButton.append(icon);
  // Film button: a strip of film with sprocket holes, and how many photos are on the roll.
  const filmButton = button("gallery-film-button");
  filmButton.setAttribute("aria-label", FILM_LABEL);
  filmButton.title = FILM_LABEL;
  const film = svg("svg", { viewBox: "0 0 24 24", "aria-hidden": "true" });
  film.append(
    svg("rect", { x: 4, y: 3, width: 16, height: 18, rx: 1.5 }),
    svg("rect", { x: 8, y: 7.5, width: 8, height: 9, rx: 0.5 }),
    ...[5.5, 9.5, 13.5, 17.5].flatMap((y) => [
      svg("rect", { x: 5.2, y, width: 1.4, height: 1.6, class: "hole" }),
      svg("rect", { x: 17.4, y, width: 1.4, height: 1.6, class: "hole" }),
    ]),
  );
  const filmCount = element("span", "gallery-film-count");
  filmCount.setAttribute("aria-hidden", "true");
  filmButton.append(film, filmCount);
  hudContainer.append(filmButton, cameraButton);

  const layer = element("div", "gallery-camera");
  layer.hidden = true;
  const drawing = svg("svg", { class: "gallery-camera-body", "aria-hidden": "true" });
  const counter = button("gallery-camera-counter", "");
  counter.title = "Contact sheet (F)";
  const note = element("p", "gallery-camera-note");
  note.setAttribute("role", "status");
  const flash = element("div", "gallery-camera-flash");
  layer.append(drawing, flash, counter, note);

  const sheet = element("div", "gallery-contact-sheet");
  sheet.setAttribute("role", "dialog");
  sheet.setAttribute("aria-label", "Contact sheet");
  sheet.hidden = true;
  const sheetHead = element("div", "gallery-contact-head");
  const sheetTitle = element("h2", "gallery-contact-title", "Contact sheet");
  const sheetBack = button("gallery-contact-back", BACK_TO_CAMERA);
  sheetHead.append(sheetTitle, sheetBack);
  const grid = element("ul", "gallery-contact-grid");
  const empty = element("p", "gallery-contact-empty", EMPTY_WITH_CAMERA);
  sheet.append(sheetHead, grid, empty);
  root.append(layer, sheet);

  /** Object URLs for the sheet's thumbnails, revoked when it closes. */
  let urls = [];

  function layout() {
    frame = squareWindow({ width: window.innerWidth, height: window.innerHeight });
    drawCamera(drawing, frame);
    // The counter reads in the glass's bottom-right corner; the storage note along its top.
    counter.style.left = `${frame.left + frame.size - 12}px`;
    counter.style.top = `${frame.top + frame.size - 40}px`;
    note.style.top = `${frame.top + 14}px`;
  }

  function showCount() {
    counter.textContent = counterText(photos.length);
    counter.classList.toggle("is-full", !canShoot(photos.length));
    filmCount.textContent = photos.length > 0 ? String(photos.length) : "";
    filmButton.setAttribute("aria-label", `${FILM_LABEL} (${photos.length} of 10)`);
  }

  rollReady.then(async (roll) => {
    try {
      photos = await roll.all();
    } catch {
      photos = [];
    }
    if (!roll.kept) note.textContent = NOT_KEPT_TEXT;
    showCount();
  });

  function raise() {
    if (active || !canRaise()) return;
    active = true;
    baseFov = camera.fov;
    targetFov = camera.fov;
    layout();
    showCount();
    layer.hidden = false;
    root.classList.add(ACTIVE_CLASS);
  }

  function lower() {
    if (!active) return;
    closeSheet();
    active = false;
    camera.fov = baseFov;
    camera.updateProjectionMatrix();
    layer.hidden = true;
    root.classList.remove(ACTIVE_CLASS);
  }

  async function shoot() {
    if (!active || sheetOpen) return;
    if (!canShoot(photos.length)) {
      counter.classList.remove("is-nudged");
      void counter.offsetWidth;
      counter.classList.add("is-nudged");
      return;
    }
    const pixelRatio = renderer.getPixelRatio();
    const ratio = capturePixelRatio(frame.size, pixelRatio);
    if (ratio !== pixelRatio) renderer.setPixelRatio(ratio);
    renderer.render(scene, camera);
    const rect = captureRect(frame, ratio);
    const out = document.createElement("canvas");
    out.width = rect.size;
    out.height = rect.size;
    out.getContext("2d").drawImage(canvas, rect.x, rect.y, rect.size, rect.size, 0, 0, rect.size, rect.size);
    if (ratio !== pixelRatio) renderer.setPixelRatio(pixelRatio);
    flash.classList.remove("is-firing");
    void flash.offsetWidth;
    flash.classList.add("is-firing");
    playShutter();
    const photo = { era: getEraLabel(), takenAt: Date.now() };
    photos.push(photo);
    showCount();
    const blob = await new Promise((resolve) => out.toBlob(resolve, "image/jpeg", JPEG_QUALITY));
    if (!blob) {
      photos.splice(photos.indexOf(photo), 1);
      showCount();
      return;
    }
    photo.blob = blob;
    const roll = await rollReady;
    try {
      await roll.add({ blob, era: photo.era, takenAt: photo.takenAt });
      photos = await roll.all();
    } catch {
      note.textContent = NOT_KEPT_TEXT;
    }
    showCount();
  }

  function renderSheet() {
    urls.forEach((url) => URL.revokeObjectURL(url));
    urls = [];
    grid.replaceChildren();
    empty.hidden = photos.length > 0;
    photos.forEach((photo, index) => {
      if (!photo.blob) return;
      const url = URL.createObjectURL(photo.blob);
      urls.push(url);
      const item = element("li", "gallery-contact-item");
      const image = element("img", "gallery-contact-photo");
      image.src = url;
      image.alt = `Photo ${index + 1}, ${photo.era}`;
      const number = element("span", "gallery-contact-number", String(index + 1));
      const actions = element("div", "gallery-contact-actions");
      const download = element("a", "gallery-contact-action", "Download");
      download.href = url;
      download.download = photoFileName(photo.era, new Date(photo.takenAt), index + 1);
      const remove = button("gallery-contact-action", "Delete");
      remove.addEventListener("click", () => confirmDelete(actions, photo));
      actions.append(download, remove);
      item.append(image, number, actions);
      grid.append(item);
    });
  }

  /** In-sheet confirm: "Delete this photo? Yes · No". */
  function confirmDelete(actions, photo) {
    const question = element("span", "gallery-contact-question", "Delete?");
    const yes = button("gallery-contact-action is-danger", "Yes");
    const no = button("gallery-contact-action", "No");
    yes.addEventListener("click", async () => {
      const roll = await rollReady;
      try {
        if (photo.id !== undefined) await roll.remove(photo.id);
        photos = await roll.all();
      } catch {
        photos = photos.filter((p) => p !== photo);
      }
      showCount();
      renderSheet();
    });
    no.addEventListener("click", renderSheet);
    actions.replaceChildren(question, yes, no);
    no.focus();
  }

  /** Open the contact sheet: from the raised camera (F, the counter) or the film button. */
  function openSheet() {
    if (sheetOpen || (!active && !canRaise())) return;
    sheetOpen = true;
    sheetBack.textContent = active ? BACK_TO_CAMERA : BACK_TO_GALLERY;
    empty.textContent = active ? EMPTY_WITH_CAMERA : EMPTY_IN_GALLERY;
    if (document.pointerLockElement) {
      releasingForSheet = true;
      document.exitPointerLock();
    }
    renderSheet();
    sheet.hidden = false;
    root.classList.add("is-contact-sheet");
    sheetBack.focus();
  }

  function closeSheet() {
    if (!sheetOpen) return;
    sheetOpen = false;
    sheet.hidden = true;
    root.classList.remove("is-contact-sheet");
    urls.forEach((url) => URL.revokeObjectURL(url));
    urls = [];
  }

  /** Lock changes: losing the mouse (Esc) lowers the camera, unless the sheet took it. */
  function handleLock() {
    const locked = document.pointerLockElement === canvas;
    if (locked) {
      releasingForSheet = false;
      return;
    }
    if (releasingForSheet) return;
    if (!sheetOpen) lower();
  }

  const handleKeyDown = (event) => {
    if (event.ctrlKey || event.metaKey || event.altKey || root.hidden || event.repeat) return;
    const key = event.key.toLowerCase();
    if (sheetOpen) {
      if (event.key !== "Escape") return;
      if (active) lower();
      else closeSheet();
      return;
    }
    if (key === CAMERA_KEY) {
      if (active) lower();
      else raise();
    } else if (active && key === SHEET_KEY) {
      openSheet();
    } else if (active && event.code === "Space") {
      event.preventDefault();
      shoot();
    }
  };

  const handleClick = () => {
    if (active && !sheetOpen && document.pointerLockElement === canvas) shoot();
  };

  const handleWheel = (event) => {
    if (!active || sheetOpen) return;
    event.preventDefault();
    targetFov = zoomFov(targetFov, event.deltaY);
  };

  const handleResize = () => {
    if (active) layout();
  };

  cameraButton.addEventListener("click", () => {
    if (active) {
      lower();
      return;
    }
    raise();
    requestLock();
  });
  counter.addEventListener("click", openSheet);
  filmButton.addEventListener("click", openSheet);
  sheetBack.addEventListener("click", () => {
    closeSheet();
    requestLock();
  });
  document.addEventListener("keydown", handleKeyDown);
  document.addEventListener("pointerlockchange", handleLock);
  canvas.addEventListener("click", handleClick);
  canvas.addEventListener("wheel", handleWheel, { passive: false });
  window.addEventListener("resize", handleResize);

  function update(dt) {
    if (!active || Math.abs(camera.fov - targetFov) < 0.01) return;
    camera.fov += (targetFov - camera.fov) * Math.min(1, dt * ZOOM_EASE);
    camera.updateProjectionMatrix();
  }

  function dispose() {
    lower();
    document.removeEventListener("keydown", handleKeyDown);
    document.removeEventListener("pointerlockchange", handleLock);
    canvas.removeEventListener("click", handleClick);
    canvas.removeEventListener("wheel", handleWheel);
    window.removeEventListener("resize", handleResize);
    cameraButton.remove();
    filmButton.remove();
    layer.remove();
    sheet.remove();
  }

  return { isActive: () => active || sheetOpen, isSheetOpen: () => sheetOpen, update, lower, dispose };
}
