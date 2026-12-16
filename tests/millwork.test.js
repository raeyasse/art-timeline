import { test } from "node:test";
import assert from "node:assert/strict";
import {
  CEILING_HEIGHT, DOOR_HEIGHT, DOOR_WIDTH, DOORWAYS, hangingSlots, ROOMS, wallFaces, WALL_THICKNESS,
} from "../scripts/gallery/core/floor-plan.js";
import {
  bandStops, casingPieces, CASING_WIDTH, CONTACT_LIGHT, doorLinings, mitered, PANEL_BOTTOM, PANEL_TOP,
  overdoorPieces, panelQuads, profileLight, PROFILES, thresholds, trimRuns, wainscotPanels, wallBands, wallCores,
} from "../scripts/gallery/core/millwork.js";

const EPSILON = 1e-9;
const ROOM_INDEXES = ROOMS.map(({ index }) => index);
const PROFILE_BOUNDS = {
  baseboard: { bottom: 0, top: 0.16, depth: 0.02 },
  chairRail: { bottom: 0.72, top: 0.78, depth: 0.03 },
  architrave: { bottom: 3.55, top: 3.67, depth: 0.04 },
  crown: { bottom: 4.3, top: 4.5, depth: 0.12 },
  casing: { bottom: 0, top: 0.18, depth: 0.035 },
  overdoor: { bottom: 3.175, top: 3.4, depth: 0.07 },
};

const near = (actual, expected, message) =>
  assert.ok(Math.abs(actual - expected) < 1e-6, `${message ?? "value"}: ${actual} ≠ ${expected}`);
const sum = (values) => values.reduce((total, value) => total + value, 0);
const cross = (a, b) => ({ x: a.y * b.z - a.z * b.y, y: a.z * b.x - a.x * b.z, z: a.x * b.y - a.y * b.x });
const along = (piece, distance) => ({
  x: piece.origin.x + piece.along.x * distance,
  y: piece.origin.y + piece.along.y * distance,
  z: piece.origin.z + piece.along.z * distance,
});
const perimeter = ({ minX, maxX, minZ, maxZ }) => 2 * (maxX - minX + maxZ - minZ) - 4 * WALL_THICKNESS;
const doorsOf = (roomIndex) => DOORWAYS.filter(({ rooms }) => rooms.includes(roomIndex));

function signedArea(points) {
  return sum(points.map((p, k) => {
    const q = points[(k + 1) % points.length];
    return (p.x * q.y - q.x * p.y) / 2;
  }));
}

/** True if segments ab and cd cross at an interior point of both. */
function segmentsCross(a, b, c, d) {
  const side = (p, q, r) => Math.sign((q.x - p.x) * (r.y - p.y) - (q.y - p.y) * (r.x - p.x));
  return side(a, b, c) * side(a, b, d) < 0 && side(c, d, a) * side(c, d, b) < 0;
}

function assertRightHanded(piece) {
  const expected = cross(piece.out, piece.across);
  for (const axis of ["x", "y", "z"]) near(piece.along[axis], expected[axis], `along.${axis}`);
}

test("profiles have the heights and depths of the spec", () => {
  assert.deepEqual(Object.keys(PROFILES).sort(), Object.keys(PROFILE_BOUNDS).sort());
  for (const [name, { bottom, top, depth }] of Object.entries(PROFILE_BOUNDS)) {
    const xs = PROFILES[name].map(({ x }) => x);
    const ys = PROFILES[name].map(({ y }) => y);
    near(Math.min(...xs), 0, `${name} back`);
    near(Math.max(...xs), depth, `${name} depth`);
    near(Math.min(...ys), bottom, `${name} bottom`);
    near(Math.max(...ys), top, `${name} top`);
  }
});

test("profiles are simple closed outlines, counter-clockwise, without repeated points", () => {
  for (const [name, points] of Object.entries(PROFILES)) {
    assert.ok(points.length >= 4, name);
    assert.ok(signedArea(points) > 0, `${name} is counter-clockwise`);
    points.forEach((a, i) => {
      const b = points[(i + 1) % points.length];
      assert.ok(Math.hypot(a.x - b.x, a.y - b.y) > 1e-5, `${name} repeats point ${i}`);
      for (let j = i + 1; j < points.length; j++) {
        assert.ok(!segmentsCross(a, b, points[j], points[(j + 1) % points.length]), `${name} crosses itself`);
      }
    });
  }
});

