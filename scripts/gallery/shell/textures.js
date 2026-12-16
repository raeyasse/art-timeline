// Procedural textures (SPEC-08a): no downloaded images, everything is drawn on a canvas.

import { CanvasTexture, RepeatWrapping, SRGBColorSpace } from "three";
import { parquetPlanks } from "../core/millwork.js";

const TILE_CELLS = 32;
const PLANK_RATIO = 4;
const PLANK_WIDTH = 0.1;
const TILE_SIZE = TILE_CELLS * PLANK_WIDTH;
const CANVAS_SIZE = 2048;
const CELL_PIXELS = CANVAS_SIZE / TILE_CELLS;
const MAX_ANISOTROPY = 8;
/** Turns the planks 45° to the walls, so the zigzag runs along the rooms. */
const PATTERN_ANGLE = Math.PI / 4;

const OAK_HUE = 28;
const OAK_HUE_SPREAD = 5;
const OAK_SATURATION = 36;
const OAK_LIGHTNESS = 27;
const OAK_LIGHTNESS_SPREAD = 8;
const GRAIN_LINES = 9;
const GRAIN_MAX_WIDTH = 3;
const GRAIN_MAX_OPACITY = 0.16;
const SEAM_COLOR = "rgba(22, 13, 7, 0.75)";
const SEAM_PIXELS = 2;

/** Random look of one plank; kept so both halves of a plank that crosses the tile edge match. */
function createPlankLook() {
  const hue = OAK_HUE + (Math.random() - 0.5) * OAK_HUE_SPREAD;
  const lightness = OAK_LIGHTNESS + (Math.random() - 0.5) * OAK_LIGHTNESS_SPREAD;
  const grain = Array.from({ length: GRAIN_LINES }, () => ({
    position: Math.random(),
    width: 1 + Math.random() * (GRAIN_MAX_WIDTH - 1),
    color: `rgba(${Math.random() < 0.7 ? "25, 14, 6" : "214, 170, 120"}, ${Math.random() * GRAIN_MAX_OPACITY})`,
  }));
  return { color: `hsl(${hue}, ${OAK_SATURATION}%, ${lightness}%)`, grain };
}

/** Draw a plank with its grain along the long side and a dark seam around it. */
function drawPlank(ctx, { columns, rows }, look, x, y) {
  const width = columns * CELL_PIXELS;
  const height = rows * CELL_PIXELS;
  ctx.fillStyle = look.color;
  ctx.fillRect(x, y, width, height);
  for (const line of look.grain) {
    ctx.fillStyle = line.color;
    if (columns > rows) ctx.fillRect(x, y + line.position * (height - line.width), width, line.width);
    else ctx.fillRect(x + line.position * (width - line.width), y, line.width, height);
  }
  ctx.strokeStyle = SEAM_COLOR;
  ctx.lineWidth = SEAM_PIXELS;
  ctx.strokeRect(x, y, width, height);
}

/**
 * Herringbone oak parquet that repeats seamlessly. Use it on geometry whose UVs are world
 * positions in meters. The caller disposes it.
 * @returns {CanvasTexture}
 */
export function createParquetTexture() {
  const canvas = document.createElement("canvas");
  canvas.width = CANVAS_SIZE;
  canvas.height = CANVAS_SIZE;
  const ctx = canvas.getContext("2d");
  for (const plank of parquetPlanks(TILE_CELLS, PLANK_RATIO)) {
    const look = createPlankLook();
    const x = plank.column * CELL_PIXELS;
    const y = plank.row * CELL_PIXELS;
    drawPlank(ctx, plank, look, x, y);
    if (plank.column + plank.columns > TILE_CELLS) drawPlank(ctx, plank, look, x - CANVAS_SIZE, y);
    if (plank.row + plank.rows > TILE_CELLS) drawPlank(ctx, plank, look, x, y - CANVAS_SIZE);
  }
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.wrapS = RepeatWrapping;
  texture.wrapT = RepeatWrapping;
  texture.repeat.set(1 / TILE_SIZE, 1 / TILE_SIZE);
  texture.rotation = PATTERN_ANGLE;
  texture.anisotropy = MAX_ANISOTROPY;
  return texture;
}
