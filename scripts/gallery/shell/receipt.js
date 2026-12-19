// The exit receipt (owner request): when a visitor who starred paintings clicks Exit, a museum
// receipt feeds out of a slot at the top of the screen — museum name, visit date, the starred
// works (title, artist, era) and a short quote — with Download (a high-resolution PNG), Leave and
// Keep exploring. It is drawn on a canvas, so the download is exactly what the screen shows.

import { receiptFileName } from "../core/receipt.js";

/** Receipt width in CSS pixels; the canvas is drawn at SCALE times that for a sharp download. */
const WIDTH = 380;
const SCALE = 3;
const PAD = 30;
const PAPER = "#f8f5ee";
const INK = "#26221e";
const MUTED = "#7b7166";
const GOLD = "#a8833c";
const SERIF = "'Cormorant Garamond', Georgia, serif";
const SANS = "'Jost', 'Helvetica Neue', Arial, sans-serif";
/** The feed: paper advances in short steps, like a thermal printer. */
const FEED_MS = 2600;
const ZIGZAG = 7;

function element(tag, className, text = "") {
  const node = document.createElement(tag);
  if (className) node.className = className;
  node.textContent = text;
  return node;
}

function button(className, text) {
  const node = element("button", className, text);
  node.type = "button";
  return node;
}

/** Split text into lines that fit `width` with the context's current font. */
function wrap(context, text, width) {
  const words = String(text).split(/\s+/).filter(Boolean);
  const lines = [];
  let line = "";
  for (const word of words) {
    const next = line ? `${line} ${word}` : word;
    if (line && context.measureText(next).width > width) {
      lines.push(line);
      line = word;
    } else {
      line = next;
    }
  }
  if (line) lines.push(line);
  return lines;
}

/**
 * Draw (or only measure) the receipt. Returns the height used, in CSS pixels.
 * @param {CanvasRenderingContext2D} context Scaled so 1 unit = 1 CSS pixel.
 * @param {ReturnType<typeof import("../core/receipt.js").receiptModel>} model
 * @param {boolean} draw False to measure only.
 */
function layout(context, model, draw) {
  let y = PAD + 8;
  const inner = WIDTH - PAD * 2;
  const set = (font, color = INK, align = "left", spacing = "0px") => {
    context.font = font;
    context.fillStyle = color;
    context.textAlign = align;
    if ("letterSpacing" in context) context.letterSpacing = spacing;
  };
  const text = (value, x, lineHeight) => {
    if (draw) context.fillText(value, x, y);
    y += lineHeight;
  };
  const rule = () => {
    y += 6;
    if (draw) {
      context.save();
      context.strokeStyle = "rgba(38, 34, 30, 0.45)";
      context.setLineDash([3, 3]);
      context.lineWidth = 0.8;
      context.beginPath();
      context.moveTo(PAD, y);
      context.lineTo(WIDTH - PAD, y);
      context.stroke();
      context.restore();
    }
    y += 18;
  };
  const row = (label, value) => {
    set(`400 11px ${SANS}`, MUTED);
    if (draw) context.fillText(label, PAD, y);
    set(`500 11px ${SANS}`, INK, "right");
    if (draw) context.fillText(value, WIDTH - PAD, y);
    y += 19;
  };

  context.textBaseline = "alphabetic";
  y += 22;
  set(`600 34px ${SERIF}`, INK, "center", "8px");
  text(model.title, WIDTH / 2 + 4, 20);
  set(`400 8.5px ${SANS}`, MUTED, "center", "1.6px");
  for (const line of wrap(context, model.subtitle.toUpperCase(), inner - 20)) text(line, WIDTH / 2, 13);
  y += 4;
  rule();
  row(model.visit, model.date);
  rule();
  for (const [label, value] of model.facts) row(label, value);
  rule();

  set(`500 9px ${SANS}`, GOLD, "left", "2.2px");
  text("STARRED WORKS", PAD, 22);
  for (const item of model.items) {
    set(`500 10px ${SANS}`, MUTED, "left", "1px");
    if (draw) context.fillText(item.number, PAD, y);
    set(`italic 400 16px ${SERIF}`, INK, "left");
    for (const line of wrap(context, item.title, inner - 30)) text(line, PAD + 30, 18);
    set(`400 10.5px ${SANS}`, INK, "left");
    const by = item.date ? `${item.artist} · ${item.date}` : item.artist;
    for (const line of wrap(context, by, inner - 30)) text(line, PAD + 30, 14);
    set(`400 8.5px ${SANS}`, MUTED, "left", "1.4px");
    text(item.era.toUpperCase(), PAD + 30, 22);
  }
  rule();

  set(`italic 400 17px ${SERIF}`, INK, "center");
  for (const line of wrap(context, `“${model.quote.text}”`, inner - 16)) text(line, WIDTH / 2, 21);
  y += 2;
  set(`400 8.5px ${SANS}`, MUTED, "center", "1.2px");
  for (const line of wrap(context, model.quote.source.toUpperCase(), inner)) text(line, WIDTH / 2, 13);
  y += 8;
  rule();

  // A decorative barcode from the visit number.
  const code = model.visit.replace(/\D/g, "");
  if (draw) {
    context.fillStyle = INK;
    let x = WIDTH / 2 - 90;
    for (let i = 0; i < 44; i += 1) {
      const digit = Number(code[i % code.length]) + i;
      const bar = 1 + (digit % 3);
      context.fillRect(x, y, bar, 34);
      x += bar + 1.5 + ((digit * 7) % 3);
      if (x > WIDTH / 2 + 90) break;
    }
  }
  y += 48;
  set(`400 9px ${SANS}`, MUTED, "center", "3px");
  text(code, WIDTH / 2, 26);
  set(`italic 400 16px ${SERIF}`, INK, "center");
  text(model.thanks, WIDTH / 2, 20);
  return y + ZIGZAG + 10;
}

