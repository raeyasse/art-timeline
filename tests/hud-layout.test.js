// SPEC-12 and its owner fixes: the controls bar's layout and visibility, walking and the
// "Click to continue" hint, and what a canvas click may do.
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  SIDE_MARGIN, TUCK_DELAY_MS,
  availableWidth, canOpenPainting, initialEntry, initialStrip, nextEntry, nextStrip, shouldTuck,
  stripLayout,
} from "../scripts/gallery/core/hud-layout.js";

/** Representative measured widths of the bar with words and with keys only. */
const WIDTHS = { fullWidth: 620, keysWidth: 300 };
const STACKED_WIDTH = 100;

test("centred under the crosshair, the bar keeps its side margin from 1024 to 2560 px", () => {
  for (let windowWidth = 1024; windowWidth <= 2560; windowWidth += 1) {
    const widths = { ...WIDTHS, windowWidth };
    const width = { full: widths.fullWidth, keys: widths.keysWidth, stacked: STACKED_WIDTH }[stripLayout(widths)];
    assert.ok((windowWidth - width) / 2 >= SIDE_MARGIN, `${windowWidth}px`);
  }
});

test("stripLayout drops the words first, then stacks the keys", () => {
  assert.equal(stripLayout({ windowWidth: 2560, ...WIDTHS }), "full");
  assert.equal(stripLayout({ windowWidth: 716, ...WIDTHS }), "full");
  assert.equal(stripLayout({ windowWidth: 715, ...WIDTHS }), "keys");
  assert.equal(stripLayout({ windowWidth: 396, ...WIDTHS }), "keys");
  assert.equal(stripLayout({ windowWidth: 395, ...WIDTHS }), "stacked");
});

test("availableWidth leaves the side margin on both sides and is never negative", () => {
  assert.equal(availableWidth({ windowWidth: 800 }), 800 - 2 * SIDE_MARGIN);
  assert.equal(availableWidth({ windowWidth: 60 }), 0);
});

test("shouldTuck waits for the first move or the timeout", () => {
  assert.equal(shouldTuck({ moved: false, elapsedMs: TUCK_DELAY_MS - 1 }), false);
  assert.equal(shouldTuck({ moved: false, elapsedMs: TUCK_DELAY_MS }), true);
  assert.equal(shouldTuck({ moved: true, elapsedMs: 0 }), true);
  assert.equal(TUCK_DELAY_MS, 8000);
});

const strip = (...events) => events.reduce(nextStrip, initialStrip());

test("the controls show on arrival and tuck away", () => {
  assert.equal(strip().visible, true);
  assert.equal(strip("tuck").visible, false);
});

test("only H brings the controls back, and they then stay until H", () => {
  assert.equal(strip("tuck", "toggle").visible, true);
  assert.equal(strip("tuck", "toggle", "tuck").visible, true);
  assert.equal(strip("tuck", "toggle", "toggle").visible, false);
});

test("H before the first move hides the controls", () => {
  assert.equal(strip("toggle").visible, false);
  assert.equal(strip("toggle", "toggle", "tuck").visible, true);
});

test("arriving again shows the controls again", () => {
  assert.equal(strip("tuck", "arrive").visible, true);
});

const entry = (...events) => events.reduce(nextEntry, initialEntry());

test("walking works at once on arrival, with no hint", () => {
  assert.deepEqual(entry(), { walking: false, hint: false });
  assert.deepEqual(entry("arrive"), { walking: true, hint: false });
});

test("losing the pointer lock pauses walking and offers to continue", () => {
  assert.deepEqual(entry("arrive", "lock"), { walking: true, hint: false });
  assert.deepEqual(entry("arrive", "lock", "unlock"), { walking: false, hint: true });
  assert.deepEqual(entry("arrive", "lock", "unlock", "lock"), { walking: true, hint: false });
});

test("leaving the map view walks at once, with no hint", () => {
  assert.deepEqual(entry("arrive", "lock", "unlock", "leaveMap"), { walking: true, hint: false });
});

test("a paused gallery neither walks nor hints", () => {
  assert.deepEqual(entry("arrive", "pause"), { walking: false, hint: false });
});

test("an unlocked click only starts mouse-look; it never opens a painting", () => {
  const click = { locked: true, idle: true, hovering: true, inMapView: false };
  assert.equal(canOpenPainting(click), true);
  assert.equal(canOpenPainting({ ...click, locked: false }), false);
  assert.equal(canOpenPainting({ ...click, idle: false }), false);
  assert.equal(canOpenPainting({ ...click, hovering: false }), false);
  assert.equal(canOpenPainting({ ...click, inMapView: true }), false);
});
