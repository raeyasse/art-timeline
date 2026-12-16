// SPEC-08c: frame profiles, sizing, mats, wall band and the mitered sweep.
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  MAX_OUTER_TOP,
  MAX_OUTER_WIDTH,
  SHADOW,
  shadowRect,
  MIN_OUTER_BOTTOM,
  frameProfile,
  frameScale,
  hangCenterY,
  matBorderFor,
  needsMat,
  paintingLayout,
  scaledProfile,
  sweepFrame,
} from "../scripts/gallery/core/frame-profiles.js";
import { FRAME_STYLES } from "../scripts/gallery/core/era-style.js";
import { fitInSlot, pictureSize } from "../scripts/gallery/core/layout.js";
import { hangingSlots, ROOMS } from "../scripts/gallery/core/floor-plan.js";
import { lightPool, outerRect } from "../scripts/gallery/core/picture-lights.js";

const SLOT = { maxWidth: 2.0, maxHeight: 1.4 };
const SLOT_Y = 1.6;
const EPS = 1e-9;

function area(points) {
  let sum = 0;
  points.forEach(([u, z], i) => {
    const [u2, z2] = points[(i + 1) % points.length];
    sum += u * z2 - u2 * z;
  });
  return sum / 2;
}

test("every era frame style has a profile", () => {
  FRAME_STYLES.forEach((style) => assert.ok(frameProfile(style).points.length >= 8, style));
  assert.throws(() => frameProfile("chrome"), RangeError);
});

test("profiles are closed, counter-clockwise shapes inside their width and depth", () => {
  FRAME_STYLES.forEach((style) => {
    const { width, depth, points } = frameProfile(style);
    assert.ok(area(points) > 0, `${style} winds counter-clockwise`);
    assert.notDeepEqual(points[0], points[points.length - 1], `${style} first point is not repeated`);
    assert.equal(Math.max(...points.map((p) => p[0])), width);
    assert.equal(Math.max(...points.map((p) => p[1])), depth);
    assert.equal(Math.min(...points.map((p) => p[0])), 0);
    assert.equal(Math.min(...points.map((p) => p[1])), 0);
  });
});

test("the visible face of each profile runs back from the outer edge to the inner edge", () => {
  FRAME_STYLES.forEach((style) => {
    const { points } = frameProfile(style);
    for (let i = 2; i < points.length; i += 1) {
      assert.ok(points[i][0] <= points[i - 1][0] + EPS, `${style} point ${i} does not double back`);
    }
  });
});

test("face widths: ornate about 0.14 m, classic about 0.09 m, slim about 0.05 m", () => {
  assert.equal(frameProfile("gilt-ornate").width, 0.14);
  assert.equal(frameProfile("gilt-classic").width, 0.09);
  assert.equal(frameProfile("slim").width, 0.05);
});

test("frame scale grows with picture size within ±30%", () => {
  assert.ok(Math.abs(frameScale(0.2, 0.2) - 0.7) < EPS);
  assert.ok(Math.abs(frameScale(2, 1.4) - 1.3) < EPS);
  assert.ok(Math.abs(frameScale(5, 5) - 1.3) < EPS);
  assert.ok(frameScale(0.8, 0.6) < frameScale(1.5, 1.0));
  assert.ok(Math.abs(frameScale(1.2, 0.4) - frameScale(0.4, 1.2)) < EPS);
});

test("scaledProfile scales width, depth and points", () => {
  const scaled = scaledProfile("gilt-ornate", 1.3);
  assert.ok(Math.abs(scaled.width - 0.14 * 1.3) < EPS);
  assert.ok(Math.abs(scaled.depth - 0.07 * 1.3) < EPS);
  assert.equal(scaled.points.length, frameProfile("gilt-ornate").points.length);
});

test("mat border is 0.06-0.10 m", () => {
  assert.ok(Math.abs(matBorderFor(0.2, 0.2) - 0.06) < EPS);
  assert.ok(Math.abs(matBorderFor(2, 1.4) - 0.1) < EPS);
  const mid = matBorderFor(1, 0.8);
  assert.ok(mid > 0.06 && mid < 0.1);
});

