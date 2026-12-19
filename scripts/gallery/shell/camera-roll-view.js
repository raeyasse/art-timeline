// The Camera Roll (SPEC-17, owner revision): the photos on the film roll as a grid of thinly
// framed prints over the blurred gallery, with icon buttons to download or delete each one, and a
// lightbox that shows a photo large over a blurred copy of itself, with previous / next (on screen
// and with the arrow keys). Deleting is instant. Text is set with textContent only.
// Owner: the lightbox's backdrop is a radial glow in the photo's own dominant colour (sampled on a
// 16x16 canvas, skipping the ceiling), toned dark and rich, and it eases between photos.

import { ROLL_TITLE, indexAfterDelete, photoFileName, rollCountText, stepIndex } from "../core/camera-roll.js";
import { GLOW_FALLBACK, glowPalette, rgbToHsl, sampleGlowColor } from "../core/glow.js";

const SVG_NS = "http://www.w3.org/2000/svg";
const ESC_TEXT = "Esc";
/** The photo is shrunk to this many pixels a side to find its colour. */
const SAMPLE_SIZE = 16;
/** Line icons on a 24-unit grid, drawn with currentColor. */
const ICONS = {
  back: ["M19 12H5", "M11 6l-6 6 6 6"],
  download: ["M12 4v11", "M7.5 10.5L12 15l4.5-4.5", "M5 19.5h14"],
  trash: ["M4.5 7h15", "M9.5 7V4.5h5V7", "M6.5 7l1 12.5h9l1-12.5", "M10.25 10.5v6", "M13.75 10.5v6"],
  previous: ["M14.5 5.5L8 12l6.5 6.5"],
  next: ["M9.5 5.5L16 12l-6.5 6.5"],
  close: ["M6.5 6.5l11 11", "M17.5 6.5l-11 11"],
};

function element(tag, className, text = "") {
  const node = document.createElement(tag);
  if (className) node.className = className;
  node.textContent = text;
  return node;
}

/**
 * A line icon.
 * @param {keyof ICONS} name
 * @returns {SVGSVGElement}
 */
