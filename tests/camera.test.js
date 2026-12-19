// SPEC-17: the viewfinder square, capture size, zoom range and the film roll's rules.
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  FOV_MAX, FOV_MIN, MAX_CAPTURE_PIXEL_RATIO, MIN_PHOTO_SIZE, WINDOW_SHARE,
  captureRect, capturePixelRatio, squareWindow, zoomFov,
} from "../scripts/gallery/core/viewfinder.js";
import { GLOW_FALLBACK, glowColor, glowPalette, rgbToHsl, sampleGlowColor, toneGlow } from "../scripts/gallery/core/glow.js";
import {
  QUIET_AFTER_MS, ROLL_DB, ROLL_SIZE, ROLL_TITLE, WHEEL_STEP_DISTANCE, canShoot, counterText, indexAfterDelete,
  photoFileName, stepIndex, wheelStep,
} from "../scripts/gallery/core/camera-roll.js";

test("the window is a centred square, 70% of the height on a wide screen", () => {
  const w = squareWindow({ width: 1920, height: 1080 });
  assert.equal(w.size, Math.round(1080 * WINDOW_SHARE));
  assert.equal(w.left, Math.round((1920 - w.size) / 2));
  assert.equal(w.top, Math.round((1080 - w.size) / 2));
});

test("on a tall, narrow window the square fits the width", () => {
  const w = squareWindow({ width: 600, height: 1200 });
  assert.ok(w.size <= 600 * 0.9 + 1);
  assert.ok(w.left >= 0 && w.top >= 0);
});

test("the capture is at least 1600 px and never past the cap", () => {
  assert.equal(capturePixelRatio(756, 1.5) * 756 >= MIN_PHOTO_SIZE, true);
  assert.equal(capturePixelRatio(2000, 1.5), 1.5);
  assert.equal(capturePixelRatio(100, 1), MAX_CAPTURE_PIXEL_RATIO);
  assert.equal(capturePixelRatio(0, 1.5), 1.5);
});

test("the capture rect is the window in buffer pixels", () => {
  assert.deepEqual(captureRect({ left: 582, top: 162, size: 756 }, 2), { x: 1164, y: 324, size: 1512 });
});

test("zoom stays within the lens range; scrolling up zooms in", () => {
  assert.ok(zoomFov(70, -100) < 70);
  assert.equal(zoomFov(31, -1000), FOV_MIN);
  assert.equal(zoomFov(69, 1000), FOV_MAX);
});

test("the roll holds ten, then says it is full; deleting frees an exposure", () => {
  assert.equal(ROLL_SIZE, 10);
  assert.equal(canShoot(9), true);
  assert.equal(canShoot(10), false);
  assert.equal(counterText(7), "7 / 10");
  assert.equal(counterText(10), "Roll full");
  assert.equal(canShoot(10 - 1), true);
  assert.equal(ROLL_DB.name, "reverie-film-roll");
});

test("file names are safe, dated and numbered", () => {
  const date = new Date(2026, 11, 18, 23, 5);
  assert.equal(photoFileName("High Renaissance", date, 3), "Reverie-High-Renaissance-2026-12-18-3.jpg");
  assert.equal(photoFileName("Rococo", date, 10), "Reverie-Rococo-2026-12-18-10.jpg");
  assert.equal(photoFileName("Été & ‘Art’", date, 1), "Reverie-Ete-Art-2026-12-18-1.jpg");
  assert.equal(photoFileName("", date, 1), "Reverie-Gallery-2026-12-18-1.jpg");
});

test("the lightbox steps through the roll and wraps at both ends", () => {
  assert.equal(stepIndex(0, 1, 4), 1);
  assert.equal(stepIndex(3, 1, 4), 0);
  assert.equal(stepIndex(0, -1, 4), 3);
  assert.equal(stepIndex(2, -1, 4), 1);
  assert.equal(stepIndex(0, 1, 1), 0);
  assert.equal(stepIndex(0, 1, 0), -1);
});

test("after a delete the lightbox shows the next photo, the last one, or closes", () => {
  assert.equal(indexAfterDelete(1, 3), 1);
  assert.equal(indexAfterDelete(2, 2), 1);
  assert.equal(indexAfterDelete(0, 0), -1);
});

