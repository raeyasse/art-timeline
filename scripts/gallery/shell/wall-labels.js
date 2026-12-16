// Museum wall labels (SPEC-10, ADR-013): scribbled cards beside the paintings, in one instanced
// mesh with one shared texture, plus one overlay that shows the real text of the last card read.
// Positions and text wrapping come from core/wall-labels.js.

import {
  BoxGeometry, CanvasTexture, InstancedMesh, Mesh, MeshStandardMaterial, Object3D, PlaneGeometry, SRGBColorSpace,
} from "three";
import { LABEL, labelRect, wrapText } from "../core/wall-labels.js";
import { createFrameShadows } from "./frame-shadows.js";

const CARD_COLOR = "#f6f1e6";
const GOLD_COLOR = "#b8975a";
const DARK_INK = "#2a2520";
const SOFT_INK = "#5f574c";
const CARD_ROUGHNESS = 0.9;
const ANISOTROPY = 8;

const SCRIBBLE_WIDTH = 384;
const SCRIBBLE_HEIGHT = 256;
/** Scribbled lines as [left, top, width, height, color], shares of the card. */
const SCRIBBLES = [
  [0.1, 0.14, 0.34, 0.05, "#6f675b"],
  [0.1, 0.28, 0.66, 0.075, "#5c554a"],
  [0.1, 0.45, 0.24, 0.04, "#a39b8d"],
  [0.1, 0.56, 0.72, 0.04, "#b0a899"],
  [0.1, 0.66, 0.52, 0.04, "#b0a899"],
  [0.1, 0.79, 0.12, 0.018, GOLD_COLOR],
  [0.1, 0.86, 0.4, 0.035, "#b9b1a3"],
];
/** Texture point of plain card, for the box's sides and back. */
const BLANK_UV = 0.02;
const FRONT_FACE_START = 16;
const FRONT_FACE_END = 20;

/** The overlay sits this far in front of the card it covers. */
const OVERLAY_OFFSET = 0.0005;
const SLOT_WALL_OFFSET = 0.05;
/** Raises the shadow's center: shadowRect() drops it as far as a whole frame's. */
const SHADOW_LIFT = 0.017;

const TEXT_WIDTH = 768;
const TEXT_HEIGHT = 512;
const TEXT_LEFT = 60;
const TEXT_TOP = 46;
const TEXT_MAX_WIDTH = TEXT_WIDTH - 2 * TEXT_LEFT;
const RULE_WIDTH = 72;
const RULE_HEIGHT = 3;
const CREDIT_TEXT = "Art Institute of Chicago";
const ARTIST_FONT = "500 34px 'Jost'";
const TITLE_FONT = "italic 400 60px 'Cormorant Garamond'";
const BODY_FONT = "400 28px 'Jost'";
const FONT_FALLBACK = ", serif";
const FONT_TIMEOUT_MS = 3000;

/** Canvas filled with the card color. */
function createCardCanvas(width, height) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = CARD_COLOR;
  ctx.fillRect(0, 0, width, height);
  return { canvas, ctx };
}

function createCardTexture(canvas) {
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = ANISOTROPY;
  return texture;
}

/** The unreadable text every label shows at rest. */
function createScribbleTexture() {
  const { canvas, ctx } = createCardCanvas(SCRIBBLE_WIDTH, SCRIBBLE_HEIGHT);
  for (const [left, top, width, height, color] of SCRIBBLES) {
    ctx.fillStyle = color;
    ctx.fillRect(left * SCRIBBLE_WIDTH, top * SCRIBBLE_HEIGHT, width * SCRIBBLE_WIDTH, height * SCRIBBLE_HEIGHT);
  }
  return createCardTexture(canvas);
}

