// HTML overlay: start card, room chip, loading chip, crosshair (SPEC-02 behavior 8),
// plus the Exit control, per-room error chips with Retry and the desktop-only notice (SPEC-04b).
// The full start card shows on first entry and after Exit; any other unlock (Esc, zoom)
// shows only a small "Click to continue" hint near the crosshair.
// All text is set with textContent only.

const START_TITLE = "Reverie";
const START_ACTION = "Click to start";
const CONTROLS_HINT = "Click to look around · WASD to move · Click a painting to inspect · M for map · Esc to release";
const LOADING_TEXT = "Loading artworks…";
const RESUME_TEXT = "Click to continue";
const EXIT_TEXT = "← Exit";
const EXIT_LABEL = "Exit to the landing page";
const RETRY_TEXT = "Retry";
const BACK_TEXT = "Back";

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

/**
 * Build the HUD inside `container`.
 * @param {HTMLElement} container HUD container inside #gallery-root.
 * @param {HTMLElement} crosshair Crosshair element (shown only while looking around).
 * @param {{onStart:() => void, onExit:() => void}} callbacks `onStart` runs when the visitor
 *   clicks the start card, `onExit` when they click "← Exit".
 * @returns {{setRoom:(index:number, roomCount:number, eraLabel:string) => void,
 *   setLoading:(loading:boolean) => void, setLocked:(locked:boolean) => void, showStartCard:() => void,
 *   isStartCardShown:() => boolean,
 *   showRoomError:(index:number, eraLabel:string, onRetry:() => void) => void,
 *   clearRoomError:(index:number) => void, dispose:() => void}}
 */
export function createHud(container, crosshair, { onStart, onExit }) {
  const startCard = createButton("gallery-start", "");
  startCard.append(
    createElement("span", "gallery-start-title", START_TITLE),
    createElement("span", "gallery-start-hint", CONTROLS_HINT),
    createElement("span", "gallery-start-action", START_ACTION),
  );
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
  container.append(startCard, resumeHint, exitButton, chips);
  crosshair.hidden = true;

  let locked = false;
  let startCardPending = true;

  /** Room index → its error chip. */
  const errorChips = new Map();

  startCard.addEventListener("click", onStart);
  exitButton.addEventListener("click", onExit);

  /** Show "Room n of N — Era" for the room the visitor is in. */
  function setRoom(index, roomCount, eraLabel) {
    roomChip.textContent = `Room ${index + 1} of ${roomCount} — ${eraLabel}`;
  }

  function setLoading(loading) {
    loadingChip.hidden = !loading;
  }

  function render() {
    startCard.hidden = locked || !startCardPending;
    resumeHint.hidden = locked || startCardPending;
    crosshair.hidden = !locked;
  }

  /** Locked: crosshair only. Unlocked: the start card if pending, otherwise the resume hint. */
  function setLocked(isLocked) {
    locked = isLocked;
    if (locked) startCardPending = false;
    render();
  }

  /** Show the full start card at the next unlock (or now, if unlocked). Used after Exit. */
  function showStartCard() {
    startCardPending = true;
    render();
  }

  function isStartCardShown() {
    return !startCard.hidden;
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
    startCard.removeEventListener("click", onStart);
    exitButton.removeEventListener("click", onExit);
    startCard.remove();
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
