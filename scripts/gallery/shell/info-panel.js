// The reading card (SPEC-10, ADR-013): a wall label lifted off the wall into free space beside
// the painting. It carries its real text all the way, blurred while small. Real HTML; all text is
// set with textContent only (NFR-5, NFR-9). SPEC-15: grouped like a museum label — who and what,
// the story, then a footer with the credit and a quiet Back. Owner: a star button to keep the
// painting for the exit receipt.

import { titleDate } from "../core/rehang.js";
import { STAR_TEXT } from "../core/receipt.js";

const TITLE_ID = "label-card-title";
const LOADING_DETAIL = Object.freeze({ medium: "Loading medium…", origin: "Loading place…" });
const UNAVAILABLE_DETAIL = Object.freeze({ medium: "Details unavailable", origin: "" });
const MEDIUM_LABEL = "Medium: ";
const ORIGIN_LABEL = "Place of origin: ";
const NATIONALITY_LABEL = "Nationality and dates: ";
const CREDIT_TEXT = "Art Institute of Chicago";
const BACK_TEXT = "← Back";
const ESC_TEXT = "Esc";
const BACK_HINT = "Back to the gallery (Esc)";
const SETTLED_CLASS = "is-settled";
const ENTERING_CLASS = "is-entering";
const LEAVING_CLASS = "is-leaving";
const BELOW_CLASS = "is-below";
const BELOW = "below";

/** Create an element with a class and optional text. */
function createElement(tag, className, text = "") {
  const element = document.createElement(tag);
  element.className = className;
  element.textContent = text;
  return element;
}

/** A line with a label only screen readers get; `value` is the element to fill. */
function createDetail(className, label) {
  const line = createElement("p", className);
  const value = createElement("span", "label-card-value");
  line.append(createElement("span", "label-card-hidden", label), value);
  line.setAttribute("aria-live", "polite");
  return { line, value };
}

/** Put text in a detail's value; with `crossfade` the old text fades out underneath it. */
function setValue(value, text, crossfade) {
  const before = value.firstElementChild?.textContent ?? "";
  if (before === text) return;
  const entering = createElement("span", "", text);
  value.replaceChildren(entering);
  if (!crossfade) return;
  entering.className = ENTERING_CLASS;
  const leaving = createElement("span", LEAVING_CLASS, before);
  leaving.setAttribute("aria-hidden", "true");
  leaving.addEventListener("animationend", () => leaving.remove());
  value.append(leaving);
}

/**
 * Build the (hidden) reading card inside `container`. The caller moves it: call place() for its
 * resting rect, show() on every frame of a glide and settle() at the end of the opening one.
 * @param {HTMLElement} container The #gallery-root element.
 * @param {{onBack:() => void, starAction?:{label:() => string, toggle:() => string}|null}} callbacks `onBack` runs when the Back button is activated.
 * @returns {{open:(artwork:{title:string,artist:string,nationality?:string,date:string,description:string}, detail:Promise<{medium:string,origin:string}>) => void,
 *   place:(area:import("../core/wall-labels.js").ScreenRect, mode:"beside"|"below") => void,
 *   getRest:() => import("../core/wall-labels.js").ScreenRect,
 *   show:(frame:{rect:import("../core/wall-labels.js").ScreenRect, opacity:number}, text:{stretch:number, blur:number}) => void,
 *   settle:() => void, startClose:() => void, close:() => void, dispose:() => void}}
 */
