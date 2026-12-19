// The photo viewer (SPEC-17, owner revision): one photo at a time, opening on the most recent shot,
// in its black frame over a glow in the photo's own colour. Arrows on screen, the arrow keys and a
// horizontal swipe or wheel step through the roll; download and delete (instant) sit top right,
// "← Back · Esc" top left, a quiet caption below. After 2.5 s without the mouse or a key, all of
// that fades away and only the photograph and its glow remain. Text is set with textContent only.

import {
  QUIET_AFTER_MS, ROLL_TITLE, indexAfterDelete, photoFileName, stepIndex, wheelStep,
} from "../core/camera-roll.js";
import { GLOW_FALLBACK, glowPalette, rgbToHsl, sampleGlowColor } from "../core/glow.js";

const SVG_NS = "http://www.w3.org/2000/svg";
const BACK_TEXT = "← Back";
const ESC_TEXT = " · Esc";
const QUIET_CLASS = "is-quiet";
/** The photo is shrunk to this many pixels a side to find its colour. */
const SAMPLE_SIZE = 16;
/** Line icons on a 24-unit grid, drawn with currentColor. */
const ICONS = {
  download: ["M12 4v11", "M7.5 10.5L12 15l4.5-4.5", "M5 19.5h14"],
  trash: ["M4.5 7h15", "M9.5 7V4.5h5V7", "M6.5 7l1 12.5h9l1-12.5", "M10.25 10.5v6", "M13.75 10.5v6"],
  previous: ["M14.5 5.5L8 12l6.5 6.5"],
  next: ["M9.5 5.5L16 12l-6.5 6.5"],
};

function element(tag, className, text = "") {
  const node = document.createElement(tag);
  if (className) node.className = className;
  node.textContent = text;
  return node;
}

function icon(name) {
  const drawing = document.createElementNS(SVG_NS, "svg");
  drawing.setAttribute("viewBox", "0 0 24 24");
  drawing.setAttribute("aria-hidden", "true");
  drawing.setAttribute("class", "gallery-roll-icon");
  for (const d of ICONS[name]) {
    const path = document.createElementNS(SVG_NS, "path");
    path.setAttribute("d", d);
    drawing.append(path);
  }
  return drawing;
}

function iconButton(className, name, label) {
  const node = element("button", className);
  node.type = "button";
  node.setAttribute("aria-label", label);
  node.title = label;
  node.append(icon(name));
  return node;
}

/**
 * Create the photo viewer.
 * @param {object} options
 * @param {HTMLElement} options.root #gallery-root.
 * @param {(photo:object) => Promise<object[]>} options.onDelete Removes a photo; resolves to the roll.
 * @param {() => void} options.onBack "← Back · Esc" (the camera or the gallery takes over).
 * @returns {{open:(photos:object[], backLabel:string, emptyText:string) => void, close:() => void,
 *   isOpen:() => boolean, handleKey:(event:KeyboardEvent) => boolean, dispose:() => void}}
 *   `handleKey` returns true when the viewer used the key (the arrows); Esc is left to the caller.
 */
