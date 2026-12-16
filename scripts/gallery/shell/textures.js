// Procedural textures (SPEC-08a, SPEC-11): no downloaded images, everything is drawn on a canvas.
// The floor patterns and the inscriptions' layout come from core/floors.js.

import { CanvasTexture, RepeatWrapping, SRGBColorSpace } from "three";
import {
  INSCRIPTION, inscriptionCapHeight, inscriptionLines, PLANK_TILE, plankBoards, VERSAILLES_TILE, versaillesPieces,
} from "../core/floors.js";

const FLOOR_CANVAS_SIZE = 2048;
const MAX_ANISOTROPY = 8;

const OAK_HUE = 30;
const OAK_HUE_SPREAD = 4;
const OAK_SATURATION = 38;
const OAK_LIGHTNESS = 32;
const OAK_LIGHTNESS_SPREAD = 7;
/** Grain lines per meter across a board; widths in meters. */
const GRAIN_DENSITY = 90;
const GRAIN_MIN_WIDTH = 0.0015;
const GRAIN_MAX_WIDTH = 0.005;
const GRAIN_MAX_OPACITY = 0.14;
const GRAIN_DARK_SHARE = 0.7;
const GRAIN_DARK = "25, 14, 6";
const GRAIN_LIGHT = "214, 170, 120";
const SEAM_COLOR = "rgba(22, 13, 7, 0.75)";
const SEAM_WIDTH = 0.003;

const INSCRIPTION_CANVAS_WIDTH = 2048;
const INSCRIPTION_ROW_HEIGHT = 256;
const INSCRIPTION_SCALE = INSCRIPTION_CANVAS_WIDTH / INSCRIPTION.width;
/** 600 is the heaviest weight of this font that styles/default.css loads. */
const NAME_FONT = { weight: "600", family: "'Cormorant Garamond', Georgia, serif", spacing: 0.1 };
const YEARS_FONT = { weight: "400", family: "'Jost', Arial, sans-serif", spacing: 0.14 };
const MEASURE_SIZE = 100;
const CAP_SAMPLE = "H";
/** White takes the material's gold; the darker greys are the carved inner shadow. */
const LETTER_LAYERS = [
  { color: "#4a3a28", shift: 0 },
  { color: "#a3947c", shift: 0.8 },
  { color: "#ffffff", shift: 1.6 },
];
const LETTER_EDGE_COLOR = "rgba(58, 42, 24, 0.55)";
const LETTER_EDGE_WIDTH = 2;

function createCanvas(width, height) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  return canvas;
}

/** Random base colour of one board. */
function oakColor() {
  const hue = OAK_HUE + (Math.random() - 0.5) * OAK_HUE_SPREAD;
  const lightness = OAK_LIGHTNESS + (Math.random() - 0.5) * OAK_LIGHTNESS_SPREAD;
  return `hsl(${hue}, ${OAK_SATURATION}%, ${lightness}%)`;
}

/** Random grain lines for a board this wide; `position` is across the board. */
function createGrain(width) {
  return Array.from({ length: Math.round(width * GRAIN_DENSITY) }, () => ({
    position: Math.random() * width,
    width: GRAIN_MIN_WIDTH + Math.random() * (GRAIN_MAX_WIDTH - GRAIN_MIN_WIDTH),
    color: `rgba(${Math.random() < GRAIN_DARK_SHARE ? GRAIN_DARK : GRAIN_LIGHT}, ${Math.random() * GRAIN_MAX_OPACITY})`,
  }));
}

/** Extent of an outline along and across its grain. */
function grainBounds(points, angle) {
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  const along = points.map(({ x, y }) => x * cos + y * sin);
  const across = points.map(({ x, y }) => y * cos - x * sin);
  return {
    left: Math.min(...along), top: Math.min(...across),
    length: Math.max(...along) - Math.min(...along), width: Math.max(...across) - Math.min(...across),
  };
}

/** Draw one piece of wood with grain in its direction and a dark seam around it. */
function drawWood(ctx, { points, angle }, look) {
  const { left, top, length, width } = grainBounds(points, angle);
  const outline = new Path2D();
  points.forEach(({ x, y }) => outline.lineTo(x, y));
  outline.closePath();
  ctx.save();
  ctx.clip(outline);
  ctx.rotate(angle);
  ctx.fillStyle = look.color;
  ctx.fillRect(left, top, length, width);
  for (const line of look.grain ?? createGrain(width)) {
    ctx.fillStyle = line.color;
    ctx.fillRect(left, top + line.position, length, line.width);
  }
  ctx.restore();
  ctx.strokeStyle = SEAM_COLOR;
  ctx.lineWidth = SEAM_WIDTH;
  ctx.stroke(outline);
}

/**
 * Repeating floor texture for the UVs of core/floors.js floorUv(). `draw` works in meters, on a
 * tile of `width` × `height`.
 */
function createFloorTexture(width, height, draw) {
  const canvas = createCanvas(FLOOR_CANVAS_SIZE, FLOOR_CANVAS_SIZE);
  const ctx = canvas.getContext("2d");
  ctx.scale(FLOOR_CANVAS_SIZE / width, FLOOR_CANVAS_SIZE / height);
  draw(ctx);
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.wrapS = RepeatWrapping;
  texture.wrapT = RepeatWrapping;
  // v = 0 is the canvas's top edge, as floorUv() expects.
  texture.flipY = false;
  texture.anisotropy = MAX_ANISOTROPY;
  return texture;
}