export function icon(name) {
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

/** A button with an icon and an accessible name (and optional visible text). */
function iconButton(className, name, label, text = "") {
  const node = element("button", className);
  node.type = "button";
  node.setAttribute("aria-label", label);
  node.title = label;
  node.append(icon(name));
  if (text) node.append(element("span", "gallery-roll-label", text));
  return node;
}

/** A download link styled like the icon buttons. */
function downloadLink(className, url, fileName) {
  const link = element("a", className);
  link.href = url;
  link.download = fileName;
  link.setAttribute("aria-label", `Download ${fileName}`);
  link.title = "Download";
  link.append(icon("download"));
  return link;
}

/**
 * Create the Camera Roll viewer.
 * @param {object} options
 * @param {HTMLElement} options.root #gallery-root.
 * @param {(photo:object) => Promise<object[]>} options.onDelete Removes a photo; resolves to the roll.
 * @param {() => void} options.onBack The Back button (the camera or the gallery takes over).
 * @returns {{open:(photos:object[], backLabel:string, emptyText:string) => void, setPhotos:(photos:object[]) => void,
 *   close:() => void, isOpen:() => boolean, handleKey:(event:KeyboardEvent) => boolean, dispose:() => void}}
 *   `handleKey` returns true when the lightbox used the key (arrows, Esc).
 */
export function createRollView({ root, onDelete, onBack }) {
  let photos = [];
  let urls = [];
  let open = false;
  let current = -1;

  const view = element("div", "gallery-roll");
  view.setAttribute("role", "dialog");
  view.setAttribute("aria-label", ROLL_TITLE);
  view.hidden = true;
  const head = element("div", "gallery-roll-head");
  const back = iconButton("gallery-roll-back", "back", "Back", "Back");
  const backKey = element("kbd", "gallery-roll-key", ESC_TEXT);
  backKey.setAttribute("aria-hidden", "true");
  back.append(backKey);
  const titleBlock = element("div", "gallery-roll-heading");
  const title = element("h2", "gallery-roll-title", ROLL_TITLE);
  const count = element("p", "gallery-roll-count");
  titleBlock.append(title, count);
  head.append(back, titleBlock, element("span", "gallery-roll-spacer"));
  const grid = element("ul", "gallery-roll-grid");
  const empty = element("p", "gallery-roll-empty");
  view.append(head, grid, empty);

  const lightbox = element("div", "gallery-roll-lightbox");
  lightbox.setAttribute("role", "dialog");
  lightbox.setAttribute("aria-label", "Photo");
  lightbox.hidden = true;
  const sampler = document.createElement("canvas");
  sampler.width = SAMPLE_SIZE;
  sampler.height = SAMPLE_SIZE;
  const samplerContext = sampler.getContext("2d", { willReadFrequently: true });
  const stage = element("figure", "gallery-roll-stage");
  const photo = element("img", "gallery-roll-photo");
  const caption = element("figcaption", "gallery-roll-caption");
  stage.append(photo, caption);
  const previous = iconButton("gallery-roll-nav is-previous", "previous", "Previous photo (←)");
  const next = iconButton("gallery-roll-nav is-next", "next", "Next photo (→)");
  const tools = element("div", "gallery-roll-tools");
  const lightboxDelete = iconButton("gallery-roll-tool", "trash", "Delete photo");
  const lightboxClose = iconButton("gallery-roll-tool", "close", "Close (Esc)");
  let lightboxDownload = downloadLink("gallery-roll-tool", "#", "photo.jpg");
  tools.append(lightboxDownload, lightboxDelete, lightboxClose);
  lightbox.append(stage, previous, next, tools);
  root.append(view, lightbox);

  function revoke() {
    urls.forEach((url) => URL.revokeObjectURL(url));
    urls = [];
  }

  const fileName = (shot, index) => photoFileName(shot.era, new Date(shot.takenAt), index + 1);

  function render() {
    revoke();
    grid.replaceChildren();
    const shots = photos.filter((shot) => shot.blob);
    count.textContent = rollCountText(shots.length);
    empty.hidden = shots.length > 0;
    shots.forEach((shot, index) => {
      const url = URL.createObjectURL(shot.blob);
      urls.push(url);
      const item = element("li", "gallery-roll-item");
      const print = element("button", "gallery-roll-print");
      print.type = "button";
      print.setAttribute("aria-label", `Open photo ${index + 1}, ${shot.era}`);
      const image = element("img", "gallery-roll-thumb");
      image.src = url;
      image.alt = "";
      print.append(image);
      print.addEventListener("click", () => showLightbox(index));
      const actions = element("div", "gallery-roll-actions");
      const remove = iconButton("gallery-roll-action", "trash", `Delete photo ${index + 1}`);
      remove.addEventListener("click", () => removeShot(shot, index));
      actions.append(downloadLink("gallery-roll-action", url, fileName(shot, index)), remove);
      item.append(print, actions);
      grid.append(item);
    });
    if (!lightbox.hidden) showLightbox(current);
  }

  async function removeShot(shot, index) {
    photos = await onDelete(shot);
    const remaining = photos.filter((p) => p.blob).length;
    if (!lightbox.hidden) current = indexAfterDelete(index, remaining);
    if (current < 0) hideLightbox();
    render();
    if (lightbox.hidden) (grid.querySelectorAll(".gallery-roll-print")[Math.min(index, remaining - 1)] ?? back).focus();
  }

  function showLightbox(index) {
    const shots = photos.filter((shot) => shot.blob);
    if (index < 0 || index >= shots.length) {
      hideLightbox();
      return;
    }
    current = index;
    const url = urls[index];
    photo.src = url;
    if (photo.complete && photo.naturalWidth > 0) glowFrom(photo);
    photo.alt = `Photo ${index + 1}, ${shots[index].era}`;
    caption.textContent = `${shots[index].era} · ${index + 1} / ${shots.length}`;
    const link = downloadLink("gallery-roll-tool", url, fileName(shots[index], index));
    lightboxDownload.replaceWith(link);
    lightboxDownload = link;
    previous.hidden = shots.length < 2;
    next.hidden = shots.length < 2;
    const wasHidden = lightbox.hidden;
    lightbox.hidden = false;
    if (wasHidden) lightboxClose.focus({ preventScroll: true });
  }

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
    lightbox.style.setProperty("--roll-halo", halo);
    lightbox.style.setProperty("--roll-glow", glow);
    lightbox.style.setProperty("--roll-deep", deep);
  }

  photo.addEventListener("load", () => glowFrom(photo));

  function hideLightbox() {
    if (lightbox.hidden) return;
    lightbox.hidden = true;
    const print = grid.querySelectorAll(".gallery-roll-print")[current];
    current = -1;
    (print ?? back).focus({ preventScroll: true });
  }

  const step = (delta) => showLightbox(stepIndex(current, delta, urls.length));

  previous.addEventListener("click", () => step(-1));
  next.addEventListener("click", () => step(1));
  lightboxClose.addEventListener("click", hideLightbox);
  lightboxDelete.addEventListener("click", () => {
    const shots = photos.filter((shot) => shot.blob);
    if (shots[current]) removeShot(shots[current], current);
  });
  back.addEventListener("click", onBack);

  return {
    open(nextPhotos, backLabel, emptyText) {
      photos = nextPhotos;
      back.querySelector(".gallery-roll-label").textContent = backLabel;
      back.setAttribute("aria-label", backLabel);
      empty.textContent = emptyText;
      open = true;
      render();
      view.hidden = false;
      back.focus({ preventScroll: true });
    },
    setPhotos(nextPhotos) {
      photos = nextPhotos;
      if (open) render();
    },
    close() {
      if (!open) return;
      open = false;
      lightbox.hidden = true;
      current = -1;
      view.hidden = true;
      revoke();
    },
    isOpen: () => open,
    handleKey(event) {
      if (lightbox.hidden) return false;
      if (event.key === "ArrowLeft") step(-1);
      else if (event.key === "ArrowRight") step(1);
      else if (event.key === "Escape") hideLightbox();
      else return false;
      event.preventDefault();
      return true;
    },
    dispose() {
      revoke();
      view.remove();
      lightbox.remove();
    },
  };
}