export function createRollView({ root, onDelete, onBack }) {
  let shots = [];
  let urls = [];
  let current = -1;
  let open = false;
  let quietTimer = 0;
  let wheel = { travel: 0 };

  const view = element("div", "gallery-roll");
  view.setAttribute("role", "dialog");
  view.setAttribute("aria-label", ROLL_TITLE);
  view.hidden = true;

  const back = element("button", "gallery-roll-back gallery-roll-chrome", BACK_TEXT);
  back.type = "button";
  const escHint = element("span", "gallery-roll-esc", ESC_TEXT);
  escHint.setAttribute("aria-hidden", "true");
  back.append(escHint);

  const tools = element("div", "gallery-roll-tools gallery-roll-chrome");
  let download = element("a", "gallery-roll-tool");
  const remove = iconButton("gallery-roll-tool", "trash", "Delete photo");
  tools.append(download, remove);

  const stage = element("figure", "gallery-roll-stage");
  const photo = element("img", "gallery-roll-photo");
  const caption = element("figcaption", "gallery-roll-caption gallery-roll-chrome");
  stage.append(photo, caption);
  const empty = element("p", "gallery-roll-empty");
  const previous = iconButton("gallery-roll-nav is-previous gallery-roll-chrome", "previous", "Previous photo (←)");
  const next = iconButton("gallery-roll-nav is-next gallery-roll-chrome", "next", "Next photo (→)");
  view.append(stage, empty, previous, next, back, tools);
  root.append(view);

  const sampler = document.createElement("canvas");
  sampler.width = SAMPLE_SIZE;
  sampler.height = SAMPLE_SIZE;
  const samplerContext = sampler.getContext("2d", { willReadFrequently: true });

  /** The photo's dominant colour, toned for a dark gallery, as the glow behind it. */
  function glowFrom(image) {
    let rgb = GLOW_FALLBACK;
    try {
      samplerContext.clearRect(0, 0, SAMPLE_SIZE, SAMPLE_SIZE);
      samplerContext.drawImage(image, 0, 0, SAMPLE_SIZE, SAMPLE_SIZE);
      rgb = sampleGlowColor(samplerContext.getImageData(0, 0, SAMPLE_SIZE, SAMPLE_SIZE).data, SAMPLE_SIZE, SAMPLE_SIZE);
    } catch {
      // Not drawable yet or not readable: keep the neutral glow.
    }
    const { halo, glow, deep } = glowPalette(rgbToHsl(rgb));
    view.style.setProperty("--roll-halo", halo);
    view.style.setProperty("--roll-glow", glow);
    view.style.setProperty("--roll-deep", deep);
  }
  photo.addEventListener("load", () => {
    photo.classList.remove("is-changing");
    glowFrom(photo);
  });

  function revoke() {
    urls.forEach((url) => URL.revokeObjectURL(url));
    urls = [];
  }

  function setShots(photos) {
    revoke();
    shots = photos.filter((shot) => shot.blob);
    urls = shots.map((shot) => URL.createObjectURL(shot.blob));
  }

  function show(index) {
    const hasShots = shots.length > 0;
    stage.hidden = !hasShots;
    tools.hidden = !hasShots;
    empty.hidden = hasShots;
    previous.hidden = shots.length < 2;
    next.hidden = shots.length < 2;
    if (!hasShots) {
      current = -1;
      glowFrom(null);
      return;
    }
    current = Math.max(0, Math.min(index, shots.length - 1));
    const shot = shots[current];
    if (photo.getAttribute("src") !== urls[current]) {
      photo.classList.add("is-changing");
      photo.src = urls[current];
    }
    photo.alt = `Photo ${current + 1} of ${shots.length}, ${shot.era}`;
    caption.textContent = `${shot.era} · ${current + 1} / ${shots.length}`;
    const name = photoFileName(shot.era, new Date(shot.takenAt), current + 1);
    const link = element("a", "gallery-roll-tool");
    link.href = urls[current];
    link.download = name;
    link.setAttribute("aria-label", `Download ${name}`);
    link.title = "Download";
    link.append(icon("download"));
    download.replaceWith(link);
    download = link;
  }

  const step = (delta) => {
    if (shots.length > 1) show(stepIndex(current, delta, shots.length));
  };

  async function deleteCurrent() {
    const shot = shots[current];
    if (!shot) return;
    const index = current;
    setShots(await onDelete(shot));
    show(indexAfterDelete(index, shots.length));
  }

  /** Quiet mode: the controls fade after QUIET_AFTER_MS without input, unless one is hovered. */
  function wake() {
    view.classList.remove(QUIET_CLASS);
    clearTimeout(quietTimer);
    quietTimer = setTimeout(rest, QUIET_AFTER_MS);
  }
  function rest() {
    if (!open || shots.length === 0) return;
    if (view.querySelector(".gallery-roll-chrome:hover, .gallery-roll-chrome:hover *")) {
      quietTimer = setTimeout(rest, QUIET_AFTER_MS);
      return;
    }
    view.classList.add(QUIET_CLASS);
  }

  const handleWheel = (event) => {
    event.preventDefault();
    const delta = Math.abs(event.deltaX) >= Math.abs(event.deltaY) ? event.deltaX : event.deltaY;
    const result = wheelStep(wheel, delta);
    wheel = result.state;
    if (result.step) step(result.step);
    wake();
  };

  previous.addEventListener("click", () => step(-1));
  next.addEventListener("click", () => step(1));
  remove.addEventListener("click", deleteCurrent);
  back.addEventListener("click", onBack);
  view.addEventListener("pointermove", wake);
  view.addEventListener("pointerdown", wake);
  view.addEventListener("wheel", handleWheel, { passive: false });

  return {
    open(photos, backLabel, emptyText) {
      setShots(photos);
      back.setAttribute("aria-label", `${backLabel} (Esc)`);
      empty.textContent = emptyText;
      open = true;
      wheel = { travel: 0 };
      view.hidden = false;
      show(shots.length - 1);
      wake();
      back.focus({ preventScroll: true, focusVisible: false });
    },
    close() {
      if (!open) return;
      open = false;
      clearTimeout(quietTimer);
      view.hidden = true;
      view.classList.remove(QUIET_CLASS);
      photo.removeAttribute("src");
      revoke();
    },
    isOpen: () => open,
    handleKey(event) {
      if (!open) return false;
      wake();
      if (event.key === "ArrowLeft") step(-1);
      else if (event.key === "ArrowRight") step(1);
      else return false;
      event.preventDefault();
      return true;
    },
    dispose() {
      clearTimeout(quietTimer);
      revoke();
      view.remove();
    },
  };
}
