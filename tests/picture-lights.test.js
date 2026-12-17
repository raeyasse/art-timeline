import { test } from "node:test";
import assert from "node:assert/strict";
import { hangingSlots, ROOMS, wallFaces, WALL_THICKNESS } from "../scripts/gallery/core/floor-plan.js";
import { FRAME_STYLES } from "../scripts/gallery/core/era-style.js";
import { MAX_OUTER_TOP, MIN_OUTER_BOTTOM, paintingLayout } from "../scripts/gallery/core/frame-profiles.js";
import { PROFILES } from "../scripts/gallery/core/millwork.js";
import {
  canvasWash, CATCH_PEAK, catchStrength, FAN_PEAK, fanStrength, frameCatch, laylightRect, lightFan, lightStrip, outerRect,
  pictureLightParts, WASH_PEAK, washStrength,
} from "../scripts/gallery/core/picture-lights.js";

const EPSILON = 1e-9;
const CHAIR_RAIL_TOP = Math.max(...PROFILES.chairRail.map(({ y }) => y));
const ARCHITRAVE_BOTTOM = Math.min(...PROFILES.architrave.map(({ y }) => y));
const ALL_SLOTS = ROOMS.flatMap(({ index }) => hangingSlots(index).map((slot) => ({ slot, roomIndex: index })));
/** Picture sizes from tiny to slot-filling, in both orientations. */
const PICTURE_SIZES = [[2, 1.4], [2, 0.6], [1.0, 1.4], [0.4, 1.4], [0.4, 0.3]];
const PLACEMENTS = FRAME_STYLES.flatMap((style) => [true, false].flatMap((hasMat) =>
  PICTURE_SIZES.map(([pictureWidth, pictureHeight]) =>
    paintingLayout({ style, hasMat, pictureWidth, pictureHeight, preferredY: 1.6 }))));
/** Outer rects of real painting layouts, plus one that fills the whole band a frame may use. */
const RECTS = [
  ...PLACEMENTS.map(outerRect),
  { centerY: (MAX_OUTER_TOP + MIN_OUTER_BOTTOM) / 2, width: 2.3, height: MAX_OUTER_TOP - MIN_OUTER_BOTTOM, depth: 0.09, frameWidth: 0.18 },
];
const WIDEST = Math.max(...RECTS.map(({ width }) => width));

const near = (actual, expected, message) =>
  assert.ok(Math.abs(actual - expected) < 1e-6, `${message ?? "value"}: ${actual} ≠ ${expected}`);

/** Smallest distance from a point to a wall face of the room, measured along the face's normal. */
function wallDistance(point, slot, roomIndex) {
  const normal = { x: Math.sin(slot.rotationY), z: Math.cos(slot.rotationY) };
  const distances = wallFaces(roomIndex)
    .filter((face) => face.normal.x * normal.x + face.normal.z * normal.z > 0.99)
    .map((face) => (point.x - face.start.x) * face.normal.x + (point.z - face.start.z) * face.normal.z);
  return Math.min(...distances.map(Math.abs));
}

/** Vertical reach of a cylinder above and below its center. */
const halfHeight = ({ axis, length, radius }) => Math.abs(axis.y) * length / 2 + Math.sqrt(1 - axis.y ** 2) * radius;

test("laylightRect covers 60% of the room's floor, centered, with the room's proportions", () => {
  for (const room of ROOMS) {
    const innerWidth = room.maxX - room.minX - WALL_THICKNESS;
    const innerDepth = room.maxZ - room.minZ - WALL_THICKNESS;
    const { center, width, depth } = laylightRect(room);
    near((width * depth) / (innerWidth * innerDepth), 0.6, "area share");
    near(width / depth, innerWidth / innerDepth, "proportions");
    assert.deepEqual(center, { x: room.center.x, z: room.center.z });
  }
});

test("outerRect takes the outer size and center height of a painting's placement", () => {
  const placement = paintingLayout({
    style: "gilt-ornate", hasMat: true, pictureWidth: 2, pictureHeight: 1.4, preferredY: 1.6,
  });
  const rect = outerRect(placement);
  assert.ok(rect.width > 2 && rect.height > 1.4 && rect.centerY > 1.6);
  near(rect.centerY + rect.height / 2, placement.top, "top edge");
  near(rect.centerY - rect.height / 2, placement.bottom, "bottom edge");
  near(rect.depth, placement.depth, "depth");
  near(rect.frameWidth, placement.frameWidth, "frame width");
});

