// The orb (SPEC-18, ADR-016): the visitor's collection of up to twenty paintings. O (or the gold
// ring button) opens it: v1's carousel, twenty overlapping tiles on a flat ring that spins slowly in
// CSS while each tile counter-spins to stay upright; it stops while you point at a tile. A filled
// slot zooms into its painting when it hangs in the gallery, or shows its details here when it
// doesn't. O or Esc closes. No blob (v1's broke clicks); all text with textContent only.

import { iiifUrl } from "../core/aic-api.js";
import {
  ORB_SIZE, ORB_STORAGE_KEY, orbButtonText, parseOrb, removeFromOrb, slotPosition, toggleOrb,
} from "../core/orb.js";
import { titleDate } from "../core/rehang.js";

const ORB_KEY = "o";
const ACTIVE_CLASS = "is-orb";
const THUMB_SIZE = 400;
const EMPTY_TEXT = "Zoom in on a painting and add it to your orb.";
const BUTTON_LABEL = "Your orb (O)";

function element(tag, className, text = "") {
  const node = document.createElement(tag);
  if (className) node.className = className;
  node.textContent = text;
  return node;
}

function button(className, text = "") {
  const node = element("button", className, text);
  node.type = "button";
  return node;
}

function readStore() {
  try {
    return parseOrb(localStorage.getItem(ORB_STORAGE_KEY));
  } catch {
    return [];
  }
}

function writeStore(entries) {
  try {
    localStorage.setItem(ORB_STORAGE_KEY, JSON.stringify(entries));
  } catch {
    // Storage blocked: the orb still works until the page closes.
  }
}

/**
 * Create the orb.
 * @param {object} options
 * @param {HTMLElement} options.root #gallery-root.
 * @param {HTMLElement} options.hudContainer #gallery-hud (the orb button goes in its corner).
 * @param {() => boolean} options.canOpen Whether the orb may open now.
 * @param {(id:number) => object|null} options.findPainting The hung painting showing this artwork, if any.
 * @param {(painting:object) => void} options.zoomTo Zoom into a hung painting.
 * @param {(painting:object) => string} options.eraIdOf The era id of a painting's room.
 * @param {(eraId:string) => string} options.eraLabel An era's name.
 * @param {() => void} options.requestLock Re-captures the mouse (from a click or key press).
 * @returns {{isActive:() => boolean, close:() => void,
 *   label:(painting:object) => string, toggle:(painting:object) => string, dispose:() => void}}
 */
