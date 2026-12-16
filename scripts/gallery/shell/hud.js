// HTML overlay: controls strip, click-to-look hint, room chip, loading chip, crosshair (SPEC-02
// behavior 8, SPEC-12), plus the Exit control, per-room error chips with Retry and the desktop-only
// notice (SPEC-04b). The hint invites the first click on arrival and after Exit, and offers to
// continue after any other unlock (Esc, zoom). All text is set with textContent only.

import {
  initialStrip, isStripOpen, nextStrip, shouldTuck, stripLayout, TUCK_DELAY_MS,
} from "../core/hud-layout.js";

const ARRIVAL_TEXT = "Click to look around";
const LOADING_TEXT = "Loading artworks…";
const RESUME_TEXT = "Click to continue";
const EXIT_TEXT = "← Exit";
const EXIT_LABEL = "Exit to the landing page";
const RETRY_TEXT = "Retry";
const BACK_TEXT = "Back";
const CONTROLS_LABEL = "Controls";
const TOGGLE_LABEL = "Show or hide controls";
const TOGGLE_TITLE = "Controls (H)";
const TOGGLE_KEY = "h";
const OPEN_CLASS = "is-open";
/** The strip is hidden in these views (see styles/gallery.css), so H does nothing there. */
const HIDING_CLASSES = ["is-zoomed", "is-map-view"];
const MOVEMENT_CODES = new Set([
  "KeyW", "KeyA", "KeyS", "KeyD", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight",
]);
const SVG_NS = "http://www.w3.org/2000/svg";
const ICON_SIZE = 20;

