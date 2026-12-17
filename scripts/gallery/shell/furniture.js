// Tufted leather benches on era-coloured rugs (SPEC-09a). Sizes, positions and colours come from
// core/furniture.js. All benches share one merged mesh and one instanced mesh of buttons. The
// laylight is baked into benches and rugs per vertex and into buttons per button (SPEC-14).

import {
  BoxGeometry,
  BufferAttribute,
  CanvasTexture,
  Color,
  CylinderGeometry,
  Group,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshStandardMaterial,
  PlaneGeometry,
  SphereGeometry,
  SRGBColorSpace,
} from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import {
  BENCH_LENGTH,
  BENCH_WIDTH,
  SEAT_TOP,
  benchRect,
  benchToWorld,
  furniturePlacements,
  rugColors,
  rugRect,
  seatDrop,
  tuftPoints,
} from "../core/furniture.js";
import { bakeGeometry, bakeInstances, useBakedLight } from "./lighting.js";

const LEATHER_COLOR = 0x6e341a;
const BUTTON_COLOR = 0x4a2110;
const WOOD_COLOR = 0x2b1b10;
const BENCH_ROUGHNESS = 0.48;

const SEAT_THICKNESS = 0.13;
/** About 3 cm per cell: enough for the dimples at under 5,000 vertices a bench. */
const SEAT_SEGMENTS_LENGTH = 36;
const SEAT_SEGMENTS_WIDTH = 14;
const FRAME_HEIGHT = 0.1;
const FRAME_INSET = 0.02;
const LEG_HEIGHT = SEAT_TOP - SEAT_THICKNESS - FRAME_HEIGHT;
const LEG_TOP_RADIUS = 0.04;
const LEG_BOTTOM_RADIUS = 0.025;
const LEG_INSET = 0.09;
const LEG_SEGMENTS = 12;

const BUTTON_RADIUS = 0.018;
const BUTTON_FLATNESS = 0.5;

const RUG_Y = 0.005;
const RUG_ROUGHNESS = 0.95;
const RUG_OFFSET_FACTOR = -1;
const RUG_OFFSET_UNITS = -4;
const PIXELS_PER_METER = 128;
const BORDER_WIDTH = 0.22;
const LINE_GAP = 0.06;
const LINE_WIDTH = 0.02;
const PATTERN_CELL = 0.3;
const PATTERN_LINE_WIDTH = 0.012;
const PATTERN_DOT_RADIUS = 0.022;
const SHADOW_COLOR = "rgba(0, 0, 0, 0.45)";
const SHADOW_BLUR = 0.16;
const SHADOW_MARGIN = 0.02;
const BUTTON_NORMAL = Object.freeze({ x: 0, y: 1, z: 0 });

/** Give a geometry one vertex colour, so differently coloured parts can share a material. */
function paint(geometry, hex) {
  const { r, g, b } = new Color(hex);
  const colors = new Float32Array(geometry.attributes.position.count * 3);
  for (let i = 0; i < colors.length; i += 3) colors.set([r, g, b], i);
  geometry.setAttribute("color", new BufferAttribute(colors, 3));
  return geometry;
}

/** Leather cushion, centred on the origin, with its top pressed down by seatDrop(). */
function createSeat() {
  const seat = new BoxGeometry(
    BENCH_LENGTH, SEAT_THICKNESS, BENCH_WIDTH, SEAT_SEGMENTS_LENGTH, 1, SEAT_SEGMENTS_WIDTH,
  );
  const { position } = seat.attributes;
  for (let i = 0; i < position.count; i++) {
    const y = position.getY(i);
    if (y > 0) position.setY(i, y - seatDrop(position.getX(i), position.getZ(i)));
  }
  seat.computeVertexNormals();
  seat.translate(0, SEAT_TOP - SEAT_THICKNESS / 2, 0);
  return paint(seat, LEATHER_COLOR);
}