test("paintings stay clear of the chair rail and the architrave", () => {
  for (const index of ROOM_INDEXES) {
    for (const { y, maxHeight } of hangingSlots(index)) {
      assert.ok(y - maxHeight / 2 > PROFILE_BOUNDS.chairRail.top);
      assert.ok(y + maxHeight / 2 < PROFILE_BOUNDS.architrave.bottom);
    }
  }
});

test("trim runs are right-handed, lie on the room's wall faces and point into the room", () => {
  for (const index of ROOM_INDEXES) {
    const { minX, maxX, minZ, maxZ, center } = ROOMS[index];
    const { low, high } = trimRuns(index);
    for (const run of [...low, ...high]) {
      assertRightHanded(run);
      for (const p of [along(run, 0), along(run, run.length)]) {
        assert.ok(p.x > minX && p.x < maxX && p.z > minZ && p.z < maxZ);
      }
      const inward = (center.x - run.origin.x) * run.out.x + (center.z - run.origin.z) * run.out.z;
      assert.ok(inward > 0);
    }
  }
});

test("high trim runs cover the whole perimeter, across doorways too", () => {
  for (const index of ROOM_INDEXES) {
    near(sum(trimRuns(index).high.map(({ length }) => length)), perimeter(ROOMS[index]), `room ${index}`);
  }
});

test("low trim runs stop just under the casings", () => {
  for (const index of ROOM_INDEXES) {
    const { low } = trimRuns(index);
    assert.equal(low.length, wallFaces(index).length);
    for (const door of doorsOf(index)) {
      const onWall = low.filter(({ origin }) => {
        const across = door.axis === "x" ? "z" : "x";
        return Math.abs(origin[across] - door.center[across]) < WALL_THICKNESS;
      });
      const distances = onWall.flatMap((run) => [along(run, 0), along(run, run.length)])
        .map((p) => Math.abs(p[door.axis] - door.center[door.axis]) - DOOR_WIDTH / 2)
        .sort((a, b) => a - b);
      for (const distance of distances.slice(0, 2)) {
        assert.ok(distance < CASING_WIDTH && distance > CASING_WIDTH - 0.03, `room ${index}: ${distance}`);
      }
    }
  }
});

test("wall bands tile every wall from floor to ceiling, minus the doorways", () => {
  for (const index of ROOM_INDEXES) {
    const bands = wallBands(index);
    const area = sum(bands.map(({ run, bottom, top }) => run.length * (top - bottom)));
    const doors = doorsOf(index).length * DOOR_WIDTH * DOOR_HEIGHT;
    near(area, perimeter(ROOMS[index]) * CEILING_HEIGHT - doors, `room ${index}`);
    assert.deepEqual(new Set(bands.map(({ finish }) => finish)), new Set(["wainscot", "paint", "frieze"]));
  }
});

test("wall bands change finish behind the chair rail and the architrave", () => {
  for (const { finish, bottom, top } of wallBands(0)) {
    if (finish === "wainscot") assert.ok(bottom === 0 && top > 0.72 && top < 0.78);
    if (finish === "paint") assert.ok(top > 3.55 && top < 3.67);
    if (finish === "frieze") assert.ok(bottom > 3.55 && bottom < 3.67 && top === CEILING_HEIGHT);
  }
});

