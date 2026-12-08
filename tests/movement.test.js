// SPEC-01 AC4: keyboard → velocity relative to yaw; position integration.
// Yaw 0 looks along −Z; yaw π/2 looks along −X (right-handed rotation about +Y).
import { test } from "node:test";
import assert from "node:assert/strict";
import { velocityFromKeys, stepPosition } from "../scripts/gallery/core/movement.js";

const EPS = 1e-9;

function assertVec(actual, expected) {
  assert.ok(Math.abs(actual.x - expected.x) < EPS, `x: ${actual.x} vs ${expected.x}`);
  assert.ok(Math.abs(actual.z - expected.z) < EPS, `z: ${actual.z} vs ${expected.z}`);
}

const DIRECTIONS_YAW_0 = [
  [["KeyW"], { x: 0, z: -3 }],
  [["ArrowUp"], { x: 0, z: -3 }],
  [["KeyS"], { x: 0, z: 3 }],
  [["ArrowDown"], { x: 0, z: 3 }],
  [["KeyA"], { x: -3, z: 0 }],
  [["ArrowLeft"], { x: -3, z: 0 }],
  [["KeyD"], { x: 3, z: 0 }],
  [["ArrowRight"], { x: 3, z: 0 }],
];

const DIRECTIONS_YAW_90 = [
  [["KeyW"], { x: -3, z: 0 }],
  [["KeyS"], { x: 3, z: 0 }],
  [["KeyA"], { x: 0, z: 3 }],
  [["KeyD"], { x: 0, z: -3 }],
];

test("each direction at yaw 0", () => {
  for (const [keys, expected] of DIRECTIONS_YAW_0) {
    assertVec(velocityFromKeys(new Set(keys), 0), expected);
  }
});

test("each direction at yaw π/2", () => {
  for (const [keys, expected] of DIRECTIONS_YAW_90) {
    assertVec(velocityFromKeys(new Set(keys), Math.PI / 2), expected);
  }
});

test("diagonal magnitude equals speed", () => {
  for (const yaw of [0, 0.7, Math.PI / 2, 2.5]) {
    const v = velocityFromKeys(new Set(["KeyW", "KeyD"]), yaw, 4);
    assert.ok(Math.abs(Math.hypot(v.x, v.z) - 4) < EPS);
  }
});

test("empty set and opposite keys give zero", () => {
  assertVec(velocityFromKeys(new Set(), 1.2), { x: 0, z: 0 });
  assertVec(velocityFromKeys(new Set(["KeyW", "KeyS"]), 1.2), { x: 0, z: 0 });
  assertVec(velocityFromKeys(new Set(["KeyA", "ArrowRight"]), 1.2), { x: 0, z: 0 });
});

test("unrelated keys are ignored", () => {
  assertVec(velocityFromKeys(new Set(["Space", "KeyQ"]), 0), { x: 0, z: 0 });
});

test("stepPosition integrates velocity over dt without mutating inputs", () => {
  const pos = { x: 1, z: -2 };
  const vel = { x: 3, z: -1 };
  assertVec(stepPosition(pos, vel, 0.5), { x: 2.5, z: -2.5 });
  assertVec(stepPosition(pos, vel, 0), pos);
  assert.deepEqual(pos, { x: 1, z: -2 });
  assert.deepEqual(vel, { x: 3, z: -1 });
});