export function createInfoPanel(container, { onBack, starAction = null }) {
  const card = createElement("aside", "label-card");
  card.setAttribute("role", "dialog");
  card.setAttribute("aria-labelledby", TITLE_ID);
  card.hidden = true;

  const artist = createElement("p", "label-card-artist");
  const origin = createDetail("label-card-origin", ORIGIN_LABEL);
  const title = createElement("h2", "label-card-title");
  title.id = TITLE_ID;
  const titleText = createElement("span", "label-card-title-text");
  const date = createElement("span", "label-card-date");
  title.append(titleText, date);
  const medium = createDetail("label-card-medium", MEDIUM_LABEL);
  const description = createElement("p", "label-card-description");
  const credit = createElement("p", "label-card-credit", CREDIT_TEXT);
  const back = createElement("button", "label-card-back", BACK_TEXT);
  back.type = "button";
  back.setAttribute("aria-label", BACK_HINT);
  // Owner: plain text, no key cap: "← Back · Esc".
  const escHint = createElement("span", "label-card-esc", ` · ${ESC_TEXT}`);
  escHint.setAttribute("aria-hidden", "true");
  back.append(escHint);
  const who = createElement("div", "label-card-group");
  who.append(artist, origin.line, title, medium.line);
  const text = createElement("div", "label-card-text");
  text.append(who, description);
  const footer = createElement("div", "label-card-footer");
  // Star: text comes from starAction.label() on open and from toggle() on each click.
  const actions = createElement("div", "label-card-actions");
  const star = createElement("button", "label-card-star");
  star.type = "button";
  const showStar = (label) => {
    star.textContent = label;
    const on = label === STAR_TEXT.on;
    star.classList.toggle("is-starred", on);
    star.setAttribute("aria-pressed", String(on));
  };
  const handleStar = () => showStar(starAction.toggle());
  if (starAction) {
    star.addEventListener("click", handleStar);
    actions.append(star);
  }
  actions.append(back);
  footer.append(credit, actions);
  const content = createElement("div", "label-card-content");
  content.append(text, footer);

  card.append(content);
  container.append(card);
  back.addEventListener("click", onBack);

  let request = 0;
  /** True once a frame with the open card has been painted, so there is something to fade from. */
  let isPainted = false;
  let area = null;
  let isBelow = false;
  let rest = { left: 0, top: 0, width: 0, height: 0 };
  /** The artist's nationality and dates from the search, if AIC had them (preferred over place). */
  let nationality = "";

  /** The text's height decides the card's, so measure it again whenever the text changes. */
  function measure() {
    if (!area) return;
    const height = card.offsetHeight;
    const top = isBelow ? area.top : area.top + (area.height - height) / 2;
    card.style.top = `${top}px`;
    rest = { left: area.left, top, width: area.width, height };
  }

  function showDetail(detail) {
    setValue(medium.value, detail.medium, isPainted);
    const originText = nationality || detail.origin;
    setValue(origin.value, originText, isPainted);
    origin.line.hidden = originText === "";
    measure();
  }

  /**
   * Fill the card with room data right away; medium and origin show placeholders until `detail`
   * resolves. Results for an earlier open() are ignored. Focus moves to the Back button.
   */
  function open(artwork, detail) {
    request += 1;
    const current = request;
    titleText.textContent = artwork.title;
    date.textContent = titleDate(artwork.date);
    artist.textContent = artwork.artist;
    nationality = artwork.nationality ?? "";
    origin.line.firstElementChild.textContent = nationality ? NATIONALITY_LABEL : ORIGIN_LABEL;
    description.textContent = artwork.description;
    description.hidden = artwork.description === "";
    card.classList.remove(SETTLED_CLASS);
    card.inert = false;
    isPainted = false;
    requestAnimationFrame(() => requestAnimationFrame(() => {
      if (current === request) isPainted = true;
    }));
    card.hidden = false;
    text.scrollTop = 0;
    showDetail(LOADING_DETAIL);
    if (starAction) showStar(starAction.label());
    back.focus({ preventScroll: true, focusVisible: false });
    detail.then(
      (loaded) => {
        if (current === request) showDetail(loaded);
      },
      () => {
        if (current === request) showDetail(UNAVAILABLE_DETAIL);
      },
    );
  }

  function place(nextArea, mode) {
    area = nextArea;
    isBelow = mode === BELOW;
    card.classList.toggle(BELOW_CLASS, isBelow);
    card.style.left = `${area.left}px`;
    card.style.width = `${area.width}px`;
    card.style.maxHeight = `${area.height}px`;
    measure();
  }

  function getRest() {
    return rest;
  }

  function show({ rect, opacity }, { stretch, blur }) {
    const move = `translate(${rect.left - rest.left}px, ${rect.top - rest.top}px)`;
    card.style.transform = `${move} scale(${rect.width / rest.width}, ${rect.height / rest.height})`;
    card.style.opacity = String(opacity);
    content.style.transform = `scaleY(${stretch})`;
    content.style.filter = blur > 0 ? `blur(${blur}px)` : "";
  }

  function settle() {
    card.style.transform = "";
    card.style.opacity = "";
    content.style.transform = "";
    content.style.filter = "";
    card.classList.add(SETTLED_CLASS);
  }

  /** Stop taking input while the card glides back. */
  function startClose() {
    request += 1;
    if (card.contains(document.activeElement)) back.blur();
    card.inert = true;
    card.classList.remove(SETTLED_CLASS);
  }

  function close() {
    card.hidden = true;
    area = null;
  }

  function dispose() {
    request += 1;
    back.removeEventListener("click", onBack);
    star.removeEventListener("click", handleStar);
    card.remove();
  }

  return { open, place, getRest, show, settle, startClose, close, dispose };
}