test("wainscot panels are about 1.1 m wide, evenly spaced and between baseboard and chair rail", () => {
  assert.ok(PANEL_BOTTOM > 0.16 && PANEL_TOP < 0.72 && PANEL_TOP > PANEL_BOTTOM);
  for (const index of ROOM_INDEXES) {
    const { low } = trimRuns(index);
    const panels = wainscotPanels(index);
    assert.ok(panels.length >= low.length);
    for (const run of low) {
      const offsets = panels
        .filter(({ origin, out }) => out.x === run.out.x && out.z === run.out.z
          && Math.abs((origin.x - run.origin.x) * run.out.x + (origin.z - run.origin.z) * run.out.z) < EPSILON)
        .map((panel) => ({
          width: panel.width,
          at: (panel.origin.x - run.origin.x) * run.along.x + (panel.origin.z - run.origin.z) * run.along.z,
        }))
        .filter(({ at }) => at > 0 && at < run.length)
        .sort((a, b) => a.at - b.at);
      assert.ok(offsets.length > 0);
      const edges = [0, ...offsets.flatMap(({ at, width }) => [at - width / 2, at + width / 2]), run.length];
      const gaps = edges.filter((_, k) => k % 2 === 1).map((edge, k) => edge - edges[2 * k]);
      for (const { width } of offsets) assert.ok(width > 0.95 && width < 1.25, `width ${width}`);
      assert.ok(gaps.every((gap) => gap > 0.05));
      assert.ok(Math.max(...gaps) - Math.min(...gaps) < 0.03, `gaps ${gaps}`);
    }
  }
});

/** Light on a band at height y, interpolated between its stops as the GPU does. */
function lightAt(stops, y) {
  const k = stops.findIndex((stop) => stop.y >= y);
  if (k <= 0) return stops[0].light;
  const [a, b] = [stops[k - 1], stops[k]];
  return a.light + ((b.light - a.light) * (y - a.y)) / (b.y - a.y);
}

test("band stops cover the band in rising order with light between 0 and 1", () => {
  for (const { finish, bottom, top } of ROOM_INDEXES.flatMap(wallBands)) {
    const stops = bandStops(finish, bottom, top);
    assert.equal(stops[0].y, bottom);
    assert.equal(stops.at(-1).y, top);
    stops.forEach(({ y, light }, k) => {
      assert.ok(light >= 0 && light <= 1, `${finish} light ${light}`);
      if (k > 0) assert.ok(y > stops[k - 1].y, `${finish} stop ${k}`);
    });
  }
});

test("walls are darkest where they meet a molding and fully lit away from it", () => {
  const wainscot = bandStops("wainscot", 0, 0.75);
  const paint = bandStops("paint", 0.75, 3.61);
  const frieze = bandStops("frieze", 3.61, CEILING_HEIGHT);
  near(lightAt(wainscot, 0.16), CONTACT_LIGHT, "above the baseboard");
  near(lightAt(wainscot, 0.72), CONTACT_LIGHT, "under the chair rail");
  near(lightAt(paint, 3.55), CONTACT_LIGHT, "under the architrave");
  near(lightAt(frieze, 4.3), CONTACT_LIGHT, "under the crown");
  near(lightAt(wainscot, 0.44), 1, "middle of the wainscot");
  near(lightAt(paint, 2), 1, "middle of the wall");
  near(lightAt(frieze, 3.9), 1, "middle of the frieze");
  assert.ok(lightAt(paint, 3.5) < lightAt(paint, 3.4), "fades downward");
});

test("profile light is darkest in inner corners and full on open faces", () => {
  for (const [name, points] of Object.entries(PROFILES)) {
    const light = profileLight(points);
    assert.equal(light.length, points.length);
    assert.ok(light.every((value) => value >= 0 && value <= 1), name);
    assert.ok(Math.max(...light) > 0.95, `${name} has a lit face`);
  }
  const step = [[0, 0], [0.04, 0], [0.04, 0.1], [0.02, 0.1], [0.02, 0.3], [0, 0.3]].map(([x, y]) => ({ x, y }));
  const light = profileLight(step);
  assert.ok(light[3] < 0.7, `inner corner ${light[3]}`);
  assert.ok(light[2] > 0.95, `outer corner ${light[2]}`);
});