/** Draw the receipt onto a new canvas at SCALE. */
function renderReceipt(model) {
  const probe = document.createElement("canvas").getContext("2d");
  const height = Math.ceil(layout(probe, model, false));
  const canvas = document.createElement("canvas");
  canvas.width = WIDTH * SCALE;
  canvas.height = height * SCALE;
  canvas.style.width = `${WIDTH}px`;
  canvas.style.height = `${height}px`;
  const context = canvas.getContext("2d");
  context.scale(SCALE, SCALE);
  // Paper with a torn (zigzag) bottom edge.
  context.fillStyle = PAPER;
  context.beginPath();
  context.moveTo(0, 0);
  context.lineTo(WIDTH, 0);
  context.lineTo(WIDTH, height - ZIGZAG);
  for (let x = WIDTH; x > 0; x -= ZIGZAG * 2) {
    context.lineTo(x - ZIGZAG, height);
    context.lineTo(Math.max(0, x - ZIGZAG * 2), height - ZIGZAG);
  }
  context.closePath();
  context.fill();
  layout(context, model, true);
  return canvas;
}

/**
 * The receipt overlay.
 * @param {HTMLElement} root #gallery-root.
 * @returns {{show:(model:object, date:Date) => Promise<"leave"|"stay">, dispose:() => void}}
 */
export function createReceipt(root) {
  const overlay = element("div", "gallery-receipt");
  overlay.setAttribute("role", "dialog");
  overlay.setAttribute("aria-label", "Your visit receipt");
  overlay.hidden = true;
  const printer = element("div", "gallery-receipt-printer");
  const slot = element("div", "gallery-receipt-slot");
  const paper = element("div", "gallery-receipt-paper");
  printer.append(slot, paper);
  const actions = element("div", "gallery-receipt-actions");
  const download = button("gallery-receipt-button is-primary", "Download receipt");
  const leave = button("gallery-receipt-button", "Leave the museum");
  const stay = button("gallery-receipt-link", "Keep exploring");
  actions.append(download, leave, stay);
  overlay.append(printer, actions);
  root.append(overlay);

  let canvas = null;
  let fileName = "";
  let settle = null;

  download.addEventListener("click", () => {
    canvas?.toBlob((blob) => {
      if (!blob) return;
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = fileName;
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    }, "image/png");
  });

  function finish(choice) {
    overlay.hidden = true;
    overlay.classList.remove("is-printed");
    document.removeEventListener("keydown", handleKey);
    paper.replaceChildren();
    settle?.(choice);
    settle = null;
  }
  const handleKey = (event) => {
    if (event.key === "Escape") finish("stay");
  };
  leave.addEventListener("click", () => finish("leave"));
  stay.addEventListener("click", () => finish("stay"));

  async function show(model, date) {
    try {
      await Promise.all([
        document.fonts.load(`600 34px 'Cormorant Garamond'`),
        document.fonts.load(`italic 400 16px 'Cormorant Garamond'`),
        document.fonts.load(`400 11px 'Jost'`),
      ]);
    } catch {
      // Fonts unavailable: the fallbacks in SERIF and SANS print instead.
    }
    canvas = renderReceipt(model);
    fileName = receiptFileName(date);
    paper.replaceChildren(canvas);
    paper.style.setProperty("--feed-ms", `${FEED_MS}ms`);
    overlay.hidden = false;
    // Restart the feed animation, then reveal the buttons once the paper is out.
    overlay.classList.remove("is-printed");
    void paper.offsetWidth;
    overlay.classList.add("is-printing");
    setTimeout(() => {
      overlay.classList.add("is-printed");
      download.focus({ preventScroll: true });
    }, FEED_MS);
    document.addEventListener("keydown", handleKey);
    return new Promise((resolve) => { settle = resolve; });
  }

  function dispose() {
    document.removeEventListener("keydown", handleKey);
    overlay.remove();
  }

  return { show, dispose };
}