test("the bar is 60% of the painting width, parallel to the wall and centered on the painting", () => {
  for (const { slot } of ALL_SLOTS) {
    for (const rect of RECTS) {
      const [bar] = pictureLightParts(slot, rect);
      near(bar.length, rect.width * 0.6, "bar length");
      const out = { x: Math.sin(slot.rotationY), z: Math.cos(slot.rotationY) };
      near(bar.axis.x * out.x + bar.axis.z * out.z, 0, "parallel to wall");
      near((bar.center.x - slot.x) * bar.axis.x + (bar.center.z - slot.z) * bar.axis.z, 0, "centered");
    }
  }
});

test("every fixture part sits above the frame and below the architrave", () => {
  for (const { slot } of ALL_SLOTS) {
    for (const rect of RECTS) {
      for (const part of pictureLightParts(slot, rect)) {
        assert.ok(part.center.y - halfHeight(part) > rect.centerY + rect.height / 2);
        assert.ok(part.center.y + halfHeight(part) < ARCHITRAVE_BOTTOM);
      }
    }
  }
});

test("the arm joins the wall plate to the bar, and the plate touches the wall", () => {
  for (const { slot, roomIndex } of ALL_SLOTS) {
    const [bar, arm, plate] = pictureLightParts(slot, RECTS[0]);
    near(wallDistance(arm.center, slot, roomIndex) - arm.length / 2, 0, "arm starts at the wall");
    near(wallDistance(arm.center, slot, roomIndex) + arm.length / 2, wallDistance(bar.center, slot, roomIndex), "arm ends at the bar");
    near(wallDistance(plate.center, slot, roomIndex) - plate.length / 2, 0, "plate on the wall");
  }
});

test("the fan starts at the fixture and never lights anything above it", () => {
  for (const { slot } of ALL_SLOTS) {
    for (const rect of RECTS) {
      const { center, height } = lightFan(slot, rect);
      const [bar] = pictureLightParts(slot, rect);
      near(center.y + height / 2, bar.center.y, "fan top");
    }
  }
});

test("the fan stays between the chair rail and the architrave", () => {
  for (const { slot } of ALL_SLOTS) {
    for (const rect of RECTS) {
      const { center, height } = lightFan(slot, rect);
      assert.ok(height > 0.5);
      assert.ok(center.y - height / 2 >= CHAIR_RAIL_TOP - EPSILON);
      assert.ok(center.y + height / 2 <= ARCHITRAVE_BOTTOM + EPSILON);
    }
  }
});

test("the fan of a large painting ends a third of the way up the frame", () => {
  const rect = { centerY: 1.9, width: 1.5, height: 1.8, depth: 0.05 };
  const { center, height } = lightFan(ALL_SLOTS[0].slot, rect);
  near(center.y - height / 2, 1.0 + 0.6, "fan bottom");
});

test("the fan lies just in front of the wall and behind the painting", () => {
  for (const { slot, roomIndex } of ALL_SLOTS) {
    const distance = wallDistance(lightFan(slot, RECTS[0]).center, slot, roomIndex);
    assert.ok(distance > 0.005 && distance < wallDistance(slot, slot, roomIndex) - 0.01, `distance ${distance}`);
  }
});

test("the wash covers only the top third of the frame, in front of it and behind the bar", () => {
  for (const { slot, roomIndex } of ALL_SLOTS) {
    for (const rect of RECTS) {
      const { center, width, height } = canvasWash(slot, rect);
      const [bar] = pictureLightParts(slot, rect);
      near(center.y + height / 2, rect.centerY + rect.height / 2, "wash top");
      near(height, rect.height / 3, "wash height");
      near(width, rect.width, "wash width");
      const distance = wallDistance(center, slot, roomIndex);
      assert.ok(distance > wallDistance(slot, slot, roomIndex) + rect.depth);
      assert.ok(distance < wallDistance(bar.center, slot, roomIndex) - bar.radius);
    }
  }
});

test("the wall glow is clearly lit at about 22%, and the wash on the art stays at most 10%", () => {
  assert.ok(FAN_PEAK >= 0.2 && FAN_PEAK <= 0.24);
  assert.ok(WASH_PEAK > 0 && WASH_PEAK <= 0.1);
  assert.ok(CATCH_PEAK > FAN_PEAK && CATCH_PEAK <= 0.5);
});