test("a wainscot panel is a raised molding around a darker-edged sunken field", () => {
  const quads = panelQuads();
  const corners = (finish) => quads.filter((quad) => quad.finish === finish).flatMap((quad) => quad.corners);
  assert.deepEqual(new Set(quads.map(({ finish }) => finish)), new Set(["trim", "panel"]));
  for (const { x, y, z, light } of quads.flatMap((quad) => quad.corners)) {
    assert.ok(Math.abs(x) <= 0.5 && y >= PANEL_BOTTOM && y <= PANEL_TOP && z >= 0 && z < 0.03);
    assert.ok(light >= 0 && light <= 1);
  }
  const field = corners("panel");
  assert.ok(Math.max(...field.map(({ z }) => z)) < Math.max(...corners("trim").map(({ z }) => z)));
  const middle = (PANEL_BOTTOM + PANEL_TOP) / 2;
  const darkest = (points) => Math.min(...points.map(({ light }) => light));
  assert.ok(darkest(field.filter(({ y }) => y > middle)) < darkest(field.filter(({ y }) => y < middle)));
  assert.equal(Math.max(...field.map(({ light }) => light)), 1);
});

test("panel quads face the room and cover the whole panel", () => {
  const areas = panelQuads().map(({ corners }) => signedArea(corners));
  assert.ok(areas.every((area) => area > 0));
  near(sum(areas), PANEL_TOP - PANEL_BOTTOM, "area");
});

test("each doorway side has a casing of two jambs and a head around the opening", () => {
  for (const index of ROOM_INDEXES) {
    const pieces = casingPieces(index);
    assert.equal(pieces.length, 3 * doorsOf(index).length);
    for (const piece of pieces) {
      assertRightHanded(piece);
      assert.equal(piece.miterStart || piece.miterEnd, true);
    }
    const heads = pieces.filter(({ miterStart, miterEnd }) => miterStart && miterEnd);
    assert.equal(heads.length, doorsOf(index).length);
    for (const head of heads) {
      near(head.length, DOOR_WIDTH);
      near(head.origin.y, DOOR_HEIGHT);
      assert.equal(head.across.y, 1);
    }
    for (const jamb of pieces.filter((piece) => !heads.includes(piece))) {
      near(jamb.length, DOOR_HEIGHT);
      const mitered = along(jamb, jamb.miterStart ? 0 : jamb.length);
      const foot = along(jamb, jamb.miterStart ? jamb.length : 0);
      near(mitered.y, DOOR_HEIGHT);
      near(foot.y, 0);
      const door = doorsOf(index).find(({ center }) =>
        Math.hypot(center.x - foot.x, center.z - foot.z) < DOOR_WIDTH);
      const outward = (foot.x - door.center.x) * jamb.across.x + (foot.z - door.center.z) * jamb.across.z;
      near(outward, DOOR_WIDTH / 2, "jamb extends away from the opening");
    }
  }
});

test("mitered moves only mitered ends, by the distance across the profile", () => {
  const piece = { length: 2, miterStart: true, miterEnd: true };
  assert.equal(mitered(piece, 0, 0.1), -0.1);
  assert.equal(mitered(piece, 2, 0.1), 2.1);
  assert.equal(mitered({ length: 2, miterStart: false, miterEnd: false }, 2, 0.1), 2);
  assert.equal(mitered({ length: 2, miterStart: false, miterEnd: true }, 0, 0.1), 0);
});

test("door linings sit in the wall, flush with the opening", () => {
  const boxes = doorLinings();
  assert.equal(boxes.length, 3 * DOORWAYS.length);
  DOORWAYS.forEach((door, d) => {
    const [a, b, head] = boxes.slice(3 * d, 3 * d + 3);
    for (const side of [a, b]) {
      const distance = Math.abs(side.center[door.axis] - door.center[door.axis]);
      near(distance - side.size[door.axis] / 2, DOOR_WIDTH / 2);
    }
    near(head.center.y - head.size.y / 2, DOOR_HEIGHT);
  });
});

test("wall cores stay behind the wall faces and out of the doorways", () => {
  for (const { center, size } of wallCores()) {
    assert.ok(Math.min(size.x, size.z) < WALL_THICKNESS);
    assert.ok(center.y + size.y / 2 <= CEILING_HEIGHT);
    for (const door of DOORWAYS) {
      const overlapX = Math.abs(center.x - door.center.x) < size.x / 2 - EPSILON + (door.axis === "x" ? DOOR_WIDTH / 2 : 0);
      const overlapZ = Math.abs(center.z - door.center.z) < size.z / 2 - EPSILON + (door.axis === "z" ? DOOR_WIDTH / 2 : 0);
      if (overlapX && overlapZ) assert.ok(center.y - size.y / 2 > DOOR_HEIGHT);
    }
  }
});

