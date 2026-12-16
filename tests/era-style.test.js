import { test } from "node:test";
import assert from "node:assert/strict";
import { ERAS } from "../scripts/gallery/core/eras.js";
import { ERA_STYLES, FRAME_STYLES, PALETTE } from "../scripts/gallery/core/era-style.js";

const HEX_COLOR = /^#[0-9a-f]{6}$/;

test("every era has exactly one style", () => {
  assert.deepEqual(Object.keys(ERA_STYLES).sort(), ERAS.map(({ id }) => id).sort());
});

test("wall colours are valid hex and differ between eras", () => {
  const colors = Object.values(ERA_STYLES).map(({ wallColor }) => wallColor);
  for (const color of colors) assert.match(color, HEX_COLOR);
  assert.equal(new Set(colors).size, colors.length);
});

test("frame styles are known names", () => {
  assert.deepEqual([...FRAME_STYLES].sort(), ["gilt-classic", "gilt-ornate", "slim"]);
  for (const { frameStyle } of Object.values(ERA_STYLES)) assert.ok(FRAME_STYLES.includes(frameStyle));
});

test("frame styles follow the SPEC-08a table", () => {
  const frames = Object.fromEntries(Object.entries(ERA_STYLES).map(([id, s]) => [id, s.frameStyle]));
  assert.deepEqual(frames, {
    "early-renaissance": "gilt-classic",
    "high-renaissance": "gilt-classic",
    baroque: "gilt-ornate",
    rococo: "gilt-ornate",
    romanticism: "gilt-classic",
    impressionism: "slim",
  });
});

test("shared palette colours are valid hex", () => {
  assert.deepEqual(Object.keys(PALETTE).sort(), ["ceiling", "panel", "stone", "trim"]);
  for (const color of Object.values(PALETTE)) assert.match(color, HEX_COLOR);
});

test("styles are frozen", () => {
  assert.ok(Object.isFrozen(ERA_STYLES) && Object.isFrozen(PALETTE) && Object.isFrozen(FRAME_STYLES));
  for (const style of Object.values(ERA_STYLES)) assert.ok(Object.isFrozen(style));
});
