import { test } from "node:test";
import assert from "node:assert/strict";
import { hangingSlots, ROOMS, wallFaces, WALL_THICKNESS } from "../scripts/gallery/core/floor-plan.js";
import { FRAME_STYLES } from "../scripts/gallery/core/era-style.js";
import { MAX_OUTER_TOP, MIN_OUTER_BOTTOM, paintingLayout } from "../scripts/gallery/core/frame-profiles.js";
import { PROFILES } from "../scripts/gallery/core/millwork.js";
import { laylightRect, lightPool, outerRect, pictureLightParts } from "../scripts/gallery/core/picture-lights.js";

const EPSILON = 1e-9;
const CHAIR_RAIL_TOP = Math.max(...PROFILES.chairRail.map(({ y }) => y));
const PICTURE_RAIL_BOTTOM = Math.min(...PROFILES.pictureRail.map(({ y }) => y));
const ALL_SLOTS = ROOMS.flatMap(({ index }) => hangingSlots(index).map((slot) => ({ slot, roomIndex: index })));
/** Picture sizes from tiny to slot-filling, in both orientations. */
const PICTURE_SIZES = [[2, 1.4], [2, 0.6], [1.0, 1.4], [0.4, 1.4], [0.4, 0.3]];
const PLACEMENTS = FRAME_STYLES.flatMap((style) => [true, false].flatMap((hasMat) =>
  PICTURE_SIZES.map(([pictureWidth, pictureHeight]) =>
    paintingLayout({ style, hasMat, pictureWidth, pictureHeight, preferredY: 1.6 }))));
/** Outer rects of real painting layouts, plus one that fills the whole band a frame may use. */
const RECTS = [
  ...PLACEMENTS.map(outerRect),
  { centerY: (MAX_OUTER_TOP + MIN_OUTER_BOTTOM) / 2, width: 2.3, height: MAX_OUTER_TOP - MIN_OUTER_BOTTOM },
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

test("every fixture part sits above the frame and below the picture rail", () => {
  for (const { slot } of ALL_SLOTS) {
    for (const rect of RECTS) {
      for (const part of pictureLightParts(slot, rect)) {
        assert.ok(part.center.y - halfHeight(part) > rect.centerY + rect.height / 2);
        assert.ok(part.center.y + halfHeight(part) < PICTURE_RAIL_BOTTOM);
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

test("pools stay between the chair rail and the picture rail", () => {
  for (const { slot } of ALL_SLOTS) {
    for (const rect of RECTS) {
      const { center, height } = lightPool(slot, rect);
      assert.ok(height > 0);
      assert.ok(center.y - height / 2 >= CHAIR_RAIL_TOP - EPSILON);
      assert.ok(center.y + height / 2 <= PICTURE_RAIL_BOTTOM + EPSILON);
    }
  }
});

test("pools lie just in front of the wall and behind the painting", () => {
  for (const { slot, roomIndex } of ALL_SLOTS) {
    const distance = wallDistance(lightPool(slot, RECTS[0]).center, slot, roomIndex);
    assert.ok(distance > 0.005 && distance < wallDistance(slot, slot, roomIndex) - 0.01, `distance ${distance}`);
  }
});

test("the bar hangs in front of the deepest frame", () => {
  const deepest = Math.max(...PLACEMENTS.map(({ depth }) => depth));
  const [{ slot, roomIndex }] = ALL_SLOTS;
  const [bar] = pictureLightParts(slot, RECTS[0]);
  assert.ok(wallDistance(bar.center, slot, roomIndex) - bar.radius > wallDistance(slot, slot, roomIndex) + deepest);
});

test("pools are wider than the painting but never overlap a neighbour's pool", () => {
  for (const { index } of ROOMS) {
    const slots = hangingSlots(index);
    for (const [i, slot] of slots.entries()) {
      for (const rect of RECTS) assert.ok(lightPool(slot, rect).width > rect.width);
      const pool = lightPool(slot, { ...RECTS[0], width: WIDEST });
      for (const other of slots.slice(i + 1).filter(({ rotationY }) => rotationY === slot.rotationY)) {
        const distance = Math.hypot(slot.x - other.x, slot.z - other.z);
        assert.ok(distance >= pool.width - 1e-6, `${distance} < ${pool.width}`);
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
