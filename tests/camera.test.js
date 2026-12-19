// SPEC-17: the viewfinder square, capture size, zoom range and the film roll's rules.
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  FOV_MAX, FOV_MIN, MAX_CAPTURE_PIXEL_RATIO, MIN_PHOTO_SIZE, WINDOW_SHARE,
  captureRect, capturePixelRatio, squareWindow, zoomFov,
} from "../scripts/gallery/core/viewfinder.js";
import {
  ROLL_DB, ROLL_SIZE, ROLL_TITLE, canShoot, counterText, indexAfterDelete, photoFileName, rollCountText, stepIndex,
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

test("the roll's name and its count line", () => {
  assert.equal(ROLL_TITLE, "Camera Roll");
  assert.equal(rollCountText(0), "No photos yet");
  assert.equal(rollCountText(1), "1 of 10 exposures");
  assert.equal(rollCountText(10), "10 of 10 exposures");
});