test("the glowing strip is set into the underside of the bar and shows below it", () => {
  for (const { slot } of ALL_SLOTS) {
    for (const rect of RECTS) {
      const [bar] = pictureLightParts(slot, rect);
      const { center, width, height, depth } = lightStrip(slot, rect);
      near(center.x, bar.center.x);
      near(center.z, bar.center.z);
      assert.ok(width < bar.length && width > 0.85 * bar.length, "brass shows at both ends");
      const drop = bar.center.y - center.y;
      assert.ok(Math.hypot(depth / 2, drop - height / 2) < bar.radius, "upper edges are inside the bar");
      assert.ok(depth / 2 < bar.radius);
      const shown = drop + height / 2 - bar.radius;
      assert.ok(shown > 0.004 && shown < 0.012, `shows ${shown}`);
      assert.ok(center.y - height / 2 > rect.centerY + rect.height / 2, "above the frame");
    }
  }
});

test("the catch lies on the frame's top molding only, never on the mat or the artwork", () => {
  const [{ slot, roomIndex }] = ALL_SLOTS;
  for (const placement of PLACEMENTS) {
    const rect = outerRect(placement);
    const { center, width, height } = frameCatch(slot, rect);
    near(center.y + height / 2, placement.top, "catch top");
    near(center.y - height / 2, placement.centerY + placement.pictureHeight / 2 + placement.matBorder, "catch bottom");
    near(width, placement.outerWidth, "catch width");
    const distance = wallDistance(center, slot, roomIndex);
    const [bar] = pictureLightParts(slot, rect);
    assert.ok(distance > wallDistance(slot, slot, roomIndex) + rect.depth);
    assert.ok(distance < wallDistance(bar.center, slot, roomIndex) - bar.radius);
  }
});

const GRID = Array.from({ length: 101 }, (_, k) => k / 100);

test("fan, wash and catch strengths stay within 0 to 1 and vanish on every edge", () => {
  for (const strength of [fanStrength, washStrength, catchStrength]) {
    const values = GRID.flatMap((down) => GRID.map((t) => strength(2 * t - 1, down)));
    assert.ok(values.every((value) => value >= 0 && value <= 1));
    assert.ok(Math.max(...values) > 0.95);
    for (const t of GRID) {
      for (const edge of [strength(-1, t), strength(1, t), strength(2 * t - 1, 0), strength(2 * t - 1, 1)]) near(edge, 0, "edge");
    }
  }
});

test("the fan is narrow at the fixture, spreads downward and fades without a second peak", () => {
  const litWidth = (down) => GRID.filter((x) => fanStrength(x, down) > 0).length;
  assert.ok(litWidth(0.05) < 0.75 * litWidth(0.5));
  const column = GRID.map((down) => fanStrength(0, down));
  const peak = column.indexOf(Math.max(...column));
  assert.ok(peak < 25, `peak at ${peak}%`);
  for (let k = peak + 1; k < column.length; k++) assert.ok(column[k] <= column[k - 1]);
});

test("the bar hangs in front of the deepest frame", () => {
  const deepest = Math.max(...PLACEMENTS.map(({ depth }) => depth));
  const [{ slot, roomIndex }] = ALL_SLOTS;
  const [bar] = pictureLightParts(slot, RECTS[0]);
  assert.ok(wallDistance(bar.center, slot, roomIndex) - bar.radius > wallDistance(slot, slot, roomIndex) + deepest);
});

test("fans are wider than the painting but never reach a neighbour's fan", () => {
  for (const { index } of ROOMS) {
    const slots = hangingSlots(index);
    for (const [i, slot] of slots.entries()) {
      for (const rect of RECTS) {
        const { width } = lightFan(slot, rect);
        assert.ok(width > rect.width && width <= rect.width + 0.3 + EPSILON);
      }
      const fan = lightFan(slot, { ...RECTS[0], width: WIDEST });
      for (const other of slots.slice(i + 1).filter(({ rotationY }) => rotationY === slot.rotationY)) {
        const distance = Math.hypot(slot.x - other.x, slot.z - other.z);
        assert.ok(distance >= fan.width - 1e-6, `${distance} < ${fan.width}`);
      }
    }
  }
});

test("the laylight clears the crown molding", () => {
  const crownDepth = Math.max(...PROFILES.crown.map(({ x }) => x));
  for (const room of ROOMS) {
    const { width, depth } = laylightRect(room);
    assert.ok((room.maxX - room.minX - WALL_THICKNESS - width) / 2 > crownDepth + 0.2);
    assert.ok((room.maxZ - room.minZ - WALL_THICKNESS - depth) / 2 > crownDepth + 0.2);
  }
});
