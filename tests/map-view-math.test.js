// SPEC-07 AC1: overview framing, room entry poses and the vertical-first camera path.
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  ceilingOpacity,
  EYE_HEIGHT,
  flightPath,
  lerpView,
  overviewPose,
  roomEntryPose,
} from "../scripts/gallery/core/map-view-math.js";
import { CEILING_HEIGHT, COLLISION_PADDING, DOORWAYS, roomIndexAt, ROOMS, spawnPoint } from "../scripts/gallery/core/floor-plan.js";

const FOV = 70;
const ASPECTS = [0.6, 1, 4 / 3, 16 / 9, 21 / 9];
const VISITOR_RADIUS = 0.35;
const STEPS = 400;
const EPSILON = 1e-9;
const LOOKING_DOWN = -Math.PI / 2;

const close = (actual, expected, message) =>
  assert.ok(Math.abs(actual - expected) < EPSILON, `${message ?? ""} expected ${expected}, got ${actual}`);
const previousRoom = (index) => (index + ROOMS.length - 1) % ROOMS.length;
const forward = (yaw) => ({ x: -Math.sin(yaw), z: -Math.cos(yaw) });

function overviewView() {
  return { position: overviewPose(ROOMS, FOV, 16 / 9).position, yaw: 0, pitch: LOOKING_DOWN };
}
function entryView(index) {
  return { ...roomEntryPose(index, previousRoom(index)), pitch: 0 };
}
function standing(x, z, yaw = 0) {
  return { position: { x, y: EYE_HEIGHT, z }, yaw, pitch: 0 };
}
/** Places a visitor can stand, including right next to walls. */
function standingViews() {
  const spawn = spawnPoint();
  const nearWalls = ROOMS.flatMap((room) => [
    standing(room.minX + 0.5, room.minZ + 0.5, 2),
    standing(room.maxX - 0.5, room.maxZ - 0.5, -2),
    standing(room.center.x, room.center.z, 3),
  ]);
  return [standing(spawn.x, spawn.z, spawn.yaw), ...nearWalls];
}
function sample(path) {
  return Array.from({ length: STEPS + 1 }, (_, i) => lerpView(path, i / STEPS));
}
const sameSpot = (a, b) => a.x === b.x && a.z === b.z;

test("overviewPose is above the plan center, looking straight down", () => {
  const { position, lookAt } = overviewPose(ROOMS, FOV, 16 / 9);
  close(position.x, 0);
  close(position.z, 0);
  close(lookAt.x, position.x);
  close(lookAt.z, position.z);
  assert.ok(lookAt.y < position.y);
});

test("overviewPose keeps every room corner, floor and wall top, inside the view", () => {
  for (const aspect of ASPECTS) {
    const { position } = overviewPose(ROOMS, FOV, aspect);
    const tan = Math.tan((FOV * Math.PI) / 360);
    for (const room of ROOMS) {
      for (const x of [room.minX, room.maxX]) {
        for (const z of [room.minZ, room.maxZ]) {
          for (const y of [0, CEILING_HEIGHT]) {
            const depth = position.y - y;
            assert.ok(depth > 0);
            assert.ok(Math.abs(x - position.x) < depth * tan * aspect, `x outside at aspect ${aspect}`);
            assert.ok(Math.abs(z - position.z) < depth * tan, `z outside at aspect ${aspect}`);
          }
        }
      }
    }
  }
});

test("overviewPose centers on the rooms it is given", () => {
  const { position } = overviewPose([{ minX: 10, maxX: 20, minZ: -8, maxZ: -2 }], FOV, 1);
  close(position.x, 15);
  close(position.z, -5);
});

test("roomEntryPose is inside the right room, at eye height, clear of the walls", () => {
  for (const { index, minX, maxX, minZ, maxZ } of ROOMS) {
    const { position } = roomEntryPose(index, previousRoom(index));
    assert.equal(roomIndexAt(position.x, position.z), index);
    assert.equal(position.y, EYE_HEIGHT);
    const clearance = Math.min(position.x - minX, maxX - position.x, position.z - minZ, maxZ - position.z);
    assert.ok(clearance > VISITOR_RADIUS + COLLISION_PADDING);
  }
});

