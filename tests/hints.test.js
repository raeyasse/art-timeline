// Contextual hints (owner revision of SPEC-12): one at a time, each once per visit.
import { test } from "node:test";
import assert from "node:assert/strict";
import { HINTS, HINT_SHOW_MS, initialHints, nextHints } from "../scripts/gallery/core/hints.js";

const run = (...events) => events.reduce(nextHints, initialHints());

test("each hint has a key and a few words", () => {
  assert.deepEqual(Object.keys(HINTS), ["walk", "inspect", "map", "sit"]);
  assert.deepEqual(HINTS.walk, { key: "WASD", text: "to walk" });
  assert.deepEqual(HINTS.inspect, { key: "CLICK", text: "to look closer" });
  assert.deepEqual(HINTS.map, { key: "M", text: "for the map" });
  assert.deepEqual(HINTS.sit, { key: "CLICK", text: "to sit" });
  assert.ok(HINT_SHOW_MS >= 4000 && HINT_SHOW_MS <= 8000);
});

test("nothing shows before arrival", () => {
  assert.equal(initialHints().current, null);
});

test("arrival shows the walking hint; walking finishes it", () => {
  assert.equal(run("arrive").current, "walk");
  assert.equal(run("arrive", "moved").current, null);
});

test("a hint also goes away by itself", () => {
  assert.equal(run("arrive", "expire").current, null);
});

test("each hint shows once per visit", () => {
  assert.equal(run("arrive", "moved", "arrive").current, null);
  assert.equal(run("arrive", "moved", "paintingInSight", "expire", "paintingInSight").current, null);
});

test("the painting hint shows when a painting is first in sight", () => {
  assert.equal(run("arrive", "moved", "paintingInSight").current, "inspect");
  assert.equal(run("arrive", "moved", "paintingInSight", "zoomed").current, null);
});

test("the map hint shows on reaching another room; opening the map finishes it", () => {
  assert.equal(run("arrive", "moved", "roomChanged").current, "map");
  assert.equal(run("arrive", "moved", "roomChanged", "mapOpened").current, null);
});

test("the bench hint shows on first hover and sitting completes it", () => {
  assert.equal(run("arrive", "moved", "benchInSight").current, "sit");
  assert.equal(run("arrive", "moved", "benchInSight", "sat", "benchInSight").current, null);
  assert.equal(run("arrive", "benchInSight", "sat", "moved").current, null);
});

test("one at a time: a hint that comes up meanwhile waits its turn", () => {
  const state = run("arrive", "paintingInSight");
  assert.equal(state.current, "walk");
  assert.equal(nextHints(state, "moved").current, "inspect");
});

test("a waiting hint whose action was already done is dropped", () => {
  assert.equal(run("arrive", "paintingInSight", "zoomed", "moved").current, null);
});

test("doing an action early means its hint never shows", () => {
  assert.equal(run("arrive", "moved", "mapOpened", "roomChanged").current, null);
});

test("unknown events change nothing", () => {
  const state = run("arrive");
  assert.deepEqual(nextHints(state, "other"), state);
});

test("a hint stays up a minimum time before an action can end it", async () => {
  const { HINT_MIN_MS, HINT_FADE_MS, doneDelay } = await import("../scripts/gallery/core/hints.js");
  assert.ok(HINT_MIN_MS >= 2000 && HINT_MIN_MS < 6000);
  assert.ok(HINT_FADE_MS >= 400 && HINT_FADE_MS <= 1000);
  assert.equal(doneDelay(0), HINT_MIN_MS);
  assert.equal(doneDelay(1000), HINT_MIN_MS - 1000);
  assert.equal(doneDelay(HINT_MIN_MS + 500), 0);
});
