// HTML overlay: contextual hints and the controls list (H), "Click to continue" hint, room chip, loading chip, crosshair
// (SPEC-02 behavior 8, SPEC-12), plus the Exit control, per-room error chips with Retry and the
// desktop-only notice (SPEC-04b). All text is set with textContent only.

import { initialEntry, nextEntry } from "../core/hud-layout.js";
import {
  CONTROLS_SHOW_MS, HINTS, HINT_FADE_MS, HINT_SHOW_MS, doneDelay, initialHints, nextHints,
} from "../core/hints.js";
import {
  SOUND_CHANGE_EVENT, SOUND_KEY, SOUND_TOGGLE_EVENT, isSoundOn, soundLabel,
} from "../core/sound.js";

const LOADING_TEXT = "Loading artworks…";
const RESUME_TEXT = "Click to continue · H for controls";
const EXIT_TEXT = "← Exit";
const ESC_TEXT = "Esc";
const EXIT_LABEL = "Exit to the landing page";
const RETRY_TEXT = "Retry";
const BACK_TEXT = "Back";
const CONTROLS_LABEL = "Controls";
const TOGGLE_KEY = "h";
/** SPEC-15: hang the next set in the room you are in. */
const REHANG_KEY = "r";
const VISIBLE_CLASS = "is-visible";
/** Hints and the controls list are hidden in these views (see styles/gallery.css), so H does nothing there. */
const HIDING_CLASSES = ["is-zoomed", "is-map-view", "is-camera"];
const MOVEMENT_CODES = new Set([
  "KeyW", "KeyA", "KeyS", "KeyD", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight",
]);
/** The full controls list (H), in order. */
const CONTROLS = [
  { key: "WASD", word: "move" },
  { key: "M", word: "map" },
  { key: "ESC", word: "release" },
  { key: "H", word: "hide" },
  { key: "N", word: "sound" },
  { key: "R", word: "rehang" },
  { key: "C", word: "camera" },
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

/** One item of the controls list: a gold key and its word. */
function createControlItem({ key, word }) {
  const item = createElement("li", "gallery-controls-item");
  item.append(createElement("kbd", "gallery-key", key), createElement("span", "gallery-controls-word", word));
  return item;
}

const HOVER_CLASS = "is-painting-hover";
const BENCH_HOVER_CLASS = "is-bench-hover";
const SEATED_CLASS = "is-seated";
const ZOOMED_CLASS = "is-zoomed";
const MAP_VIEW_CLASS = "is-map-view";

/**
 * Contextual hints (owner revision of SPEC-12, core/hints.js): one short boxless line near the
 * bottom at the moment it helps, each once per visit; and the full controls list, shown with H.
 * Painting-in-sight, zoom and map view are read from #gallery-root's classes (zoom.js, map-view.js).
 * @param {HTMLElement} container HUD container.
 * @param {HTMLElement} root #gallery-root.
 * @returns {{arrive:() => void, moved:() => void, roomChanged:() => void, toggleList:() => void,
 *   dispose:() => void}}
 */
function createHints(container, root) {
  const hint = createElement("p", "gallery-hint");
  hint.setAttribute("role", "status");
  const hintKey = createElement("kbd", "gallery-key");
  const hintText = createElement("span", "gallery-hint-text");
  hint.append(hintKey, hintText);
  const standHint = createElement("p", "gallery-stand-hint");
  standHint.append(createElement("kbd", "gallery-key", "WASD"), createElement("span", "gallery-hint-text", "to stand"));

  const list = createElement("section", "gallery-controls");
  list.setAttribute("aria-label", CONTROLS_LABEL);
  const items = createElement("ul", "gallery-controls-list");
  items.append(...CONTROLS.map(createControlItem));
  list.append(items);
  container.append(hint, standHint, list);

  let state = initialHints();
  let expireTimer = null;
  let swapTimer = null;
  /** An action that came too soon to end the hint on screen, waiting for HINT_MIN_MS. */
  let deferred = null;
  /** When the hint now on screen became visible (performance.now()), or null. */
  let shownAt = null;

  /** Fade the old hint out, then the new one in; never swap text while it is visible. */
  function show(id) {
    clearTimeout(expireTimer);
    clearTimeout(swapTimer);
    const reveal = () => {
      shownAt = null;
      if (!id) return;
      hintKey.textContent = HINTS[id].key;
      hintText.textContent = HINTS[id].text;
      hint.classList.add(VISIBLE_CLASS);
      shownAt = performance.now();
      expireTimer = setTimeout(() => send("expire"), HINT_SHOW_MS);
    };
    if (hint.classList.contains(VISIBLE_CLASS)) {
      hint.classList.remove(VISIBLE_CLASS);
      swapTimer = setTimeout(reveal, HINT_FADE_MS);
    } else {
      reveal();
    }
  }

  function send(event) {
    const next = nextHints(state, event);
    if (next.current === state.current) {
      state = next;
      return;
    }
    // An action may only end the hint on screen once it has been up HINT_MIN_MS.
    const wait = event === "expire" || shownAt === null ? 0 : doneDelay(performance.now() - shownAt);
    if (wait > 0) {
      if (deferred === null) {
        deferred = setTimeout(() => {
          deferred = null;
          send(event);
        }, wait);
      }
      return;
    }
    state = next;
    show(state.current);
  }

  // The first painting in sight, the first zoom and the first map view, from root's classes.
  const observer = new MutationObserver(() => {
    if (root.classList.contains(HOVER_CLASS)) send("paintingInSight");
    if (root.classList.contains(BENCH_HOVER_CLASS)) send("benchInSight");
    if (root.classList.contains(SEATED_CLASS)) send("sat");
    if (root.classList.contains(ZOOMED_CLASS)) send("zoomed");
    if (root.classList.contains(MAP_VIEW_CLASS)) send("mapOpened");
  });
  observer.observe(root, { attributes: true, attributeFilter: ["class"] });

  /** H shows the controls list; it fades by itself after CONTROLS_SHOW_MS, or on H again. */
  let listTimer = null;
  const toggleList = () => {
    clearTimeout(listTimer);
    if (list.classList.toggle(VISIBLE_CLASS)) {
      listTimer = setTimeout(() => list.classList.remove(VISIBLE_CLASS), CONTROLS_SHOW_MS);
    }
  };

  function arrive() {
    clearTimeout(listTimer);
    list.classList.remove(VISIBLE_CLASS);
    send("arrive");
  }

  function dispose() {
    clearTimeout(listTimer);
    clearTimeout(expireTimer);
    clearTimeout(swapTimer);
    clearTimeout(deferred);
    observer.disconnect();
    hint.remove();
    standHint.remove();
    list.remove();
  }

  return { arrive, moved: () => send("moved"), roomChanged: () => send("roomChanged"), toggleList, dispose };
}

/**
 * Build the HUD inside `container`.
 * @param {HTMLElement} container HUD container inside #gallery-root.
 * @param {HTMLElement} crosshair Crosshair element (shown only while looking around).
 * @param {{onExit:() => void, onRehang?:() => void}} callbacks `onExit` runs when the visitor clicks
 *   "← Exit"; `onRehang` when they press R outside zoom and the map view. Looking
 *   around with a canvas click is the caller's job.
 * @returns {{setRoom:(index:number, roomCount:number, eraLabel:string) => void,
 *   setLoading:(loading:boolean) => void, setLocked:(locked:boolean) => void, arrive:() => void,
 *   leaveMap:() => void,
 *   showRoomError:(index:number, eraLabel:string, onRetry:() => void) => void,
 *   clearRoomError:(index:number) => void, dispose:() => void}}
 */
export function createHud(container, crosshair, { onExit, onRehang = () => {} }) {
  const exitButton = createButton("gallery-exit");
  exitButton.setAttribute("aria-label", EXIT_LABEL);
  // While the mouse is captured the cursor is hidden, so Exit can't be clicked: show Esc beside it.
  const escKey = createElement("kbd", "gallery-exit-key", ESC_TEXT);
  escKey.setAttribute("aria-hidden", "true");
  // Owner request: how many paintings are starred for the exit receipt, beside Exit.
  const starCount = createElement("span", "gallery-exit-stars");
  starCount.hidden = true;
  exitButton.append(escKey, createElement("span", "gallery-exit-text", EXIT_TEXT), starCount);
  const soundButton = createButton("gallery-sound");
  soundButton.append(createElement("span", "gallery-sound-note", "♪"));
  soundButton.firstChild.setAttribute("aria-hidden", "true");

  const chips = createElement("div", "gallery-chips");
  const roomChip = createElement("p", "gallery-chip gallery-room-chip");
  const loadingChip = createElement("p", "gallery-chip gallery-loading-chip", LOADING_TEXT);
  loadingChip.setAttribute("role", "status");
  loadingChip.hidden = true;
  chips.append(roomChip, loadingChip);
  const resumeHint = createElement("p", "gallery-resume-hint", RESUME_TEXT);
  resumeHint.setAttribute("role", "status");
  resumeHint.hidden = true;
  container.append(resumeHint, exitButton, soundButton, chips);
  crosshair.hidden = true;
  const root = container.closest("#gallery-root");
  const hints = createHints(container, root);
  /** The room the visitor arrived in; reaching another one brings up the map hint. */
  let arrivalRoom = null;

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
    if (arrivalRoom === null) arrivalRoom = index;
    else if (index !== arrivalRoom) hints.roomChanged();
  }

  /** Show "★ n" on the Exit pill while paintings are starred. */
  function setStars(count) {
    starCount.textContent = `★ ${count}`;
    starCount.hidden = count === 0;
    exitButton.setAttribute("aria-label", count > 0 ? `${EXIT_LABEL} (${count} starred, prints your receipt)` : EXIT_LABEL);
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
    exitButton.classList.toggle("is-locked", locked);
    send(locked ? "lock" : "unlock");
  }

  /** Entry and re-entry: the walking hint (first time only), and no "Click to continue". */
  function arrive() {
    send("arrive");
    hints.arrive();
  }

  /** The visitor left the map view: no hint, even though the lock may still be off. */
  const leaveMap = () => send("leaveMap");
  /** The visitor came back from a painting: no hint, even though the lock may still be off. */
  const leaveZoom = () => send("leaveZoom");

  const handleKeyDown = (event) => {
    if (event.ctrlKey || event.metaKey || event.altKey || root.hidden) return;
    if (!event.repeat && event.key.toLowerCase() === SOUND_KEY) requestSoundToggle();
    if (HIDING_CLASSES.some((name) => root.classList.contains(name))) return;
    if (entry.walking && MOVEMENT_CODES.has(event.code)) hints.moved();
    if (!event.repeat && event.key.toLowerCase() === TOGGLE_KEY) hints.toggleList();
    if (!event.repeat && event.key.toLowerCase() === REHANG_KEY) onRehang();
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
    hints.dispose();
    resumeHint.remove();
    exitButton.remove();
    soundButton.remove();
    chips.remove();
    errorChips.clear();
  }

  return { setRoom, setStars, setLoading, setLocked, arrive, leaveMap, leaveZoom, showRoomError, clearRoomError, dispose };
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
