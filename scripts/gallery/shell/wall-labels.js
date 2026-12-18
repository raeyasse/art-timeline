// Museum wall labels (SPEC-10, ADR-013): small cards beside the paintings, in one instanced mesh
// with one shared texture of nonsense text, plus one overlay that shows the real text of the last
// card read. Both textures are drawn by the same code, in the reading card's fonts and layout.
// Positions and text wrapping come from core/wall-labels.js.

import {
  BoxGeometry, CanvasTexture, InstancedMesh, Mesh, MeshStandardMaterial, Object3D, PlaneGeometry, SRGBColorSpace,
} from "three";
import { LABEL, labelRect, wrapText } from "../core/wall-labels.js";
import { createFrameShadows } from "./frame-shadows.js";
import { createConstantBake, createInstanceBake, setConstantBake, setInstanceBake, useBakedLight } from "./lighting.js";

const CARD_COLOR = "#f6f1e6";
const GOLD_COLOR = "#b8975a";
const DARK_INK = "#2a2520";
const SOFT_INK = "#5f574c";
const CARD_ROUGHNESS = 0.9;
const ANISOTROPY = 8;

/** What every label says at rest: made-up words, so it can't be mistaken for a real artwork. */
const NONSENSE_TEXT = Object.freeze({
  artist: "Averno Talisandi",
  origin: "Vellona",
  title: "Le mirande sul vale oscuro",
  date: "mdclx",
  medium: "Olum et tempra lindis on panola, con auro folianto in marga sestina",
});
/** Texture point of plain card, for the box's sides and back. */
const BLANK_UV = 0.02;
const FRONT_FACE_START = 16;
const FRONT_FACE_END = 20;

/** The overlay sits this far in front of the card it covers. */
const OVERLAY_OFFSET = 0.0005;
const SLOT_WALL_OFFSET = 0.05;
/** Raises the shadow's center: shadowRect() drops it as far as a whole frame's. */
const SHADOW_LIFT = 0.017;

/** Canvas size of a label's text; drawCard() lays out in these pixels. */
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

/** Blank card canvas and its texture; draw on `ctx`, then set `texture.needsUpdate`. */
function createCardTexture() {
  const canvas = document.createElement("canvas");
  canvas.width = TEXT_WIDTH;
  canvas.height = TEXT_HEIGHT;
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = CARD_COLOR;
  ctx.fillRect(0, 0, TEXT_WIDTH, TEXT_HEIGHT);
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = ANISOTROPY;
  return { ctx, texture };
}

/** Unit normal of a label's front face (SPEC-14 bake). */
function facing({ rotationY }) {
  return { x: Math.sin(rotationY), y: 0, z: Math.cos(rotationY) };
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

/** Draw a card's text. `medium` and `origin` may still be missing. */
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
 *   hide:(painting:object) => void, forget:(painting:object) => void, dispose:() => void}}
 *   `add` hangs a label once a painting's size is final; `getRect` is null before that. `lift`
 *   takes a label off the wall and returns the previous one to nonsense text; `setText` draws the
 *   lifted label's {title, artist, date, medium?, origin?}; `land` puts it back.
 */
export function createWallLabels(scene, capacity) {
  const geometry = createCardGeometry();
  const nonsense = createCardTexture();
  const material = useBakedLight(
    new MeshStandardMaterial({ map: nonsense.texture, roughness: CARD_ROUGHNESS, metalness: 0 }),
  );
  const cards = new InstancedMesh(geometry, material, capacity);
  const cardBake = createInstanceBake(geometry, capacity);
  cards.count = 0;
  cards.frustumCulled = false;
  const shadows = createFrameShadows(scene, capacity);

  const real = createCardTexture();
  const overlayGeometry = new PlaneGeometry(LABEL.width, LABEL.height);
  const overlayBake = createConstantBake(overlayGeometry);
  const overlayMaterial = useBakedLight(
    new MeshStandardMaterial({ map: real.texture, roughness: CARD_ROUGHNESS, metalness: 0 }),
  );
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

  /** Print text on a card once its fonts are ready, unless `isCurrent` says it is no longer wanted. */
  async function print({ ctx, texture }, text, isCurrent) {
    await loadFonts(text);
    if (disposed || !isCurrent()) return false;
    drawCard(ctx, text);
    texture.needsUpdate = true;
    return true;
  }
  print(nonsense, NONSENSE_TEXT, () => true);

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

  /** Place (or move, after a rehang: SPEC-15) the label of a painting at its final size. */
  function add(painting) {
    let label = labels.get(painting);
    if (!label) {
      if (labels.size >= capacity) return;
      label = { index: cards.count, shadowIndex: shadows.add(), rect: null };
      cards.count += 1;
      labels.set(painting, label);
    }
    label.rect = labelRect(painting.slot, painting.placement);
    setInstanceBake(cardBake, label.index, label.rect.center, facing(label.rect));
    writeLabel(label, !(isLifted && painting === active));
    updateOverlay();
  }

  /** Hide the label of a painting a rehang left out; a rehung painting's old text is dropped too. */
  function hide(painting) {
    const label = labels.get(painting);
    if (label) writeLabel(label, false);
    forget(painting);
  }

  /** The painting shows a different artwork now, so its real text no longer belongs on the wall. */
  function forget(painting) {
    if (painting !== active || isLifted) return;
    active = null;
    textVersion += 1;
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
    setConstantBake(overlayBake, rect.center, facing(rect));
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
    if (!(await print(real, text, () => version === textVersion))) return;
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
    nonsense.texture.dispose();
    overlayGeometry.dispose();
    overlayMaterial.dispose();
    real.texture.dispose();
    labels.clear();
  }

  return { add, hide, forget, getRect, lift, setText, land, dispose };
}
