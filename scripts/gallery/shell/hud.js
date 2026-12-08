// HTML overlay: start card, room chip, loading chip, crosshair (SPEC-02 behavior 8).
// All text is set with textContent only.

const START_TITLE = "Reverie";
const START_ACTION = "Click to start";
const CONTROLS_HINT = "Click to look around · WASD to move · Click a painting to inspect · Esc to release";
const LOADING_TEXT = "Loading artworks…";

/** Create an element with a class and optional text. */
function createElement(tag, className, text = "") {
  const element = document.createElement(tag);
  element.className = className;
  element.textContent = text;
  return element;
}

/**
 * Build the HUD inside `container`.
 * @param {HTMLElement} container HUD container inside #gallery-root.
 * @param {HTMLElement} crosshair Crosshair element (shown only while looking around).
 * @param {{onStart:() => void}} callbacks Called when the visitor clicks the start card.
 * @returns {{setRoom:(index:number, roomCount:number, eraLabel:string) => void,
 *   setLoading:(loading:boolean) => void, setLocked:(locked:boolean) => void, dispose:() => void}}
 */
export function createHud(container, crosshair, { onStart }) {
  const startCard = createElement("button", "gallery-start");
  startCard.type = "button";
  startCard.append(
    createElement("span", "gallery-start-title", START_TITLE),
    createElement("span", "gallery-start-hint", CONTROLS_HINT),
    createElement("span", "gallery-start-action", START_ACTION),
  );
  const chips = createElement("div", "gallery-chips");
  const roomChip = createElement("p", "gallery-chip gallery-room-chip");
  const loadingChip = createElement("p", "gallery-chip gallery-loading-chip", LOADING_TEXT);
  loadingChip.setAttribute("role", "status");
  loadingChip.hidden = true;
  chips.append(roomChip, loadingChip);
  container.append(startCard, chips);
  crosshair.hidden = true;

  startCard.addEventListener("click", onStart);

  /** Show "Room n of N — Era" for the room the visitor is in. */
  function setRoom(index, roomCount, eraLabel) {
    roomChip.textContent = `Room ${index + 1} of ${roomCount} — ${eraLabel}`;
  }

  function setLoading(loading) {
    loadingChip.hidden = !loading;
  }

  function setLocked(locked) {
    startCard.hidden = locked;
    crosshair.hidden = !locked;
  }

  function dispose() {
    startCard.removeEventListener("click", onStart);
    startCard.remove();
    chips.remove();
  }

  return { setRoom, setLoading, setLocked, dispose };
}
