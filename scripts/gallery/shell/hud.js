// HTML overlay: controls box, "Click to continue" hint, room chip, loading chip, crosshair
// (SPEC-02 behavior 8, SPEC-12), plus the Exit control, per-room error chips with Retry and the
// desktop-only notice (SPEC-04b). All text is set with textContent only.

import {
  availableWidth, initialEntry, initialStrip, nextEntry, nextStrip, shouldTuck, stripLayout,
  TUCK_DELAY_MS,
} from "../core/hud-layout.js";

const LOADING_TEXT = "Loading artworks…";
const RESUME_TEXT = "Click to continue · H for controls";
const EXIT_TEXT = "← Exit";
const EXIT_LABEL = "Exit to the landing page";
const RETRY_TEXT = "Retry";
const BACK_TEXT = "Back";
const CONTROLS_LABEL = "Controls";
const TOGGLE_KEY = "h";
const VISIBLE_CLASS = "is-visible";
const LOOK_TEXT = "Look around with the mouse · click a painting to inspect";
/** The box is hidden in these views (see styles/gallery.css), so keys do nothing to it there. */
const HIDING_CLASSES = ["is-zoomed", "is-map-view"];
const MOVEMENT_CODES = new Set([
  "KeyW", "KeyA", "KeyS", "KeyD", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight",
]);
/** The keycap row, in order. */
const CONTROLS = [
  { keys: ["W", "A", "S", "D"], word: "move" },
  { keys: ["M"], word: "map" },
  { keys: ["Esc"], word: "release" },
  { keys: ["H"], word: "hide" },
];

/** Create an element with a class and optional text. */
function createElement(tag, className, text = "") {
  const element = document.createElement(tag);
  element.className = className;
  element.textContent = text;
  return element;
}

/** Create a `type="button"` button with a class and text. */
function createButton(className, text) {
  const button = createElement("button", className, text);
  button.type = "button";
  return button;
}

/** One entry of the keycap row. */
function createControlItem({ keys, word }) {
  const item = createElement("li", "gallery-controls-item");
  const cluster = createElement("span", "gallery-keys");
  cluster.append(...keys.map((key) => createElement("kbd", "gallery-key", key)));
  item.append(cluster, createElement("span", "gallery-controls-word", word));
  return item;
}

/**
 * The top-centre controls box (SPEC-12): up on arrival, faded out after the first move or
 * TUCK_DELAY_MS, then shown and hidden by H only. Wraps to fit between the corner map and chips.
 * @param {HTMLElement} container HUD container; the corner map is looked up in it when measuring.
 * @param {HTMLElement} chips The top-right chips column.
 * @returns {{arrive:() => void, moved:() => void, toggle:() => void, dispose:() => void}}
 */
function createControlsBox(container, chips) {
  const box = createElement("section", "gallery-controls");
  box.setAttribute("aria-label", CONTROLS_LABEL);
  const list = createElement("ul", "gallery-controls-list");
  list.append(...CONTROLS.map(createControlItem));
  box.append(list, createElement("p", "gallery-controls-look", LOOK_TEXT));
  container.append(box);

  let state = initialStrip();
  let tuckTimer = null;
  let cornerMap = null;

  function send(event) {
    state = nextStrip(state, event);
    box.classList.toggle(VISIBLE_CLASS, state.visible);
  }

  /** Pick the layout that fits; keeps the current one while the box is not displayed. */
  function fit() {
    if (!cornerMap) {
      cornerMap = container.querySelector(".gallery-corner-map");
      if (cornerMap) observer.observe(cornerMap);
    }
    const previous = box.dataset.layout;
    box.dataset.layout = "full";
    box.style.maxWidth = "";
    const fullWidth = box.offsetWidth;
    const widths = {
      windowWidth: container.clientWidth,
      leftWidth: cornerMap?.offsetWidth ?? 0,
      rightWidth: chips.offsetWidth,
    };
    box.dataset.layout = fullWidth === 0 ? previous : stripLayout({ ...widths, fullWidth });
    if (box.dataset.layout === "narrow") box.style.maxWidth = `${availableWidth(widths)}px`;
  }

  function tuck(progress) {
    if (shouldTuck(progress)) send("tuck");
  }

  /** Show the box and start its countdown (entry and re-entry). */
  function arrive() {
    clearTimeout(tuckTimer);
    send("arrive");
    tuckTimer = setTimeout(() => tuck({ moved: false, elapsedMs: TUCK_DELAY_MS }), TUCK_DELAY_MS);
  }

  const moved = () => tuck({ moved: true, elapsedMs: 0 });
  const toggle = () => send("toggle");

  window.addEventListener("resize", fit);
  // The chips change width with the room name and errors; observing also gives the first fit,
  // after the corner map has been added to the container.
  const observer = new ResizeObserver(fit);
  observer.observe(chips);
  document.fonts?.ready.then(fit);
  box.dataset.layout = "full";

  function dispose() {
    clearTimeout(tuckTimer);
    observer.disconnect();
    window.removeEventListener("resize", fit);
    box.remove();
  }

  return { arrive, moved, toggle, dispose };
}