test("needsMat is true for works on paper only", () => {
  ["Print", "Drawing and Watercolor", "Photograph", "Book"].forEach((t) => assert.equal(needsMat(t), true, t));
  assert.equal(needsMat("  print "), true);
  assert.equal(needsMat("DRAWING AND WATERCOLOR"), true);
  ["Painting", "Sculpture", "Textile", "", "Printmaking tool"].forEach((t) => assert.equal(needsMat(t), false, t));
  [null, undefined, 3, {}].forEach((t) => assert.equal(needsMat(t), false));
});

test("hangCenterY keeps the preferred height when the frame fits", () => {
  const result = hangCenterY(1.0, 1.6);
  assert.deepEqual(result, { centerY: 1.6, fits: true });
});

test("hangCenterY raises the center only as much as needed for the bottom limit", () => {
  const result = hangCenterY(1.96, 1.6);
  assert.equal(result.fits, true);
  assert.ok(Math.abs(result.centerY - (MIN_OUTER_BOTTOM + 1.96 / 2)) < EPS);
  assert.ok(result.centerY > 1.6);
});

test("hangCenterY lowers the center when the top would pass the picture rail", () => {
  const result = hangCenterY(1.0, 3.2);
  assert.ok(Math.abs(result.centerY - (MAX_OUTER_TOP - 0.5)) < EPS);
});

test("hangCenterY reports a frame taller than the wall band", () => {
  const result = hangCenterY(3, 1.6);
  assert.equal(result.fits, false);
  assert.ok(Math.abs(result.centerY - (MIN_OUTER_BOTTOM + MAX_OUTER_TOP) / 2) < EPS);
});

test("every fitted painting keeps its outer edge between 1.0 m and 3.45 m, for every style, mat and aspect", () => {
  for (const style of FRAME_STYLES) {
    for (const hasMat of [false, true]) {
      for (let aspect = 0.2; aspect <= 5; aspect += 0.1) {
        const picture = fitInSlot(aspect, SLOT);
        const layout = paintingLayout({
          style, hasMat, pictureWidth: picture.width, pictureHeight: picture.height, preferredY: SLOT_Y,
        });
        const label = `${style} mat=${hasMat} aspect=${aspect.toFixed(1)}`;
        assert.ok(layout.bottom >= MIN_OUTER_BOTTOM - EPS, `${label} bottom ${layout.bottom}`);
        assert.ok(layout.top <= MAX_OUTER_TOP + EPS, `${label} top ${layout.top}`);
        assert.equal(layout.pictureWidth, picture.width, `${label} keeps the fitted width`);
        assert.equal(layout.pictureHeight, picture.height, `${label} keeps the fitted height`);
        assert.ok(Math.abs(layout.top - layout.bottom - layout.outerHeight) < EPS);
      }
    }
  }
});

test("a tall frame is raised from 1.6 m, a small one is not", () => {
  const tall = paintingLayout({ style: "gilt-ornate", hasMat: true, pictureWidth: 1.0, pictureHeight: 1.4, preferredY: SLOT_Y });
  assert.ok(tall.centerY > SLOT_Y);
  assert.ok(Math.abs(tall.bottom - MIN_OUTER_BOTTOM) < EPS);
  const small = paintingLayout({ style: "slim", hasMat: false, pictureWidth: 0.5, pictureHeight: 0.4, preferredY: SLOT_Y });
  assert.equal(small.centerY, SLOT_Y);
});

test("layout outer size is picture + 2 × (mat + frame width)", () => {
  const layout = paintingLayout({ style: "gilt-classic", hasMat: true, pictureWidth: 1, pictureHeight: 0.7, preferredY: SLOT_Y });
  const extra = 2 * (layout.matBorder + layout.frameWidth);
  assert.ok(Math.abs(layout.outerWidth - (1 + extra)) < EPS);
  assert.ok(Math.abs(layout.outerHeight - (0.7 + extra)) < EPS);
  assert.ok(layout.matBorder > 0);
  const bare = paintingLayout({ style: "gilt-classic", hasMat: false, pictureWidth: 1, pictureHeight: 0.7, preferredY: SLOT_Y });
  assert.equal(bare.matBorder, 0);
});

test("a picture too large for the wall band shrinks until its frame fits", () => {
  const layout = paintingLayout({ style: "gilt-ornate", hasMat: true, pictureWidth: 6, pictureHeight: 4, preferredY: SLOT_Y });
  assert.ok(layout.pictureHeight < 4);
  assert.ok(layout.bottom >= MIN_OUTER_BOTTOM - EPS);
  assert.ok(layout.top <= MAX_OUTER_TOP + EPS);
  assert.ok(Math.abs(layout.pictureWidth / layout.pictureHeight - 1.5) < EPS);
});