/**
 * Versailles panel parquet that repeats seamlessly. The caller disposes it.
 * @returns {CanvasTexture}
 */
export function createVersaillesTexture() {
  const { size, period, panels } = VERSAILLES_TILE;
  const pieces = versaillesPieces();
  return createFloorTexture(size, size, (ctx) => {
    for (let row = 0; row < panels; row++) {
      for (let column = 0; column < panels; column++) {
        ctx.save();
        ctx.translate(column * period, row * period);
        for (const piece of pieces) drawWood(ctx, piece, { color: oakColor() });
        ctx.restore();
      }
    }
  });
}

/**
 * Staggered oak planks that repeat seamlessly, running along u. The caller disposes it.
 * @returns {CanvasTexture}
 */
export function createPlankTexture() {
  const rowWidth = PLANK_TILE.width / PLANK_TILE.rows;
  return createFloorTexture(PLANK_TILE.length, PLANK_TILE.width, (ctx) => {
    for (const { row, start, length } of plankBoards()) {
      const look = { color: oakColor(), grain: createGrain(rowWidth) };
      const top = row * rowWidth;
      const corners = (left) => [
        { x: left, y: top }, { x: left + length, y: top },
        { x: left + length, y: top + rowWidth }, { x: left, y: top + rowWidth },
      ];
      drawWood(ctx, { points: corners(start), angle: 0 }, look);
      if (start + length > PLANK_TILE.length) {
        drawWood(ctx, { points: corners(start - PLANK_TILE.length), angle: 0 }, look);
      }
    }
  });
}

function fontOf({ weight, family }, size) {
  return `${weight} ${size}px ${family}`;
}

/** Width of letter-spaced text and height of its capitals, both per pixel of font size. */
function measureLettering(ctx, font, text) {
  ctx.font = fontOf(font, MEASURE_SIZE);
  const advances = [...text].reduce((sum, letter) => sum + ctx.measureText(letter).width, 0);
  return {
    width: advances / MEASURE_SIZE + font.spacing * (text.length - 1),
    cap: ctx.measureText(CAP_SAMPLE).actualBoundingBoxAscent / MEASURE_SIZE,
  };
}

/** Visit the letters of a centered, letter-spaced line; `paint(letter, x)` draws one letter. */
function forEachLetter(ctx, font, size, text, paint) {
  const { width } = measureLettering(ctx, font, text);
  ctx.font = fontOf(font, size);
  let x = (INSCRIPTION_CANVAS_WIDTH - width * size) / 2;
  for (const letter of text) {
    paint(letter, x);
    x += ctx.measureText(letter).width + font.spacing * size;
  }
}

/** One line of carved, gilded lettering: the later layers only paint on the letters themselves. */
function drawLettering(ctx, font, text, capHeight, baseline) {
  const size = (capHeight * INSCRIPTION_SCALE) / measureLettering(ctx, font, text).cap;
  LETTER_LAYERS.forEach(({ color, shift }, k) => {
    ctx.globalCompositeOperation = k === 0 ? "source-over" : "source-atop";
    ctx.fillStyle = color;
    forEachLetter(ctx, font, size, text, (letter, x) => ctx.fillText(letter, x + shift, baseline + shift));
  });
  ctx.strokeStyle = LETTER_EDGE_COLOR;
  ctx.lineWidth = LETTER_EDGE_WIDTH;
  forEachLetter(ctx, font, size, text, (letter, x) => ctx.strokeText(letter, x, baseline));
}

/** Draw all inscriptions, one row per era, at one shared letter size. */
function drawInscriptions(ctx, eras) {
  ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height);
  const names = eras.map(({ label }) => label.toUpperCase());
  const widthsPerCap = names.map((name) => {
    const { width, cap } = measureLettering(ctx, NAME_FONT, name);
    return width / cap;
  });
  const capHeight = inscriptionCapHeight(Math.max(...widthsPerCap));
  const { nameBaseline, yearsBaseline, yearsCapHeight } = inscriptionLines(capHeight);
  eras.forEach(({ dates }, row) => {
    const top = row * INSCRIPTION_ROW_HEIGHT;
    drawLettering(ctx, NAME_FONT, names[row], capHeight, top + nameBaseline * INSCRIPTION_SCALE);
    drawLettering(ctx, YEARS_FONT, dates, yearsCapHeight, top + yearsBaseline * INSCRIPTION_SCALE);
  });
}

/**
 * The gilt era names and years on a transparent background, one equal row per era from the top
 * down. Drawn at once, and again when the web fonts are ready. The caller disposes it.
 * @param {ReadonlyArray<{label:string, dates:string}>} eras ERAS.
 * @returns {CanvasTexture} For a gold material's `map`: white where the gold shows, with alpha.
 */
export function createInscriptionTexture(eras) {
  const canvas = createCanvas(INSCRIPTION_CANVAS_WIDTH, INSCRIPTION_ROW_HEIGHT * eras.length);
  const ctx = canvas.getContext("2d");
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = MAX_ANISOTROPY;
  drawInscriptions(ctx, eras);
  const fonts = [NAME_FONT, YEARS_FONT].map((font) => document.fonts.load(fontOf(font, MEASURE_SIZE)));
  Promise.allSettled(fonts).then(() => {
    drawInscriptions(ctx, eras);
    texture.needsUpdate = true;
  });
  return texture;
}