/** Card box whose front shows the whole texture and whose other faces are plain. */
function createCardGeometry() {
  const geometry = new BoxGeometry(LABEL.width, LABEL.height, LABEL.thickness);
  const { uv } = geometry.attributes;
  for (let i = 0; i < uv.count; i += 1) {
    if (i < FRONT_FACE_START || i >= FRONT_FACE_END) uv.setXY(i, BLANK_UV, BLANK_UV);
  }
  return geometry;
}

/** Draw `text` from height `y` in wrapped lines; returns the height below it. */
function drawText(ctx, text, y, { font, color, lineHeight, maxLines }) {
  ctx.font = font + FONT_FALLBACK;
  ctx.fillStyle = color;
  const measure = (piece) => ctx.measureText(piece).width;
  const lines = wrapText(String(text), measure, TEXT_MAX_WIDTH, maxLines);
  lines.forEach((line, i) => ctx.fillText(line, TEXT_LEFT, y + i * lineHeight));
  return y + lines.length * lineHeight;
}

/** Draw a card's real text. `medium` and `origin` may still be missing. */
function drawCard(ctx, { title, artist, date, medium = "", origin = "" }) {
  ctx.fillStyle = CARD_COLOR;
  ctx.fillRect(0, 0, TEXT_WIDTH, TEXT_HEIGHT);
  ctx.textBaseline = "top";
  const body = { font: BODY_FONT, color: SOFT_INK, lineHeight: 36, maxLines: 1 };
  let y = drawText(ctx, artist, TEXT_TOP, { font: ARTIST_FONT, color: DARK_INK, lineHeight: 42, maxLines: 1 });
  y = drawText(ctx, origin, y, body) + 8;
  y = drawText(ctx, title, y, { font: TITLE_FONT, color: DARK_INK, lineHeight: 62, maxLines: 2 }) + 12;
  y = drawText(ctx, date, y, body);
  y = drawText(ctx, medium, y, { ...body, maxLines: 2 }) + 12;
  ctx.fillStyle = GOLD_COLOR;
  ctx.fillRect(TEXT_LEFT, y, RULE_WIDTH, RULE_HEIGHT);
  drawText(ctx, CREDIT_TEXT, y + 16, body);
}

/**
 * Wait until the label's fonts can draw this text, at most FONT_TIMEOUT_MS. Never rejects: after
 * a timeout or a failed font the text is drawn with what is available.
 */
function loadFonts({ title, artist, date, medium = "", origin = "" }) {
  const fonts = Promise.all([
    document.fonts.load(ARTIST_FONT, String(artist)),
    document.fonts.load(TITLE_FONT, String(title)),
    document.fonts.load(BODY_FONT, `${date} ${medium} ${origin} ${CREDIT_TEXT}`),
  ]);
  let timer = 0;
  const timeout = new Promise((resolve) => {
    timer = setTimeout(resolve, FONT_TIMEOUT_MS);
  });
  return Promise.race([fonts, timeout]).catch(() => {}).finally(() => clearTimeout(timer));
}

/**
 * The wall labels of all paintings. One label at a time can be lifted off the wall and put back
 * with its real text; it stays readable until the next one is lifted.
 * @param {import("three").Scene} scene Target scene.
 * @param {number} capacity Most labels there can be.
 * @returns {{add:(painting:{slot:object, placement:object}) => void,
 *   getRect:(painting:object) => import("../core/wall-labels.js").LabelRect|null,
 *   lift:(painting:object) => void, setText:(painting:object, text:object) => void, land:() => void,
 *   dispose:() => void}}
 *   `add` hangs a label once a painting's size is final; `getRect` is null before that. `lift`
 *   takes a label off the wall and returns the previous one to scribbles; `setText` draws the
 *   lifted label's {title, artist, date, medium?, origin?}; `land` puts it back.
 */
