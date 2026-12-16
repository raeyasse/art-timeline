// SPEC-03 AC1: zoom target in front of a painting, eased pose interpolation.
import { test } from "node:test";
import assert from "node:assert/strict";
import { zoomTarget, lerpPose, fitDistance } from "../scripts/gallery/core/zoom-math.js";

const EPS = 1e-9;

function assertClose(actual, expected, message) {
  assert.ok(Math.abs(actual - expected) < EPS, `${message}: expected ${expected}, got ${actual}`);
}

function assertPointClose(actual, expected, label) {
  for (const axis of ["x", "y", "z"]) assertClose(actual[axis], expected[axis], `${label}.${axis}`);
}

function slotFacing(nx, nz, at = { x: 2, y: 1.6, z: -5 }) {
  return { ...at, rotationY: Math.atan2(nx, nz), maxWidth: 2, maxHeight: 1.4 };
}

const NORMALS = [
  { name: "+X (left wall)", nx: 1, nz: 0 },
  { name: "−X (right wall)", nx: -1, nz: 0 },
  { name: "+Z (far wall)", nx: 0, nz: 1 },
  { name: "−Z (near wall)", nx: 0, nz: -1 },
];

for (const { name, nx, nz } of NORMALS) {
  test(`zoomTarget stands distance in front of a painting facing ${name}`, () => {
    const slot = slotFacing(nx, nz);
    const target = zoomTarget(slot, 1.5);
    assertPointClose(target.position, { x: slot.x + nx * 1.5, y: slot.y, z: slot.z + nz * 1.5 }, "position");
    assertPointClose(target.lookAt, { x: slot.x, y: slot.y, z: slot.z }, "lookAt");
  });
}

test("zoomTarget uses 1.2 m by default and keeps painting height", () => {
  const slot = slotFacing(0, 1, { x: 0, y: 1.75, z: -10 });
  const { position } = zoomTarget(slot);
  assertPointClose(position, { x: 0, y: 1.75, z: -8.8 }, "position");
  const dx = position.x - slot.x;
  const dz = position.z - slot.z;
  assertClose(Math.hypot(dx, dz), 1.2, "distance");
});

test("zoomTarget does not mutate the slot", () => {
  const slot = slotFacing(1, 0);
  const copy = { ...slot };
  zoomTarget(slot);
  assert.deepEqual(slot, copy);
});

const FROM = { position: { x: 0, y: 1.6, z: 0 }, lookAt: { x: 0, y: 1.6, z: -1 } };
const TO = { position: { x: 4, y: 1.2, z: -6 }, lookAt: { x: 6, y: 1.6, z: -6 } };

test("lerpPose returns the endpoints at t=0 and t=1", () => {
  assert.deepEqual(lerpPose(FROM, TO, 0), FROM);
  assert.deepEqual(lerpPose(FROM, TO, 1), TO);
});

test("lerpPose clamps t outside [0, 1] and treats NaN as 0", () => {
  assert.deepEqual(lerpPose(FROM, TO, -2), FROM);
  assert.deepEqual(lerpPose(FROM, TO, 3), TO);
  assert.deepEqual(lerpPose(FROM, TO, Number.NaN), FROM);
});

test("lerpPose is monotonic on every axis", () => {
  const steps = 50;
  let previous = lerpPose(FROM, TO, 0);
  for (let i = 1; i <= steps; i += 1) {
    const current = lerpPose(FROM, TO, i / steps);
    for (const part of ["position", "lookAt"]) {
      for (const axis of ["x", "y", "z"]) {
        const direction = Math.sign(TO[part][axis] - FROM[part][axis]);
        const delta = (current[part][axis] - previous[part][axis]) * direction;
        assert.ok(delta >= 0, `${part}.${axis} went backwards at step ${i}`);
      }
    }
    previous = current;
  }
});

test("lerpPose is eased: halfway in time is halfway in space, slow at the ends", () => {
  const mid = lerpPose(FROM, TO, 0.5);
  assertClose(mid.position.x, 2, "midpoint x");
  const early = lerpPose(FROM, TO, 0.1);
  assert.ok(early.position.x < 0.4, "eased start moves less than linear");
});

test("lerpPose does not mutate its inputs", () => {
  const from = structuredClone(FROM);
  const to = structuredClone(TO);
  lerpPose(from, to, 0.3);
  assert.deepEqual(from, FROM);
  assert.deepEqual(to, TO);
});

// SPEC-09c: stand far enough back to see the whole outer frame.

const FOV = 70;
const HALF_TAN = Math.tan((FOV / 2) * (Math.PI / 180));
const WIDE_SCREEN = 16 / 9;
const frame = (outerWidth, outerHeight, depth = 0.09) => ({ outerWidth, outerHeight, depth });

/** Visible size at the frame's front face. */
function view(size, aspect) {
  const height = 2 * (fitDistance(size, FOV, aspect) - size.depth) * HALF_TAN;
  return { width: height * aspect, height };
}

test("fitDistance keeps the 1.2 m default for frames that already fit", () => {
  assert.equal(fitDistance(frame(0.6, 0.7), FOV, WIDE_SCREEN), 1.2);
  assert.equal(fitDistance(frame(1.8, 1.3), FOV, WIDE_SCREEN), 1.2);
});

test("fitDistance steps back until a tall frame fits, with a little air around it", () => {
  const tall = frame(1.4, 2.45);
  assert.ok(fitDistance(tall, FOV, WIDE_SCREEN) > 1.2);
  const { height } = view(tall, WIDE_SCREEN);
  assert.ok(height > 2.45 * 1.05 && height < 2.45 * 1.2, `visible ${height}`);
});

test("fitDistance also fits the width on a narrow window", () => {
  const wide = frame(2.56, 1.2);
  const { width } = view(wide, 0.6);
  assert.ok(width >= 2.56 * 1.05, `visible ${width}`);
});

test("fitDistance falls back to 1.2 m for unusable input", () => {
  assert.equal(fitDistance(undefined, FOV, WIDE_SCREEN), 1.2);
  assert.equal(fitDistance(frame(1, 2), FOV, 0), 1.2);
  assert.equal(fitDistance(frame(NaN, NaN), FOV, WIDE_SCREEN), 1.2);
});
