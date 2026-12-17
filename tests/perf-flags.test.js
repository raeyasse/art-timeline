import { test } from "node:test";
import assert from "node:assert/strict";
import { DEFAULT_PERF_FLAGS, parsePerfFlags } from "../scripts/gallery/core/perf-flags.js";

test("without ?debug every switch keeps the shipped default", () => {
  assert.deepEqual(parsePerfFlags("?dpr=1&aa=0&area=0&env=0"), DEFAULT_PERF_FLAGS);
  assert.deepEqual(parsePerfFlags(""), DEFAULT_PERF_FLAGS);
});

test("defaults: shipped pixel ratio, antialias, area lights and environment on", () => {
  assert.deepEqual(DEFAULT_PERF_FLAGS, { debug: false, pixelRatio: null, antialias: true, areaLights: true, environment: true });
});

test("with ?debug the switches apply", () => {
  assert.deepEqual(parsePerfFlags("?debug&dpr=1&aa=0&area=0&env=0"), {
    debug: true, pixelRatio: 1, antialias: false, areaLights: false, environment: false,
  });
});

test("?debug alone shows stats but changes nothing else", () => {
  assert.deepEqual(parsePerfFlags("?debug"), { ...DEFAULT_PERF_FLAGS, debug: true });
});

test("pixel ratio accepts only 1, 1.5 and 2", () => {
  assert.equal(parsePerfFlags("?debug&dpr=1.5").pixelRatio, 1.5);
  assert.equal(parsePerfFlags("?debug&dpr=2").pixelRatio, 2);
  assert.equal(parsePerfFlags("?debug&dpr=3").pixelRatio, null);
  assert.equal(parsePerfFlags("?debug&dpr=abc").pixelRatio, null);
});

test("only the value 0 turns a switch off", () => {
  assert.equal(parsePerfFlags("?debug&aa=1").antialias, true);
  assert.equal(parsePerfFlags("?debug&area=").areaLights, true);
});