export function createWallLabels(scene, capacity) {
  const geometry = createCardGeometry();
  const scribbles = createScribbleTexture();
  const material = new MeshStandardMaterial({ map: scribbles, roughness: CARD_ROUGHNESS, metalness: 0 });
  const cards = new InstancedMesh(geometry, material, capacity);
  cards.count = 0;
  cards.frustumCulled = false;
  const shadows = createFrameShadows(scene, capacity);

  const { canvas, ctx } = createCardCanvas(TEXT_WIDTH, TEXT_HEIGHT);
  const textTexture = createCardTexture(canvas);
  const overlayGeometry = new PlaneGeometry(LABEL.width, LABEL.height);
  const overlayMaterial = new MeshStandardMaterial({ map: textTexture, roughness: CARD_ROUGHNESS, metalness: 0 });
  const overlay = new Mesh(overlayGeometry, overlayMaterial);
  overlay.visible = false;
  scene.add(cards, overlay);

  /** Painting → {index, shadowIndex, rect}. */
  const labels = new Map();
  const dummy = new Object3D();
  let active = null;
  let isLifted = false;
  let isDrawn = false;
  let textVersion = 0;
  let disposed = false;

  /** Show or hide one card and its shadow. */
  function writeLabel({ index, shadowIndex, rect }, visible) {
    dummy.position.copy(rect.center);
    dummy.rotation.y = rect.rotationY;
    dummy.scale.setScalar(visible ? 1 : 0);
    dummy.updateMatrix();
    cards.setMatrixAt(index, dummy.matrix);
    cards.instanceMatrix.needsUpdate = true;
    const outOfWall = LABEL.standoff + LABEL.thickness / 2 - SLOT_WALL_OFFSET;
    const slot = {
      x: rect.center.x - Math.sin(rect.rotationY) * outOfWall,
      z: rect.center.z - Math.cos(rect.rotationY) * outOfWall,
      rotationY: rect.rotationY,
    };
    const size = visible ? 1 : 0;
    shadows.set(shadowIndex, slot, {
      outerWidth: LABEL.width * size, outerHeight: LABEL.height * size, centerY: rect.center.y + SHADOW_LIFT,
    });
  }

  function add(painting) {
    if (labels.has(painting) || labels.size >= capacity) return;
    const rect = labelRect(painting.slot, painting.placement);
    const label = { index: cards.count, shadowIndex: shadows.add(), rect };
    cards.count += 1;
    labels.set(painting, label);
    writeLabel(label, !(isLifted && painting === active));
    updateOverlay();
  }

  function getRect(painting) {
    return labels.get(painting)?.rect ?? null;
  }

  /** The real text shows only while its card is on the wall and drawn. */
  function updateOverlay() {
    const rect = active && getRect(active);
    overlay.visible = Boolean(rect) && !isLifted && isDrawn;
    if (!overlay.visible) return;
    overlay.position.copy(rect.center);
    overlay.rotation.y = rect.rotationY;
    overlay.translateZ(LABEL.thickness / 2 + OVERLAY_OFFSET);
  }

  function lift(painting) {
    active = painting;
    isLifted = true;
    isDrawn = false;
    textVersion += 1;
    const label = labels.get(painting);
    if (label) writeLabel(label, false);
    updateOverlay();
  }

  /** Only the newest text is drawn, however the font requests finish. */
  async function setText(painting, text) {
    if (painting !== active) return;
    textVersion += 1;
    const version = textVersion;
    await loadFonts(text);
    if (disposed || version !== textVersion) return;
    drawCard(ctx, text);
    textTexture.needsUpdate = true;
    isDrawn = true;
    updateOverlay();
  }

  function land() {
    isLifted = false;
    const label = labels.get(active);
    if (label) writeLabel(label, true);
    updateOverlay();
  }

  function dispose() {
    disposed = true;
    scene.remove(cards, overlay);
    shadows.dispose();
    cards.dispose();
    geometry.dispose();
    material.dispose();
    scribbles.dispose();
    overlayGeometry.dispose();
    overlayMaterial.dispose();
    textTexture.dispose();
    labels.clear();
  }

  return { add, getRect, lift, setText, land, dispose };
}
