// SPEC-10 AC1: wall label placement, lifting card frames and label text wrapping.
import { test } from "node:test";
import assert from "node:assert/strict";
import { hangingSlots, ROOMS, wallFaces } from "../scripts/gallery/core/floor-plan.js";
import { fitInSlot } from "../scripts/gallery/core/layout.js";
import { paintingLayout, SHADOW } from "../scripts/gallery/core/frame-profiles.js";
import { ERAS } from "../scripts/gallery/core/eras.js";
import { ERA_STYLES } from "../scripts/gallery/core/era-style.js";
import {
  cardFrame, cardText, LABEL, labelCorners, labelRect, liftProgress, wrapText,
} from "../scripts/gallery/core/wall-labels.js";

const EPS = 1e-9;
const SLOT_WALL_OFFSET = 0.05;
const ASPECTS = [0.3, 0.75, 1, 1.43, 2, 3];

const close = (actual, expected, message) =>
  assert.ok(Math.abs(actual - expected) < EPS, `${message}: expected ${expected}, got ${actual}`);

/** Final layout of a painting hung in `slot`. */
function layoutFor(slot, aspect, style = "gilt-ornate", hasMat = false) {
  const { width, height } = fitInSlot(aspect, slot);
  return paintingLayout({ style, hasMat, pictureWidth: width, pictureHeight: height, preferredY: slot.y });
}

/** Distance along the wall (to the viewer's right) and out of the wall, from the slot's center. */
function local(point, slot) {
  const dx = point.x - slot.x;
  const dz = point.z - slot.z;
  const sin = Math.sin(slot.rotationY);
  const cos = Math.cos(slot.rotationY);
  return { along: dx * cos - dz * sin, out: dx * sin + dz * cos };
}

test("the label is 15 × 10 cm and 5 mm thick", () => {
  assert.equal(LABEL.width, 0.15);
  assert.equal(LABEL.height, 0.1);
  assert.equal(LABEL.thickness, 0.005);
});

test("the label hangs 10 cm right of the frame, bottom-aligned, for small, tall and wide frames on every wall", () => {
  for (const slot of hangingSlots(3)) {
    for (const aspect of ASPECTS) {
      const placement = layoutFor(slot, aspect);
      const rect = labelRect(slot, placement);
      const { along } = local(rect.center, slot);
      close(along - LABEL.width / 2 - placement.outerWidth / 2, 0.1, `gap at aspect ${aspect}`);
      close(rect.center.y - LABEL.height / 2, placement.bottom, `bottom at aspect ${aspect}`);
      assert.equal(rect.rotationY, slot.rotationY);
    }
  }
});

test("the label's front is in front of the frame shadows and its back is clear of the wall", () => {
  const [slot] = hangingSlots(0);
  const { out } = local(labelRect(slot, layoutFor(slot, 1)).center, slot);
  const fromWall = out + SLOT_WALL_OFFSET;
  assert.ok(fromWall - LABEL.thickness / 2 > SHADOW.wallOffset, "behind the shadow plane");
  assert.ok(fromWall + LABEL.thickness / 2 < 0.03, "floats off the wall");
});

test("labelCorners are the front face's corners, counter-clockwise from bottom left", () => {
  const [slot] = hangingSlots(1);
  const rect = labelRect(slot, layoutFor(slot, 1));
  const corners = labelCorners(rect);
  assert.equal(corners.length, 4);
  const center = local(rect.center, slot);
  const signs = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
  corners.forEach((corner, i) => {
    const { along, out } = local(corner, slot);
    close(along - center.along, (signs[i][0] * LABEL.width) / 2, "corner along");
    close(corner.y - rect.center.y, (signs[i][1] * LABEL.height) / 2, "corner y");
    close(out - center.out, LABEL.thickness / 2, "corner out");
  });
});

test("no label reaches the next slot, the next frame or the end of its wall, in any room", () => {
  for (const { index } of ROOMS) {
    const slots = hangingSlots(index);
    const style = ERA_STYLES[ERAS[index].id].frameStyle;
    for (const slot of slots) {
      const widest = layoutFor(slot, 1.43, style, true);
      const right = local(labelRect(slot, widest).center, slot).along + LABEL.width / 2;
      for (const other of slots) {
        if (other === slot || other.rotationY !== slot.rotationY) continue;
        const offset = local(other, slot);
        if (Math.abs(offset.out) > EPS || offset.along <= 0) continue;
        assert.ok(right < offset.along - other.maxWidth / 2, `room ${index}: reaches the next slot`);
        assert.ok(right + 0.1 < offset.along - widest.outerWidth / 2, `room ${index}: crowds the next frame`);
      }
      const face = wallFaces(index).find(({ start, end }) => {
        const a = local(start, slot);
        const b = local(end, slot);
        return Math.abs(a.out + SLOT_WALL_OFFSET) < EPS && Math.abs(b.out + SLOT_WALL_OFFSET) < EPS && a.along * b.along < 0;
      });
      assert.ok(face, `room ${index}: slot has a wall`);
      const wallEnd = Math.max(local(face.start, slot).along, local(face.end, slot).along);
      assert.ok(right < wallEnd - 0.2, `room ${index}: reaches the wall end`);
    }
  }
});

