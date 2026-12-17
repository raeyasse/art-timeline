import { test } from "node:test";
import assert from "node:assert/strict";
import {
  SOUND_KEY, SOUND_TOGGLE_EVENT, SOUND_CHANGE_EVENT, isSoundOn, soundLabel,
} from "../scripts/gallery/core/sound.js";

test("sound is on unless the page says off", () => {
  assert.equal(isSoundOn("on"), true);
  assert.equal(isSoundOn(undefined), true);
  assert.equal(isSoundOn("off"), false);
});

test("the button names what a press will do", () => {
  assert.equal(soundLabel(true), "Turn sound off (N)");
  assert.equal(soundLabel(false), "Turn sound on (N)");
});

test("N toggles sound; events match scripts/landing.js", () => {
  assert.equal(SOUND_KEY, "n");
  assert.equal(SOUND_TOGGLE_EVENT, "sound:toggle");
  assert.equal(SOUND_CHANGE_EVENT, "sound:change");
});