/** Icons on a 24 x 24 grid, as [tag, attributes] pairs. */
const MOUSE_BODY = ["rect", { x: 6, y: 2, width: 12, height: 20, rx: 6 }];
const MOUSE_WHEEL = ["path", { d: "M12 6v4" }];
const ICONS = {
  look: [MOUSE_BODY, MOUSE_WHEEL],
  inspect: [MOUSE_BODY, ["path", { class: "gallery-icon-fill", d: "M12 2a6 6 0 0 0-6 6v2h6z" }], MOUSE_WHEEL],
  keyboard: [
    ["rect", { x: 2, y: 5, width: 20, height: 14, rx: 2 }],
    ["path", { d: "M6 9h.01M10 9h.01M14 9h.01M18 9h.01M6 12.5h.01M10 12.5h.01M14 12.5h.01M18 12.5h.01M8 16h8" }],
  ],
};
/** What the strip shows, in order: keycaps or a mouse icon, and a short word. */
const CONTROLS = [
  { keys: ["W", "A", "S", "D"], word: "move" },
  { icon: "look", word: "look" },
  { icon: "inspect", word: "inspect" },
  { keys: ["M"], word: "map" },
  { keys: ["Esc"], word: "release" },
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

/** Create a decorative inline SVG icon from ICONS. */
function createIcon(name) {
  const svg = document.createElementNS(SVG_NS, "svg");
  const attributes = { class: "gallery-icon", viewBox: "0 0 24 24", width: ICON_SIZE, height: ICON_SIZE };
  for (const [key, value] of Object.entries(attributes)) svg.setAttribute(key, String(value));
  svg.setAttribute("aria-hidden", "true");
  for (const [tag, shapeAttributes] of ICONS[name]) {
    const shape = document.createElementNS(SVG_NS, tag);
    for (const [key, value] of Object.entries(shapeAttributes)) shape.setAttribute(key, String(value));
    svg.append(shape);
  }
  return svg;
}

/** One list item of the strip. A mouse icon also carries a hidden name for screen readers. */
function createControlItem({ keys, icon, word }) {
  const item = createElement("li", "gallery-controls-item");
  if (keys) {
    const cluster = createElement("span", `gallery-keys${keys.length > 1 ? " gallery-keys-wasd" : ""}`);
    cluster.append(...keys.map((key) => createElement("kbd", "gallery-key", key)));
    item.append(cluster);
  } else {
    const name = icon === "inspect" ? "Mouse click" : "Mouse";
    item.append(createIcon(icon), createElement("span", "gallery-visually-hidden", name));
  }
  item.append(createElement("span", "gallery-controls-word", word));
  return item;
}

/**
 * The top-centre controls strip (SPEC-12): open on arrival, tucked into a keyboard icon after the
 * first move or TUCK_DELAY_MS of looking around. Sized to fit between the corner map and the chips.
 * @param {HTMLElement} container HUD container; the corner map is looked up in it when measuring.
 * @param {HTMLElement} chips The top-right chips column.
 * @returns {{setLocked:(locked:boolean) => void, reset:() => void, dispose:() => void}}
 */
function createControlsStrip(container, chips) {
  const root = container.closest("#gallery-root");
  const strip = createElement("section", "gallery-controls");
  strip.setAttribute("aria-label", CONTROLS_LABEL);
  const toggle = createButton("gallery-controls-toggle", "");
  toggle.setAttribute("aria-label", TOGGLE_LABEL);
  toggle.title = TOGGLE_TITLE;
  toggle.append(createIcon("keyboard"));
  const list = createElement("ul", "gallery-controls-list");
  list.append(...CONTROLS.map(createControlItem));
  strip.append(toggle, list);
  container.append(strip);

  let state = initialStrip();
  let locked = false;
  let tuckTimer = null;
  let cornerMap = null;

  function render() {
    const open = isStripOpen(state);
    strip.classList.toggle(OPEN_CLASS, open);
    toggle.setAttribute("aria-expanded", String(open));
  }

  function send(event) {
    state = nextStrip(state, event);
    render();
  }

  /** Width of the open strip in one layout. */
  function widthAs(layout) {
    strip.dataset.layout = layout;
    strip.classList.add(OPEN_CLASS);
    return strip.offsetWidth;
  }

  /** Pick the layout that fits; keeps the current one while the strip is not displayed. */
  function fit() {
    if (!cornerMap) {
      cornerMap = container.querySelector(".gallery-corner-map");
      if (cornerMap) observer.observe(cornerMap);
    }
    const previous = strip.dataset.layout;
    const fullWidth = widthAs("full");
    const iconsWidth = widthAs("icons");
    strip.dataset.layout = fullWidth === 0 ? previous : stripLayout({
      windowWidth: container.clientWidth,
      leftWidth: cornerMap?.offsetWidth ?? 0,
      rightWidth: chips.offsetWidth,
      fullWidth,
      iconsWidth,
    });
    render();
  }

  function stopTimer() {
    clearTimeout(tuckTimer);
    tuckTimer = null;
  }

  function tuck(progress) {
    if (!shouldTuck(progress)) return;
    stopTimer();
    if (!state.tucked) send("tuck");
  }

  function setLocked(isLocked) {
    locked = isLocked;
    stopTimer();
    if (!locked) return;
    toggle.blur();
    send("release");
    if (!state.tucked) tuckTimer = setTimeout(() => tuck({ moved: false, lockedMs: TUCK_DELAY_MS }), TUCK_DELAY_MS);
  }

  /** Back to the arrival state (after Exit). */
  function reset() {
    stopTimer();
    state = initialStrip();
    render();
  }

  const handleEnter = () => send("hover");
  const handleLeave = () => send("unhover");
  const handleFocus = () => send("focus");
  const handleBlur = () => send("blur");
  const handleClick = () => send("toggle");
  const handleKeyDown = (event) => {
    if (locked && MOVEMENT_CODES.has(event.code)) tuck({ moved: true, lockedMs: 0 });
    if (event.repeat || event.ctrlKey || event.metaKey || event.altKey) return;
    if (event.key.toLowerCase() !== TOGGLE_KEY || root.hidden) return;
    if (HIDING_CLASSES.some((name) => root.classList.contains(name))) return;
    send("toggle");
  };

  strip.addEventListener("pointerenter", handleEnter);
  strip.addEventListener("pointerleave", handleLeave);
  toggle.addEventListener("focus", handleFocus);
  toggle.addEventListener("blur", handleBlur);
  toggle.addEventListener("click", handleClick);
  document.addEventListener("keydown", handleKeyDown);
  window.addEventListener("resize", fit);
  // The chips change width with the room name and errors; observing also gives the first fit,
  // after the corner map has been added to the container.
  const observer = new ResizeObserver(fit);
  observer.observe(chips);
  strip.dataset.layout = "full";
  render();

  function dispose() {
    stopTimer();
    observer.disconnect();
    document.removeEventListener("keydown", handleKeyDown);
    window.removeEventListener("resize", fit);
    strip.remove();
  }

  return { setLocked, reset, dispose };
}

/**
 * Build the HUD inside `container`.
 * @param {HTMLElement} container HUD container inside #gallery-root.
 * @param {HTMLElement} crosshair Crosshair element (shown only while looking around).
 * @param {{onExit:() => void}} callbacks `onExit` runs when the visitor clicks "← Exit". Looking
 *   around starts with a click on the canvas, which the caller handles.
 * @returns {{setRoom:(index:number, roomCount:number, eraLabel:string) => void,
 *   setLoading:(loading:boolean) => void, setLocked:(locked:boolean) => void, showStartCard:() => void,
 *   isStartCardShown:() => boolean,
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
  const resumeHint = createElement("p", "gallery-resume-hint", ARRIVAL_TEXT);
  resumeHint.setAttribute("role", "status");
  container.append(resumeHint, exitButton, chips);
  crosshair.hidden = true;
  const strip = createControlsStrip(container, chips);

  let locked = false;
  /** True until the first lock, and again after Exit. */
  let arriving = true;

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

  function render() {
    resumeHint.textContent = arriving ? ARRIVAL_TEXT : RESUME_TEXT;
    resumeHint.hidden = locked;
    crosshair.hidden = !locked;
  }

  /** Locked: crosshair only. Unlocked: the hint. */
  function setLocked(isLocked) {
    locked = isLocked;
    if (locked) arriving = false;
    strip.setLocked(locked);
    render();
  }

  /** Back to the arrival state: full controls strip and the first-click hint. Used after Exit. */
  function showStartCard() {
    arriving = true;
    strip.reset();
    render();
  }

  /** True while the gallery still waits for the arrival click. */
  function isStartCardShown() {
    return arriving && !locked;
  }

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
    strip.dispose();
    resumeHint.remove();
    exitButton.remove();
    chips.remove();
    errorChips.clear();
  }

  return { setRoom, setLoading, setLocked, showStartCard, isStartCardShown, showRoomError, clearRoomError, dispose };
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