const ON_WALL = { left: 900, top: 700, width: 60, height: 40 };
const AT_REST = { left: 1000, top: 200, width: 320, height: 480 };

test("liftProgress eases between its ends and clamps", () => {
  assert.equal(liftProgress(0, 0, 1), 0);
  assert.equal(liftProgress(1, 0, 1), 1);
  assert.equal(liftProgress(5, 0.4, 0), 0);
  assert.equal(liftProgress(Number.NaN, 0.4, 0), 0.4);
  close(liftProgress(0.5, 0, 1), 0.5, "midpoint");
  assert.ok(liftProgress(0.1, 0, 1) < 0.1, "slow start");
});

test("the card starts exactly over the label and ends exactly at rest", () => {
  assert.deepEqual(cardFrame({ label: ON_WALL, rest: AT_REST, progress: 0, fade: false }), { rect: ON_WALL, opacity: 1 });
  assert.deepEqual(cardFrame({ label: ON_WALL, rest: AT_REST, progress: 1, fade: false }), { rect: AT_REST, opacity: 1 });
});

test("the card grows and moves up and out all the way", () => {
  let previous = ON_WALL;
  for (let step = 1; step <= 20; step += 1) {
    const { rect } = cardFrame({ label: ON_WALL, rest: AT_REST, progress: step / 20, fade: false });
    assert.ok(rect.left > previous.left && rect.top < previous.top);
    assert.ok(rect.width > previous.width && rect.height > previous.height);
    previous = rect;
  }
});

test("reduced motion, or no label to lift from: the card stays at rest and only fades", () => {
  for (const progress of [0, 0.3, 1]) {
    const expected = { rect: AT_REST, opacity: progress };
    assert.deepEqual(cardFrame({ label: ON_WALL, rest: AT_REST, progress, fade: true }), expected);
    assert.deepEqual(cardFrame({ label: null, rest: AT_REST, progress, fade: false }), expected);
  }
});

test("the text keeps its proportions while the card changes shape", () => {
  for (const progress of [0, 0.25, 0.5, 0.75, 1]) {
    const { rect } = cardFrame({ label: ON_WALL, rest: AT_REST, progress, fade: false });
    const { stretch } = cardText({ rect, rest: AT_REST, progress, fade: false });
    const scaleX = rect.width / AT_REST.width;
    const scaleY = (rect.height / AT_REST.height) * stretch;
    close(scaleY, scaleX, `progress ${progress}`);
  }
});

test("the text's light blur clears steadily and is gone at rest", () => {
  const blurAt = (progress) => cardText({ rect: AT_REST, rest: AT_REST, progress, fade: false }).blur;
  assert.ok(blurAt(0) > 0 && blurAt(0) <= 6, `light: ${blurAt(0)}`);
  for (let step = 1; step <= 10; step += 1) assert.ok(blurAt(step / 10) < blurAt((step - 1) / 10));
  assert.equal(blurAt(1), 0);
});

test("a card that only fades has no blur and no stretch", () => {
  for (const progress of [0, 0.5, 1]) {
    assert.deepEqual(cardText({ rect: AT_REST, rest: AT_REST, progress, fade: true }), { stretch: 1, blur: 0 });
  }
});

const measure = (text) => text.length;

test("wrapText breaks between words and keeps every line within the width", () => {
  assert.deepEqual(wrapText("oil on canvas laid down", measure, 10, 5), ["oil on", "canvas", "laid down"]);
  assert.deepEqual(wrapText("  short  ", measure, 10, 2), ["short"]);
  assert.deepEqual(wrapText("", measure, 10, 2), []);
});

test("wrapText ends with an ellipsis when the text doesn't fit", () => {
  const lines = wrapText("a very long title that never ends at all", measure, 12, 2);
  assert.equal(lines.length, 2);
  assert.ok(lines[1].endsWith("…"));
  assert.ok(lines.every((line) => line.length <= 12));
  const word = wrapText("Donaudampfschifffahrt", measure, 10, 2);
  assert.deepEqual(word, ["Donaudamp…"]);
});