test("each doorway has one thin threshold slab across the wall", () => {
  const slabs = thresholds();
  assert.equal(slabs.length, DOORWAYS.length);
  slabs.forEach(({ center, size }, d) => {
    const door = DOORWAYS[d];
    const depthAxis = door.axis === "x" ? "z" : "x";
    near(size[door.axis], DOOR_WIDTH);
    assert.ok(size[depthAxis] >= WALL_THICKNESS);
    const top = center.y + size.y / 2;
    assert.ok(top > 0 && top <= 0.02);
    near(center.x, door.center.x);
    near(center.z, door.center.z);
  });
});

test("the overdoor cornice starts inside the casing and ends below the architrave", () => {
  const ys = PROFILES.overdoor.map(({ y }) => y);
  const casingTop = DOOR_HEIGHT + CASING_WIDTH;
  assert.ok(Math.min(...ys) < casingTop && Math.min(...ys) > casingTop - 0.02);
  assert.ok(Math.max(...ys) < PROFILE_BOUNDS.architrave.bottom);
  const board = Math.max(...PROFILES.overdoor.filter(({ y }) => y < casingTop).map(({ x }) => x));
  assert.ok(board < PROFILE_BOUNDS.casing.depth, "the casing covers the joint");
});

/** World position of a profile point at a piece's start or end, after mitering. */
function sweptPoint(piece, { x, y }, atEnd) {
  const distance = mitered(piece, atEnd ? piece.length : 0, piece.miterBy === "x" ? x : y);
  const at = along(piece, distance);
  return {
    x: at.x + piece.out.x * x + piece.across.x * y,
    y: at.y + piece.out.y * x + piece.across.y * y,
    z: at.z + piece.out.z * x + piece.across.z * y,
  };
}

test("each doorway side has an overdoor cornice, wider than the casing and returned to the wall", () => {
  const casingHalf = DOOR_WIDTH / 2 + CASING_WIDTH;
  for (const index of ROOM_INDEXES) {
    const doors = doorsOf(index);
    const pieces = overdoorPieces(index);
    assert.equal(pieces.length, 3 * doors.length);
    pieces.forEach(assertRightHanded);
    doors.forEach((door, d) => {
      const [front, startReturn, endReturn] = pieces.slice(3 * d, 3 * d + 3);
      const across = door.axis === "x" ? "z" : "x";
      const fromDoor = (p) => Math.abs(p[door.axis] - door.center[door.axis]);
      const toRoom = Math.sign(ROOMS[index].center[across] - door.center[across]);
      const fromWall = (p) => (p[across] - door.center[across]) * toRoom - WALL_THICKNESS / 2;
      for (const profilePoint of PROFILES.overdoor) {
        const corners = [sweptPoint(front, profilePoint, false), sweptPoint(front, profilePoint, true)];
        near(fromWall(corners[0]), profilePoint.x, "projection");
        near(fromDoor(corners[0]), fromDoor(corners[1]), "centred");
        for (const [corner, joined] of [
          [corners[0], sweptPoint(startReturn, profilePoint, true)],
          [corners[1], sweptPoint(endReturn, profilePoint, false)],
        ]) {
          for (const axis of ["x", "y", "z"]) near(joined[axis], corner[axis], "corner joint");
        }
        assert.ok(fromWall(sweptPoint(startReturn, profilePoint, false)) < 0, "return starts in the wall");
        assert.ok(fromWall(sweptPoint(endReturn, profilePoint, true)) < 0, "return ends in the wall");
      }
      const widest = Math.max(...PROFILES.overdoor.map((p) => fromDoor(sweptPoint(front, p, true))));
      assert.ok(widest > casingHalf + 0.03 && widest < casingHalf + 0.08, `half width ${widest}`);
    });
  }
});

test("room functions reject unknown rooms", () => {
  for (const fn of [trimRuns, wallBands, wainscotPanels, casingPieces, overdoorPieces]) {
    assert.throws(() => fn(6), RangeError);
  }
});