/**
 * Build the HUD inside `container`.
 * @param {HTMLElement} container HUD container inside #gallery-root.
 * @param {HTMLElement} crosshair Crosshair element (shown only while looking around).
 * @param {{onExit:() => void}} callbacks `onExit` runs when the visitor clicks "← Exit". Looking
 *   around with a canvas click is the caller's job.
 * @returns {{setRoom:(index:number, roomCount:number, eraLabel:string) => void,
 *   setLoading:(loading:boolean) => void, setLocked:(locked:boolean) => void, arrive:() => void,
 *   leaveMap:() => void,
 *   showRoomError:(index:number, eraLabel:string, onRetry:() => void) => void,
 *   clearRoomError:(index:number) => void, dispose:() => void}}
 */
export function createHud(container, crosshair, { onExit }) {
  const exitButton = createButton("gallery-exit", EXIT_TEXT);
  exitButton.setAttribute("aria-label", EXIT_LABEL);
  const chips = createElement("div", "gallery-chips");
  const roomChip = createElement("p", "gallery-chip gallery-room-chip");
  const loadingChip = createElement("p", "gallery-chip gallery-loading-chip", LOADING_TEXT);
  loadingChip.setAttribute("role", "status");
  loadingChip.hidden = true;
  chips.append(roomChip, loadingChip);
  const resumeHint = createElement("p", "gallery-resume-hint", RESUME_TEXT);
  resumeHint.setAttribute("role", "status");
  resumeHint.hidden = true;
  container.append(resumeHint, exitButton, chips);
  crosshair.hidden = true;
  const controlsBox = createControlsBox(container, chips);
  const root = container.closest("#gallery-root");

  let entry = initialEntry();
  let locked = false;

  /** Room index → its error chip. */
  const errorChips = new Map();

  exitButton.addEventListener("click", onExit);

  /** Show "Room n of N — Era" for the room the visitor is in. */
  function setRoom(index, roomCount, eraLabel) {
    roomChip.textContent = `Room ${index + 1} of ${roomCount} — ${eraLabel}`;
  }

  function setLoading(loading) {
    loadingChip.hidden = !loading;
  }

  /** Apply an entry event: the hint follows it, the crosshair follows the lock. */
  function send(event) {
    entry = nextEntry(entry, event);
    resumeHint.hidden = !entry.hint;
    crosshair.hidden = !locked;
  }

  function setLocked(isLocked) {
    locked = isLocked;
    send(locked ? "lock" : "unlock");
  }

  /** Entry and re-entry: the controls box, and no hint. */
  function arrive() {
    send("arrive");
    controlsBox.arrive();
  }

  /** The visitor left the map view: no hint, even though the lock may still be off. */
  const leaveMap = () => send("leaveMap");

  const handleKeyDown = (event) => {
    if (event.ctrlKey || event.metaKey || event.altKey || root.hidden) return;
    if (HIDING_CLASSES.some((name) => root.classList.contains(name))) return;
    if (entry.walking && MOVEMENT_CODES.has(event.code)) controlsBox.moved();
    if (!event.repeat && event.key.toLowerCase() === TOGGLE_KEY) controlsBox.toggle();
  };
  document.addEventListener("keydown", handleKeyDown);

  /** Show "Couldn't load <Era> paintings" with a Retry button for one room (FR-11). */
  function showRoomError(index, eraLabel, onRetry) {
    clearRoomError(index);
    const chip = createElement("div", "gallery-chip gallery-error-chip");
    chip.setAttribute("role", "alert");
    const retry = createButton("gallery-retry", RETRY_TEXT);
    retry.addEventListener("click", onRetry, { once: true });
    chip.append(createElement("span", "gallery-error-text", `Couldn't load ${eraLabel} paintings`), retry);
    chips.append(chip);
    errorChips.set(index, chip);
  }

  function clearRoomError(index) {
    errorChips.get(index)?.remove();
    errorChips.delete(index);
  }

  function dispose() {
    exitButton.removeEventListener("click", onExit);
    document.removeEventListener("keydown", handleKeyDown);
    controlsBox.dispose();
    resumeHint.remove();
    exitButton.remove();
    chips.remove();
    errorChips.clear();
  }

  return { setRoom, setLoading, setLocked, arrive, leaveMap, showRoomError, clearRoomError, dispose };
}

/**
 * Show a centered notice card with a Back button (desktop-only check, FR-12).
 * @param {HTMLElement} container Element to put the card in (#gallery-hud).
 * @param {string} text Notice text.
 * @param {() => void} onBack Called after the visitor clicks Back; the card is already removed.
 * @returns {{dispose:() => void}} Removes the card.
 */
export function showNotice(container, text, onBack) {
  const card = createElement("div", "gallery-notice");
  card.setAttribute("role", "alertdialog");
  card.setAttribute("aria-label", text);
  const back = createButton("gallery-notice-back", BACK_TEXT);
  card.append(createElement("p", "gallery-notice-text", text), back);
  container.append(card);

  function handleBack() {
    dispose();
    onBack();
  }

  function dispose() {
    back.removeEventListener("click", handleBack);
    card.remove();
  }

  back.addEventListener("click", handleBack);
  back.focus();
  return { dispose };
}