test("roomEntryPose faces straight away from the doorway it enters by", () => {
  for (const { index } of ROOMS) {
    const from = previousRoom(index);
    const { position, yaw } = roomEntryPose(index, from);
    const door = DOORWAYS.find(({ rooms }) => rooms.includes(index) && rooms.includes(from));
    const inward = { x: position.x - door.center.x, z: position.z - door.center.z };
    const distance = Math.hypot(inward.x, inward.z);
    const facing = forward(yaw);
    close((inward.x * facing.x + inward.z * facing.z) / distance, 1, `room ${index}`);
  }
});

test("roomEntryPose works for a doorway walked backwards", () => {
  const { position, yaw } = roomEntryPose(0, 1);
  assert.equal(roomIndexAt(position.x, position.z), 0);
  close(forward(yaw).x, -1);
});

test("roomEntryPose rejects rooms that share no doorway", () => {
  assert.throws(() => roomEntryPose(1, 4), RangeError);
  assert.throws(() => roomEntryPose(0, 0), RangeError);
  assert.throws(() => roomEntryPose(6, 5), RangeError);
});

test("no flight goes below the ceiling except straight above its start and end", () => {
  const overview = overviewView();
  const flights = [
    ...standingViews().flatMap((view) => [[view, overview], [overview, view]]),
    ...ROOMS.map(({ index }) => [overview, entryView(index)]),
    [standing(-20, -13), standing(20, 13)],
  ];
  for (const [from, to] of flights) {
    for (const { position } of sample(flightPath(from, to))) {
      if (sameSpot(position, from.position) || sameSpot(position, to.position)) continue;
      assert.ok(position.y > CEILING_HEIGHT, `(${position.x}, ${position.y}, ${position.z}) is below the ceiling`);
    }
  }
});

test("a flight starts and ends exactly at its two views", () => {
  const from = standing(-20, -8, spawnPoint().yaw);
  const to = overviewView();
  for (const [a, b] of [[from, to], [to, from]]) {
    const path = flightPath(a, b);
    assert.deepEqual(lerpView(path, 0), a);
    assert.deepEqual(lerpView(path, 1), b);
    assert.deepEqual(lerpView(path, 7), b);
    assert.deepEqual(lerpView(path, NaN), a);
  }
});

test("closing retraces the opening path", () => {
  const from = standing(-20, -13);
  const to = overviewView();
  const opening = sample(flightPath(from, to));
  const closing = sample(flightPath(to, from)).reverse();
  opening.forEach(({ position }, i) => {
    for (const axis of ["x", "y", "z"]) {
      assert.ok(Math.abs(position[axis] - closing[i].position[axis]) < 1e-6);
    }
  });
});

test("turning back during the first rise goes straight down, without rising again", () => {
  const start = standing(-20, -13);
  const halfway = { ...start, position: { ...start.position, y: 3 } };
  for (const { position } of sample(flightPath(halfway, start))) {
    assert.ok(sameSpot(position, start.position));
    assert.ok(position.y <= 3);
  }
});

test("a flight moves without jumps in position, yaw or pitch", () => {
  const views = sample(flightPath(standing(-20, -13, Math.PI), overviewView()));
  for (let i = 1; i < views.length; i++) {
    const [a, b] = [views[i - 1], views[i]];
    const moved = Math.hypot(b.position.x - a.position.x, b.position.y - a.position.y, b.position.z - a.position.z);
    assert.ok(moved < 0.3);
    assert.ok(Math.abs(b.yaw - a.yaw) < 0.05);
    assert.ok(Math.abs(b.pitch - a.pitch) < 0.05);
  }
});

test("a flight turns the short way round", () => {
  const path = flightPath(standing(0, -8, 3), { ...standing(0, -8, -3), position: { x: 5, y: 20, z: 0 } });
  const yaws = sample(path).slice(0, -1).map(({ yaw }) => yaw);
  assert.ok(Math.max(...yaws) - Math.min(...yaws) < 0.3);
});

test("a flight does not mutate its inputs and allows a zero-length path", () => {
  const view = standing(1, -8, 0.5);
  const copy = structuredClone(view);
  assert.deepEqual(lerpView(flightPath(view, view), 0.5), copy);
  assert.deepEqual(view, copy);
});

test("ceilingOpacity: solid at eye height, gone once the camera reaches the ceiling", () => {
  assert.equal(ceilingOpacity(EYE_HEIGHT), 1);
  assert.equal(ceilingOpacity(0), 1);
  assert.equal(ceilingOpacity(CEILING_HEIGHT), 0);
  assert.equal(ceilingOpacity(30), 0);
  const middle = ceilingOpacity((EYE_HEIGHT + CEILING_HEIGHT) / 2);
  close(middle, 0.5);
});