test("the viewer's name", () => {
  assert.equal(ROLL_TITLE, "Camera Roll");
});

test("the glow colour comes from below the ceiling, weighted toward colourful pixels", () => {
  // 4x4 image: top row bright white (ceiling), the rest a burgundy wall with one grey pixel.
  const width = 4;
  const height = 4;
  const data = new Uint8ClampedArray(width * height * 4);
  for (let i = 0; i < width * height; i += 1) {
    const top = i < width;
    const grey = i === 15;
    data.set(top ? [255, 255, 255, 255] : grey ? [128, 128, 128, 255] : [120, 30, 40, 255], i * 4);
  }
  const { r, g, b } = sampleGlowColor(data, width, height);
  assert.ok(r > g * 2 && r > b * 2, `expected a red, got ${r},${g},${b}`);
  assert.ok(r < 200, "the white ceiling is skipped");
});

test("rgb to hsl, and the glow is toned into a rich, dark range", () => {
  assert.deepEqual(rgbToHsl({ r: 255, g: 0, b: 0 }), { h: 0, s: 100, l: 50 });
  assert.deepEqual(rgbToHsl({ r: 128, g: 128, b: 128 }), { h: 0, s: 0, l: 50.2 });
  const neon = toneGlow({ h: 120, s: 100, l: 60 });
  assert.deepEqual(neon, { h: 120, s: 55, l: 28 });
  const mud = toneGlow({ h: 30, s: 5, l: 5 });
  assert.deepEqual(mud, { h: 30, s: 35, l: 18 });
  assert.equal(glowColor({ h: 352.4, s: 44.6, l: 22.2 }), "hsl(352 45% 22%)");
});

test("an empty or fully transparent sample falls back to a warm neutral", () => {
  assert.deepEqual(sampleGlowColor(new Uint8ClampedArray(0), 0, 0), GLOW_FALLBACK);
  assert.deepEqual(sampleGlowColor(new Uint8ClampedArray(16), 2, 2), GLOW_FALLBACK);
});

test("the glow palette: a warmer halo by the frame, a cooler glow, and a deep edge", () => {
  const palette = glowPalette({ h: 2, s: 30, l: 40 });
  assert.deepEqual(palette, {
    halo: "hsl(6 35% 36%)",
    glow: "hsl(354 52% 24%)",
    deep: "hsl(354 57% 9%)",
  });
  const grey = glowPalette({ h: 40, s: 2, l: 80 });
  assert.equal(grey.glow, "hsl(48 35% 24%)");
});

test("the glow takes the dominant hue of the middle band: walls, not the ceiling or the floor", () => {
  // 8x8: top two rows white ceiling, middle four rows burgundy wall with a gilt frame pixel,
  // bottom two rows brown parquet.
  const width = 8;
  const height = 8;
  const data = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const colour = y < 2 ? [240, 238, 232] : y >= 6 ? [150, 105, 60] : x === 3 && y === 3 ? [190, 150, 60] : [125, 45, 55];
      data.set([...colour, 255], (y * width + x) * 4);
    }
  }
  const hsl = rgbToHsl(sampleGlowColor(data, width, height));
  assert.ok(hsl.h > 330 || hsl.h < 10, `expected a burgundy hue, got ${hsl.h}`);
  assert.ok(hsl.s > 40, `expected a saturated colour, got ${hsl.s}`);
});

test("a trackpad swipe or wheel turn steps one photo once it has travelled far enough", () => {
  let state = { travel: 0 };
  let result = wheelStep(state, 30);
  assert.equal(result.step, 0);
  result = wheelStep(result.state, 40);
  assert.equal(result.step, 1);
  assert.equal(result.state.travel, 0);
  result = wheelStep({ travel: 0 }, -90);
  assert.equal(result.step, -1);
  result = wheelStep({ travel: 50 }, -20);
  assert.equal(result.step, 0);
  assert.equal(result.state.travel, -20);
  assert.ok(WHEEL_STEP_DISTANCE > 0 && QUIET_AFTER_MS === 2500);
});
