// HTML overlay: controls bar, "Click to continue" hint, room chip, loading chip, crosshair
// (SPEC-02 behavior 8, SPEC-12), plus the Exit control, per-room error chips with Retry and the
// desktop-only notice (SPEC-04b). All text is set with textContent only.

import {
  initialEntry, initialStrip, nextEntry, nextStrip, shouldTuck, stripLayout,
  TUCK_DELAY_MS,
} from "../core/hud-layout.js";
import {
  SOUND_CHANGE_EVENT, SOUND_KEY, SOUND_TOGGLE_EVENT, isSoundOn, soundLabel,
} from "../core/sound.js";

const LOADING_TEXT = "Loading artworks…";
const RESUME_TEXT = "Click to continue · H for controls";
const EXIT_TEXT = "← Exit";
const EXIT_LABEL = "Exit to the landing page";
const RETRY_TEXT = "Retry";
const BACK_TEXT = "Back";
const CONTROLS_LABEL = "Controls";
const TOGGLE_KEY = "h";
const VISIBLE_CLASS = "is-visible";
/** The bar is hidden in these views (see styles/gallery.css), so keys do nothing to it there. */
const HIDING_CLASSES = ["is-zoomed", "is-map-view"];
const MOVEMENT_CODES = new Set([
  "KeyW", "KeyA", "KeyS", "KeyD", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight",
]);
/** The bar's items, in order. */
const CONTROLS = [
  { key: "WASD", word: "move", modifier: "wasd" },
  { key: "M", word: "map" },
  { key: "ESC", word: "release" },
  { key: "H", word: "hide" },
  { key: "N", word: "sound" },
  { key: "CLICK", word: "inspect" },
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

/** One item of the bar: a gold key and its word. */
function createControlItem({ key, word, modifier }) {
  const item = createElement("li", "gallery-controls-item");
  const keyClass = modifier ? `gallery-key gallery-key-${modifier}` : "gallery-key";
  item.append(createElement("kbd", keyClass, key), createElement("span", "gallery-controls-word", word));
  return item;
}

/**
 * The controls bar (SPEC-12), centred just under the crosshair: up on arrival, faded out after the
 * first move or TUCK_DELAY_MS, then shown and hidden by H only. Drops its words, then stacks, on
 * narrow windows.
 * @param {HTMLElement} container HUD container.
 * @returns {{arrive:() => void, moved:() => void, toggle:() => void, dispose:() => void}}
 */
function createControlsBar(container) {
  const bar = createElement("section", "gallery-controls");
  bar.setAttribute("aria-label", CONTROLS_LABEL);
  const list = createElement("ul", "gallery-controls-list");
  list.append(...CONTROLS.map(createControlItem));
  bar.append(list);
  container.append(bar);

  let state = initialStrip();
  let tuckTimer = null;

  function send(event) {
    state = nextStrip(state, event);
    bar.classList.toggle(VISIBLE_CLASS, state.visible);
  }

  /** Width of the bar in one layout. */
  function widthAs(layout) {
    bar.dataset.layout = layout;
    return bar.offsetWidth;
  }

  /** Pick the layout that fits; keeps the current one while the bar is not displayed. */
  function fit() {
    const previous = bar.dataset.layout;
    const fullWidth = widthAs("full");
    const keysWidth = widthAs("keys");
    bar.dataset.layout = fullWidth === 0 ? previous : stripLayout({
      windowWidth: container.clientWidth,
      fullWidth,
      keysWidth,
    });
  }

  function tuck(progress) {
    if (shouldTuck(progress)) send("tuck");
  }

  /** Show the bar and start its countdown (entry and re-entry). */
  function arrive() {
    clearTimeout(tuckTimer);
    send("arrive");
    tuckTimer = setTimeout(() => tuck({ moved: false, elapsedMs: TUCK_DELAY_MS }), TUCK_DELAY_MS);
  }

  const moved = () => tuck({ moved: true, elapsedMs: 0 });
  const toggle = () => send("toggle");

  window.addEventListener("resize", fit);
  // Observing the container also gives the first fit once it is laid out.
  const observer = new ResizeObserver(fit);
  observer.observe(container);
  document.fonts?.ready.then(fit);
  bar.dataset.layout = "full";

  function dispose() {
    clearTimeout(tuckTimer);
    observer.disconnect();
    window.removeEventListener("resize", fit);
    bar.remove();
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
  const soundButton = createButton("gallery-sound");
  soundButton.append(createElement("span", "gallery-sound-note", "♪"));
  soundButton.firstChild.setAttribute("aria-hidden", "true");
  const bottomLeft = createElement("div", "gallery-bottom-left");
  bottomLeft.append(exitButton, soundButton);
  const chips = createElement("div", "gallery-chips");
  const roomChip = createElement("p", "gallery-chip gallery-room-chip");
  const loadingChip = createElement("p", "gallery-chip gallery-loading-chip", LOADING_TEXT);
  loadingChip.setAttribute("role", "status");
  loadingChip.hidden = true;
  chips.append(roomChip, loadingChip);
  const resumeHint = createElement("p", "gallery-resume-hint", RESUME_TEXT);
  resumeHint.setAttribute("role", "status");
  resumeHint.hidden = true;
  container.append(resumeHint, bottomLeft, chips);
  crosshair.hidden = true;
  const controlsBar = createControlsBar(container);
  const root = container.closest("#gallery-root");

  let entry = initialEntry();
  let locked = false;

  /** Room index → its error chip. */
  const errorChips = new Map();

  exitButton.addEventListener("click", onExit);

  /** Mirror the sound state that scripts/landing.js owns. */
  function showSound() {
    const on = isSoundOn(document.documentElement.dataset.sound);
    soundButton.classList.toggle("is-muted", !on);
    soundButton.setAttribute("aria-pressed", String(!on));
    soundButton.setAttribute("aria-label", soundLabel(on));
    soundButton.title = soundLabel(on);
  }
  const requestSoundToggle = () => document.dispatchEvent(new CustomEvent(SOUND_TOGGLE_EVENT));
  soundButton.addEventListener("click", requestSoundToggle);
  document.addEventListener(SOUND_CHANGE_EVENT, showSound);
  showSound();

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

  /** Entry and re-entry: the controls bar, and no hint. */
  function arrive() {
    send("arrive");
    controlsBar.arrive();
  }

  /** The visitor left the map view: no hint, even though the lock may still be off. */
  const leaveMap = () => send("leaveMap");

  const handleKeyDown = (event) => {
    if (event.ctrlKey || event.metaKey || event.altKey || root.hidden) return;
    if (!event.repeat && event.key.toLowerCase() === SOUND_KEY) requestSoundToggle();
    if (HIDING_CLASSES.some((name) => root.classList.contains(name))) return;
    if (entry.walking && MOVEMENT_CODES.has(event.code)) controlsBar.moved();
    if (!event.repeat && event.key.toLowerCase() === TOGGLE_KEY) controlsBar.toggle();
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
    soundButton.removeEventListener("click", requestSoundToggle);
    document.removeEventListener(SOUND_CHANGE_EVENT, showSound);
    document.removeEventListener("keydown", handleKeyDown);
    controlsBar.dispose();
    resumeHint.remove();
    bottomLeft.remove();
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