export function createOrb({ root, hudContainer, canOpen, findPainting, zoomTo, eraIdOf, eraLabel, requestLock }) {
  let entries = readStore();
  let active = false;

  const orbButton = button("gallery-orb-button");
  orbButton.setAttribute("aria-label", BUTTON_LABEL);
  orbButton.title = BUTTON_LABEL;
  orbButton.append(element("span", "gallery-orb-ring"));
  hudContainer.append(orbButton);

  const layer = element("div", "gallery-orb");
  layer.setAttribute("role", "dialog");
  layer.setAttribute("aria-label", "Your orb");
  layer.hidden = true;
  const veil = element("div", "gallery-orb-veil");
  // The title sits in the middle of the circle.
  const heading = element("h2", "gallery-orb-title", "Your orb");
  const close = button("gallery-orb-close", "Close");
  const closeKey = element("kbd", "gallery-orb-key", "O");
  closeKey.setAttribute("aria-hidden", "true");
  close.append(closeKey);
  const stage = element("ul", "gallery-orb-carousel");
  const empty = element("p", "gallery-orb-empty", EMPTY_TEXT);
  const detail = element("div", "gallery-orb-detail");
  detail.hidden = true;
  layer.append(veil, heading, close, stage, empty, detail);
  root.append(layer);

  /** One tile per place on the circle, placed once; CSS spins the circle. */
  const slots = Array.from({ length: ORB_SIZE }, (_, index) => {
    const { x, y, z, scale } = slotPosition(index);
    const item = element("li", "gallery-orb-slot");
    item.style.setProperty("--x", `${x.toFixed(2)}vmin`);
    item.style.setProperty("--y", `${y.toFixed(2)}vmin`);
    item.style.setProperty("--z", String(z));
    item.style.animationDelay = `${index * 0.04}s`;
    const shell = element("div", "gallery-orb-shell");
    const face = button("gallery-orb-face");
    face.style.setProperty("--s", String(scale));
    const image = element("img", "gallery-orb-image");
    image.alt = "";
    image.decoding = "async";
    const caption = element("span", "gallery-orb-caption");
    const title = element("span", "gallery-orb-caption-title");
    const artist = element("span", "gallery-orb-caption-artist");
    caption.append(title, artist);
    face.append(image, caption);
    const remove = button("gallery-orb-remove", "×");
    shell.append(face, remove);
    item.append(shell);
    stage.append(item);
    face.addEventListener("click", () => openSlot(index));
    remove.addEventListener("click", () => removeSlot(index));
    return { item, face, image, title, artist, remove };
  });

  function fill() {
    slots.forEach((slot, index) => {
      const entry = entries[index];
      slot.item.classList.toggle("is-filled", Boolean(entry));
      slot.remove.hidden = !entry;
      slot.face.disabled = !entry;
      if (entry) {
        const url = iiifUrl(entry.imageId, THUMB_SIZE);
        if (slot.image.getAttribute("src") !== url) slot.image.src = url;
        slot.image.hidden = false;
        slot.title.textContent = entry.title;
        slot.artist.textContent = entry.artist;
        slot.face.setAttribute("aria-label", `${entry.title}, ${entry.artist}`);
        slot.remove.setAttribute("aria-label", `Remove ${entry.title} from your orb`);
      } else {
        slot.image.removeAttribute("src");
        slot.image.hidden = true;
        slot.title.textContent = "";
        slot.artist.textContent = "";
        slot.face.setAttribute("aria-label", "Empty slot");
      }
    });
    empty.hidden = entries.length > 0;
  }

  function save(next) {
    entries = next;
    writeStore(entries);
    if (active) fill();
  }

  function showDetail(entry) {
    detail.replaceChildren();
    const image = element("img", "gallery-orb-detail-image");
    image.src = iiifUrl(entry.imageId, THUMB_SIZE);
    image.alt = "";
    const text = element("div", "gallery-orb-detail-text");
    const title = element("h3", "gallery-orb-detail-title", entry.title);
    title.append(element("span", "gallery-orb-detail-date", titleDate(entry.date)));
    const where = eraLabel(entry.eraId);
    text.append(
      element("p", "gallery-orb-detail-artist", entry.artist),
      title,
      element("p", "gallery-orb-detail-note",
        where ? `Not on the walls right now. It belongs to the ${where} room; R rehangs a room.`
          : "Not on the walls right now."),
    );
    const back = button("gallery-orb-detail-back", "← Back to the orb");
    back.addEventListener("click", () => {
      detail.hidden = true;
      stage.hidden = false;
      slots[0].face.focus({ preventScroll: true });
    });
    text.append(back);
    detail.append(image, text);
    stage.hidden = true;
    empty.hidden = true;
    detail.hidden = false;
    back.focus({ preventScroll: true });
  }

  function openSlot(index) {
    const entry = entries[index];
    if (!entry) return;
    const painting = findPainting(entry.id);
    if (painting) {
      hide();
      zoomTo(painting);
      return;
    }
    showDetail(entry);
  }

  function removeSlot(index) {
    const entry = entries[index];
    if (!entry) return;
    save(removeFromOrb(entries, entry.id));
    slots[Math.min(index, ORB_SIZE - 1)].face.focus({ preventScroll: true });
  }

  function open() {
    if (active || !canOpen()) return;
    active = true;
    entries = readStore();
    fill();
    detail.hidden = true;
    stage.hidden = false;
    if (document.pointerLockElement) document.exitPointerLock();
    layer.hidden = false;
    root.classList.add(ACTIVE_CLASS);
    (entries.length > 0 ? slots[0].face : close).focus({ preventScroll: true });
  }

  /** Close without re-capturing the mouse. */
  function hide() {
    if (!active) return;
    active = false;
    layer.hidden = true;
    root.classList.remove(ACTIVE_CLASS);
    if (layer.contains(document.activeElement)) document.activeElement.blur();
  }

  /** Close from a key press or click: the browser lets that gesture capture the mouse again. */
  function closeAndLock() {
    hide();
    requestLock();
  }

  const handleKeyDown = (event) => {
    if (event.ctrlKey || event.metaKey || event.altKey || root.hidden || event.repeat) return;
    if (active && event.key === "Escape") {
      event.preventDefault();
      hide();
      return;
    }
    if (event.key.toLowerCase() !== ORB_KEY) return;
    if (active) closeAndLock();
    else open();
  };

  orbButton.addEventListener("click", open);
  close.addEventListener("click", closeAndLock);
  veil.addEventListener("click", closeAndLock);
  document.addEventListener("keydown", handleKeyDown);

  /** The card's orb button text for a painting. */
  function label(painting) {
    return painting ? orbButtonText(entries, painting.artwork.id) : "";
  }

  /** Add the painting to the orb, or take it out; returns the button's new text. */
  function toggle(painting) {
    if (!painting) return "";
    save(toggleOrb(entries, painting.artwork, eraIdOf(painting)));
    return label(painting);
  }

  function dispose() {
    hide();
    document.removeEventListener("keydown", handleKeyDown);
    orbButton.remove();
    layer.remove();
  }

  return { isActive: () => active, close: hide, label, toggle, dispose };
}