/** Wooden frame under the seat and four tapered legs, standing on the floor. */
function createBase() {
  const frame = new BoxGeometry(BENCH_LENGTH - 2 * FRAME_INSET, FRAME_HEIGHT, BENCH_WIDTH - 2 * FRAME_INSET)
    .translate(0, LEG_HEIGHT + FRAME_HEIGHT / 2, 0);
  const legs = [-1, 1].flatMap((endSign) => [-1, 1].map((sideSign) =>
    new CylinderGeometry(LEG_TOP_RADIUS, LEG_BOTTOM_RADIUS, LEG_HEIGHT, LEG_SEGMENTS).translate(
      endSign * (BENCH_LENGTH / 2 - LEG_INSET),
      LEG_HEIGHT / 2,
      sideSign * (BENCH_WIDTH / 2 - LEG_INSET),
    )));
  return [frame, ...legs].map((part) => paint(part, WOOD_COLOR));
}

/** All benches in one geometry, each turned to its room's axis. */
function createBenchGeometry() {
  const parts = furniturePlacements().flatMap((placement) =>
    [createSeat(), ...createBase()].map((part) => part
      .rotateY(placement.axis === "x" ? 0 : Math.PI / 2)
      .translate(placement.center.x, 0, placement.center.z)));
  const merged = mergeGeometries(parts);
  parts.forEach((part) => part.dispose());
  return merged;
}

/** A simple cushion box for each bench keeps cursor picking off the detailed merged mesh. */
function createBenchPickables(material) {
  return furniturePlacements().map((placement) => {
    const { minX, maxX, minZ, maxZ } = benchRect(placement);
    const geometry = new BoxGeometry(maxX - minX, SEAT_THICKNESS, maxZ - minZ)
      .translate(placement.center.x, SEAT_TOP - SEAT_THICKNESS / 2, placement.center.z);
    const pickable = new Mesh(geometry, material);
    pickable.userData.isBench = true;
    return pickable;
  });
}

/** The buttons of all benches, each sitting at the bottom of its dimple. */
function createButtons(material) {
  const placements = furniturePlacements();
  const tufts = tuftPoints();
  const geometry = paint(
    new SphereGeometry(BUTTON_RADIUS, 8, 6).scale(1, BUTTON_FLATNESS, 1), BUTTON_COLOR,
  );
  const buttons = new InstancedMesh(geometry, material, placements.length * tufts.length);
  const matrix = new Matrix4();
  placements.forEach((placement, i) => {
    tufts.forEach(({ u, v }, k) => {
      const { x, z } = benchToWorld(placement, u, v);
      matrix.makeTranslation(x, SEAT_TOP - seatDrop(u, v), z);
      buttons.setMatrixAt(i * tufts.length + k, matrix);
    });
  });
  return buttons;
}