// sweepFrame

const INNER_HALF_W = 0.5;
const INNER_HALF_H = 0.35;

function vertexList(sweep) {
  const out = [];
  for (let i = 0; i < sweep.positions.length; i += 3) out.push(sweep.positions.slice(i, i + 3));
  return out;
}

test("sweepFrame spans exactly the outer rect and the profile depth", () => {
  FRAME_STYLES.forEach((style) => {
    const profile = scaledProfile(style, 1.1);
    const vertices = vertexList(sweepFrame(profile, INNER_HALF_W, INNER_HALF_H));
    const xs = vertices.map((v) => v[0]);
    const ys = vertices.map((v) => v[1]);
    const zs = vertices.map((v) => v[2]);
    assert.ok(Math.abs(Math.max(...xs) - (INNER_HALF_W + profile.width)) < EPS, style);
    assert.ok(Math.abs(Math.min(...xs) + (INNER_HALF_W + profile.width)) < EPS, style);
    assert.ok(Math.abs(Math.max(...ys) - (INNER_HALF_H + profile.width)) < EPS, style);
    assert.ok(Math.abs(Math.min(...ys) + (INNER_HALF_H + profile.width)) < EPS, style);
    assert.ok(Math.abs(Math.max(...zs) - profile.depth) < EPS, style);
    assert.ok(Math.min(...zs) >= 0, style);
  });
});

test("sweepFrame corners are mitered: the geometry is symmetric left-right and top-bottom", () => {
  const vertices = vertexList(sweepFrame(scaledProfile("gilt-ornate", 1), INNER_HALF_W, INNER_HALF_H));
  const key = (x, y, z) => [x, y, z].map((n) => n.toFixed(6)).join(",");
  const seen = new Set(vertices.map(([x, y, z]) => key(x, y, z)));
  vertices.forEach(([x, y, z]) => {
    assert.ok(seen.has(key(-x, y, z)), `mirror x of ${x},${y},${z}`);
    assert.ok(seen.has(key(x, -y, z)), `mirror y of ${x},${y},${z}`);
  });
});

test("sweepFrame triangles are valid and face along their vertex normals", () => {
  FRAME_STYLES.forEach((style) => {
    const sweep = sweepFrame(scaledProfile(style, 1), INNER_HALF_W, INNER_HALF_H);
    assert.equal(sweep.positions.length, sweep.normals.length);
    assert.equal(sweep.indices.length % 3, 0);
    for (let i = 0; i < sweep.normals.length; i += 3) {
      const length = Math.hypot(sweep.normals[i], sweep.normals[i + 1], sweep.normals[i + 2]);
      assert.ok(Math.abs(length - 1) < 1e-6, `${style} unit normal`);
    }
    for (let t = 0; t < sweep.indices.length; t += 3) {
      const [a, b, c] = [sweep.indices[t], sweep.indices[t + 1], sweep.indices[t + 2]];
      assert.ok(Math.max(a, b, c) < sweep.positions.length / 3);
      const p = (i) => sweep.positions.slice(i * 3, i * 3 + 3);
      const [pa, pb, pc] = [p(a), p(b), p(c)];
      const e1 = pb.map((v, k) => v - pa[k]);
      const e2 = pc.map((v, k) => v - pa[k]);
      const cross = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]];
      const n = [a, b, c].reduce((sum, i) => sum.map((v, k) => v + sweep.normals[i * 3 + k]), [0, 0, 0]);
      const dot = cross[0] * n[0] + cross[1] * n[1] + cross[2] * n[2];
      assert.ok(dot > 0, `${style} triangle ${t / 3} faces its normals`);
    }
  });
});

test("sweepFrame leaves out the back face", () => {
  const sweep = sweepFrame(scaledProfile("slim", 1), INNER_HALF_W, INNER_HALF_H);
  const backNormals = [];
  for (let i = 0; i < sweep.normals.length; i += 3) {
    if (sweep.normals[i + 2] < -0.99) backNormals.push(i);
  }
  assert.equal(backNormals.length, 0);
});

// SPEC-09c: hanging band, outer width cap and drop shadow.

