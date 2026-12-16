// SPEC-12 AC1: the controls strip's layout rule and collapse logic.
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  HUD_GAP, HUD_MARGIN, TUCK_DELAY_MS,
  initialStrip, isStripOpen, nextStrip, shouldTuck, stripLayout,
} from "../scripts/gallery/core/hud-layout.js";

/** Representative measured widths: corner map, room chip, full strip, icons-only strip. */
const WIDTHS = { leftWidth: 194, rightWidth: 230, fullWidth: 480, iconsWidth: 300 };
const STRIP_WIDTHS = { full: WIDTHS.fullWidth, icons: WIDTHS.iconsWidth };

/** Gaps between a centred strip and the map (left) and chips (right). */
function gaps(windowWidth, stripWidth, { leftWidth, rightWidth }) {
  const stripLeft = (windowWidth - stripWidth) / 2;
  return {
    left: stripLeft - (HUD_MARGIN + leftWidth),
    right: windowWidth - HUD_MARGIN - rightWidth - (stripLeft + stripWidth),
  };
}

test("stripLayout keeps the minimum gap from map and chips from 1024 to 2560 px", () => {
  for (const rightWidth of [120, 230, 340]) {
    for (let windowWidth = 1024; windowWidth <= 2560; windowWidth += 1) {
      const widths = { ...WIDTHS, rightWidth };
      const layout = stripLayout({ windowWidth, ...widths });
      if (layout === "button") continue;
      const { left, right } = gaps(windowWidth, STRIP_WIDTHS[layout], widths);
      assert.ok(left >= HUD_GAP && right >= HUD_GAP, `${windowWidth}px ${layout}: ${left}, ${right}`);
    }
  }
});

test("stripLayout drops the words first, then everything but the button", () => {
  assert.equal(stripLayout({ windowWidth: 2560, ...WIDTHS }), "full");
  assert.equal(stripLayout({ windowWidth: 1024, ...WIDTHS }), "full");
  assert.equal(stripLayout({ windowWidth: 1003, ...WIDTHS }), "icons");
  assert.equal(stripLayout({ windowWidth: 824, ...WIDTHS }), "icons");
  assert.equal(stripLayout({ windowWidth: 823, ...WIDTHS }), "button");
});

test("stripLayout switches exactly where the full strip stops fitting", () => {
  assert.equal(stripLayout({ windowWidth: 1004, ...WIDTHS }), "full");
});

test("stripLayout is limited by whichever side is wider", () => {
  const swapped = { ...WIDTHS, leftWidth: WIDTHS.rightWidth, rightWidth: WIDTHS.leftWidth };
  assert.equal(stripLayout({ windowWidth: 1003, ...swapped }), "icons");
});

test("shouldTuck waits for the first move or the timeout", () => {
  assert.equal(shouldTuck({ moved: false, lockedMs: 0 }), false);
  assert.equal(shouldTuck({ moved: false, lockedMs: TUCK_DELAY_MS - 1 }), false);
  assert.equal(shouldTuck({ moved: false, lockedMs: TUCK_DELAY_MS }), true);
  assert.equal(shouldTuck({ moved: true, lockedMs: 0 }), true);
  assert.equal(TUCK_DELAY_MS, 8000);
});

/** Apply events to a fresh strip. */
const after = (...events) => events.reduce(nextStrip, initialStrip());

test("the strip is open on arrival and tucks away", () => {
  assert.equal(isStripOpen(initialStrip()), true);
  assert.equal(isStripOpen(after("tuck")), false);
});

test("hover and focus open a tucked strip until released", () => {
  assert.equal(isStripOpen(after("tuck", "hover")), true);
  assert.equal(isStripOpen(after("tuck", "hover", "unhover")), false);
  assert.equal(isStripOpen(after("tuck", "focus")), true);
  assert.equal(isStripOpen(after("tuck", "focus", "blur")), false);
});

test("toggle pins a tucked strip open and closes an open one", () => {
  assert.equal(isStripOpen(after("tuck", "toggle")), true);
  assert.equal(isStripOpen(after("tuck", "toggle", "tuck")), true);
  assert.equal(isStripOpen(after("tuck", "toggle", "toggle")), false);
  assert.equal(isStripOpen(after("toggle")), false);
  assert.equal(isStripOpen(after("tuck", "focus", "toggle")), false);
});

test("release drops hover and focus but keeps a pinned strip open", () => {
  assert.equal(isStripOpen(after("tuck", "hover", "focus", "release")), false);
  assert.equal(isStripOpen(after("tuck", "toggle", "release")), true);
});

test("nextStrip does not mutate its input", () => {
  const state = initialStrip();
  nextStrip(state, "tuck");
  assert.deepEqual(state, initialStrip());
});
