// Artwork info panel shown while zoomed into a painting (SPEC-03 behavior 3, NFR-9).
// Real HTML on the right side; all text is set with textContent only (NFR-5).

const TITLE_ID = "info-panel-title";
const LOADING_TEXT = "Loading…";
const UNAVAILABLE_TEXT = "Details unavailable";
const MEDIUM_LABEL = "Medium";
const ORIGIN_LABEL = "Place of origin";
const CREDIT_TEXT = "Art Institute of Chicago";
const BACK_TEXT = "Back";
const BACK_HINT = "Back to the gallery (Esc)";

/** Create an element with a class and optional text. */
function createElement(tag, className, text = "") {
  const element = document.createElement(tag);
  element.className = className;
  element.textContent = text;
  return element;
}

/** Append a <dt>/<dd> pair to `list` and return the <dd>. */
function addDetailRow(list, label) {
  const value = createElement("dd", "info-panel-value");
  list.append(createElement("dt", "info-panel-label", label), value);
  return value;
}

/**
 * Build the (hidden) info panel inside `container`.
 * @param {HTMLElement} container The #gallery-root element.
 * @param {{onBack:() => void}} callbacks `onBack` runs when the Back button is activated.
 * @returns {{open:(artwork:{title:string,artist:string,date:string}, loadDetail:() => Promise<{medium:string,origin:string}>) => void,
 *   close:() => void, dispose:() => void}}
 */
export function createInfoPanel(container, { onBack }) {
  const panel = createElement("aside", "info-panel");
  panel.setAttribute("role", "dialog");
  panel.setAttribute("aria-labelledby", TITLE_ID);
  panel.hidden = true;

  const title = createElement("h2", "info-panel-title");
  title.id = TITLE_ID;
  const artist = createElement("p", "info-panel-artist");
  const date = createElement("p", "info-panel-date");
  const details = createElement("dl", "info-panel-details");
  details.setAttribute("aria-live", "polite");
  const medium = addDetailRow(details, MEDIUM_LABEL);
  const origin = addDetailRow(details, ORIGIN_LABEL);
  const credit = createElement("p", "info-panel-credit", CREDIT_TEXT);
  const back = createElement("button", "info-panel-back", BACK_TEXT);
  back.type = "button";
  back.setAttribute("aria-label", BACK_HINT);

  panel.append(title, artist, date, details, credit, back);
  container.append(panel);
  back.addEventListener("click", onBack);

  let request = 0;

  function showDetail(text) {
    medium.textContent = text.medium;
    origin.textContent = text.origin;
  }

  /**
   * Show the panel with room data right away, then medium and origin from `loadDetail`.
   * Responses for an earlier open() are ignored. Focus moves to the Back button.
   */
  function open(artwork, loadDetail) {
    request += 1;
    const current = request;
    title.textContent = artwork.title;
    artist.textContent = artwork.artist;
    date.textContent = artwork.date;
    showDetail({ medium: LOADING_TEXT, origin: LOADING_TEXT });
    panel.hidden = false;
    back.focus();
    Promise.resolve()
      .then(loadDetail)
      .then(
        (detail) => {
          if (current === request) showDetail(detail);
        },
        () => {
          if (current === request) showDetail({ medium: UNAVAILABLE_TEXT, origin: UNAVAILABLE_TEXT });
        },
      );
  }

  function close() {
    request += 1;
    if (panel.contains(document.activeElement)) back.blur();
    panel.hidden = true;
  }

  function dispose() {
    back.removeEventListener("click", onBack);
    panel.remove();
  }

  return { open, close, dispose };
}