/** Every style and mat, for very tall, very wide, tiny and huge works. */
const REAL_LAYOUTS = FRAME_STYLES.flatMap((style) => [false, true].flatMap((hasMat) =>
  [0.1, 0.4, 0.8, 1, 1.43, 2.5, 10].flatMap((aspect) => [5, 60, 200, 900, null].map((longSideCm) => {
    const picture = pictureSize({ aspect, slot: SLOT, longSideCm, id: 3 });
    const layout = paintingLayout({
      style, hasMat, pictureWidth: picture.width, pictureHeight: picture.height, preferredY: SLOT_Y,
    });
    return { aspect, layout, label: `${style} mat=${hasMat} aspect=${aspect} cm=${longSideCm}` };
  }))));

test("frames hang between 1.0 m and 3.45 m", () => {
  assert.equal(MIN_OUTER_BOTTOM, 1.0);
  assert.equal(MAX_OUTER_TOP, 3.45);
  for (const { aspect, layout, label } of REAL_LAYOUTS) {
    assert.ok(layout.bottom >= MIN_OUTER_BOTTOM - EPS, `${label} bottom ${layout.bottom}`);
    assert.ok(layout.top <= MAX_OUTER_TOP + EPS, `${label} top ${layout.top}`);
    assert.ok(Math.abs(layout.pictureWidth / layout.pictureHeight / aspect - 1) < 1e-9, `${label} aspect`);
  }
});

test("a small work stays centred at eye level", () => {
  const layout = paintingLayout({ style: "slim", hasMat: true, pictureWidth: 0.45, pictureHeight: 0.3, preferredY: SLOT_Y });
  assert.equal(layout.centerY, SLOT_Y);
});

test("no frame is wider than SPEC-08c allowed at the 2.0 m picture cap", () => {
  assert.ok(Math.abs(MAX_OUTER_WIDTH - (2 + 2 * (0.1 + 0.14 * 1.3))) < EPS);
  for (const { layout, label } of REAL_LAYOUTS) {
    assert.ok(layout.outerWidth <= MAX_OUTER_WIDTH + EPS, `${label} ${layout.outerWidth}`);
  }
  const widest = paintingLayout({ style: "gilt-ornate", hasMat: true, pictureWidth: 2, pictureHeight: 1.4, preferredY: SLOT_Y });
  assert.equal(widest.pictureWidth, 2, "the widest allowed picture is not shrunk");
  const tooWide = paintingLayout({ style: "gilt-ornate", hasMat: true, pictureWidth: 3, pictureHeight: 1, preferredY: SLOT_Y });
  assert.ok(tooWide.outerWidth <= MAX_OUTER_WIDTH + EPS);
});

test("neighbouring wall glows never overlap at the widest size", () => {
  const rect = outerRect({ centerY: SLOT_Y, outerWidth: MAX_OUTER_WIDTH, outerHeight: 1.5 });
  for (const { index } of ROOMS) {
    const pools = hangingSlots(index).map((slot) => ({ slot, pool: lightPool(slot, rect) }));
    pools.forEach((a, i) => pools.slice(i + 1).forEach((b) => {
      if (a.slot.rotationY !== b.slot.rotationY) return;
      const out = { x: Math.sin(a.slot.rotationY), z: Math.cos(a.slot.rotationY) };
      const dx = b.pool.center.x - a.pool.center.x;
      const dz = b.pool.center.z - a.pool.center.z;
      if (Math.abs(dx * out.x + dz * out.z) > 0.01) return;
      assert.ok(Math.hypot(dx, dz) >= (a.pool.width + b.pool.width) / 2 - EPS, `room ${index}`);
    }));
  }
});

test("the shadow is slightly larger than the frame, dropped 2-3 cm, 0.01 m off the wall", () => {
  assert.ok(SHADOW.drop >= 0.02 && SHADOW.drop <= 0.03);
  assert.equal(SHADOW.wallOffset, 0.01);
  assert.equal(SHADOW.opacity, 0.25);
  for (const { layout, label } of REAL_LAYOUTS) {
    const rect = shadowRect(layout);
    assert.ok(rect.width > layout.outerWidth && rect.width < layout.outerWidth + 0.35, label);
    assert.ok(rect.height > layout.outerHeight && rect.height < layout.outerHeight + 0.35, label);
    assert.ok(Math.abs(rect.centerY - (layout.centerY - SHADOW.drop)) < EPS, label);
    assert.ok(rect.centerY - rect.height / 2 > 0.8, `${label} stays above the chair rail`);
  }
});