/** Low-contrast diamond lattice with a dot in each cell, over the whole canvas. */
function drawPattern(ctx, width, height, color) {
  const cell = PATTERN_CELL * PIXELS_PER_METER;
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = PATTERN_LINE_WIDTH * PIXELS_PER_METER;
  ctx.beginPath();
  for (let x = -height; x < width + height; x += cell) {
    ctx.moveTo(x, 0);
    ctx.lineTo(x + height, height);
    ctx.moveTo(x, 0);
    ctx.lineTo(x - height, height);
  }
  ctx.stroke();
  for (let row = 0; row * (cell / 2) <= height; row++) {
    for (let x = row % 2 === 0 ? cell / 2 : 0; x <= width; x += cell) {
      ctx.beginPath();
      ctx.arc(x, row * (cell / 2), PATTERN_DOT_RADIUS * PIXELS_PER_METER, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

/** Fill the band from `inset` to `inset + thickness` (meters) inside the canvas edge. */
function drawBand(ctx, width, height, inset, thickness, color) {
  const middle = (inset + thickness / 2) * PIXELS_PER_METER;
  ctx.strokeStyle = color;
  ctx.lineWidth = thickness * PIXELS_PER_METER;
  ctx.strokeRect(middle, middle, width - 2 * middle, height - 2 * middle);
}

/**
 * Soft contact shadow under the bench. Only the blur is wanted, so the shape is drawn one canvas
 * width away and its shadow is offset back (canvas filters aren't supported everywhere).
 */
function drawBenchShadow(ctx, width, height, bench) {
  const sizeX = (bench.maxX - bench.minX + 2 * SHADOW_MARGIN) * PIXELS_PER_METER;
  const sizeZ = (bench.maxZ - bench.minZ + 2 * SHADOW_MARGIN) * PIXELS_PER_METER;
  ctx.save();
  ctx.shadowColor = SHADOW_COLOR;
  ctx.shadowBlur = SHADOW_BLUR * PIXELS_PER_METER;
  ctx.shadowOffsetX = width;
  ctx.fillStyle = "#000";
  ctx.fillRect((width - sizeX) / 2 - width, (height - sizeZ) / 2, sizeX, sizeZ);
  ctx.restore();
}

/**
 * A rug's texture: patterned field, ivory border, gold line and the bench's shadow.
 * @param {import("../core/furniture.js").Placement} placement
 * @returns {CanvasTexture}
 */
function createRugTexture(placement) {
  const rug = rugRect(placement);
  const canvas = document.createElement("canvas");
  canvas.width = Math.round((rug.maxX - rug.minX) * PIXELS_PER_METER);
  canvas.height = Math.round((rug.maxZ - rug.minZ) * PIXELS_PER_METER);
  const { width, height } = canvas;
  const ctx = canvas.getContext("2d");
  const colors = rugColors(placement.roomIndex);
  ctx.fillStyle = colors.field;
  ctx.fillRect(0, 0, width, height);
  drawPattern(ctx, width, height, colors.pattern);
  drawBand(ctx, width, height, 0, BORDER_WIDTH, colors.border);
  drawBand(ctx, width, height, BORDER_WIDTH + LINE_GAP, LINE_WIDTH, colors.line);
  drawBenchShadow(ctx, width, height, benchRect(placement));
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}

/**
 * A matte plane just above the parquet, in world coordinates so it can be baked; polygonOffset
 * keeps the two from flickering.
 */
function createRug(placement) {
  const rug = rugRect(placement);
  const geometry = new PlaneGeometry(rug.maxX - rug.minX, rug.maxZ - rug.minZ)
    .rotateX(-Math.PI / 2)
    .translate(placement.center.x, RUG_Y, placement.center.z);
  const material = useBakedLight(new MeshStandardMaterial({
    map: createRugTexture(placement),
    roughness: RUG_ROUGHNESS,
    polygonOffset: true,
    polygonOffsetFactor: RUG_OFFSET_FACTOR,
    polygonOffsetUnits: RUG_OFFSET_UNITS,
  }));
  return new Mesh(geometry, material);
}

/**
 * Build the benches and rugs and add them to the scene.
 * @param {import("three").Scene} scene Target scene.
 * @returns {{benchPickables:Mesh[], setOpacity:(opacity:number) => void, bakeMs:number, dispose:() => void}}
 *   `setOpacity` fades all furniture; 0 hides it. `bakeMs` is the time the laylight bake took.
 */
export function createFurniture(scene) {
  const group = new Group();
  const benchMaterial = useBakedLight(new MeshStandardMaterial({ vertexColors: true, roughness: BENCH_ROUGHNESS }));
  const benches = new Mesh(createBenchGeometry(), benchMaterial);
  const benchPickables = createBenchPickables(benchMaterial);
  const buttons = createButtons(benchMaterial);
  const rugs = furniturePlacements().map(createRug);
  const bakeStart = performance.now();
  bakeGeometry(benches.geometry);
  bakeInstances(buttons, () => BUTTON_NORMAL);
  for (const rug of rugs) bakeGeometry(rug.geometry);
  const bakeMs = performance.now() - bakeStart;
  const materials = [benchMaterial, ...rugs.map((rug) => rug.material)];
  group.add(benches, buttons, ...rugs);
  scene.add(group);

  /** Materials are transparent only mid-fade, so the solid furniture sorts like any opaque mesh. */
  function setOpacity(opacity) {
    const transparent = opacity < 1;
    group.visible = opacity > 0;
    for (const material of materials) {
      material.opacity = opacity;
      if (material.transparent === transparent) continue;
      material.transparent = transparent;
      material.needsUpdate = true;
    }
  }

  function dispose() {
    scene.remove(group);
    for (const mesh of group.children) mesh.geometry.dispose();
    for (const mesh of benchPickables) mesh.geometry.dispose();
    buttons.dispose();
    for (const rug of rugs) rug.material.map.dispose();
    materials.forEach((material) => material.dispose());
  }

  return { benchPickables, setOpacity, bakeMs, dispose };
}
