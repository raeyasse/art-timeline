import { test } from "node:test";
import assert from "node:assert/strict";
import { CEILING_HEIGHT, DOOR_WIDTH, DOORWAYS, ROOMS, wallFaces, WALL_THICKNESS } from "../scripts/gallery/core/floor-plan.js";
import { furniturePlacements } from "../scripts/gallery/core/furniture.js";
import { CASING_WIDTH, PROFILES } from "../scripts/gallery/core/millwork.js";
import {
  floorLayouts, floorUv, INSCRIPTION, inscriptionCapHeight, inscriptionLines, inscriptionRects,
  PLANK_TILE, plankBoards, PLANKS, VERSAILLES, VERSAILLES_TILE, versaillesPieces,
} from "../scripts/gallery/core/floors.js";

const near = (actual, expected, message) =>
  assert.ok(Math.abs(actual - expected) < 1e-6, `${message ?? "value"}: ${actual} ≠ ${expected}`);
const sum = (values) => values.reduce((total, value) => total + value, 0);
const fraction = (value) => value - Math.floor(value);

function signedArea(points) {
  return sum(points.map((p, k) => {
    const q = points[(k + 1) % points.length];
    return (p.x * q.y - q.x * p.y) / 2;
  }));
}

/** True if a point lies strictly inside a convex, counter-clockwise polygon. */
function contains(points, { x, y }) {
  return points.every((a, k) => {
    const b = points[(k + 1) % points.length];
    return (b.x - a.x) * (y - a.y) - (b.y - a.y) * (x - a.x) > 0;
  });
}

test("large rooms get Versailles panels, small rooms planks", () => {
  assert.deepEqual(floorLayouts().map(({ roomIndex }) => roomIndex), [0, 1, 2, 3, 4, 5]);
  assert.deepEqual(
    floorLayouts().map(({ pattern }) => pattern),
    [PLANKS, VERSAILLES, PLANKS, VERSAILLES, PLANKS, VERSAILLES],
  );
  for (const { roomIndex } of furniturePlacements()) {
    assert.equal(floorLayouts()[roomIndex].pattern, VERSAILLES, `furnished room ${roomIndex}`);
  }
});

test("planks run along each room's longer side", () => {
  for (const { roomIndex, pattern, axis } of floorLayouts()) {
    const { minX, maxX, minZ, maxZ } = ROOMS[roomIndex];
    if (pattern === PLANKS) assert.equal(axis, maxX - minX > maxZ - minZ ? "x" : "z", `room ${roomIndex}`);
  }
});

test("plank UVs follow the board direction at true size", () => {
  for (const layout of floorLayouts().filter(({ pattern }) => pattern === PLANKS)) {
    const { x, z } = ROOMS[layout.roomIndex].center;
    const from = floorUv(layout, x, z);
    const along = layout.axis === "x" ? floorUv(layout, x + 1, z) : floorUv(layout, x, z + 1);
    const across = layout.axis === "x" ? floorUv(layout, x, z + 1) : floorUv(layout, x + 1, z);
    near(Math.abs(along.u - from.u), 1 / PLANK_TILE.length, "along");
    near(along.v, from.v);
    near(Math.abs(across.v - from.v), 1 / PLANK_TILE.width, "across");
    near(across.u, from.u);
  }
});

test("a Versailles panel is centred on each large room", () => {
  const { period, panel, size } = VERSAILLES_TILE;
  for (const layout of floorLayouts().filter(({ pattern }) => pattern === VERSAILLES)) {
    const { x, z } = ROOMS[layout.roomIndex].center;
    const { u, v } = floorUv(layout, x, z);
    for (const share of [u, v]) {
      near(fraction((share * size) / period) * period, period - panel / 2, `room ${layout.roomIndex}`);
    }
    near(floorUv(layout, x + size, z).u - u, 1);
    near(floorUv(layout, x, z + size).v - v, 1);
  }
});

test("Versailles panels are 1.0-1.1 m and a whole number fits the tile", () => {
  const { period, panel, panels, size } = VERSAILLES_TILE;
  assert.ok(panel >= 1 && panel <= 1.1 && period > panel);
  assert.ok(Number.isInteger(panels));
  near(size, panels * period);
});

test("Versailles pieces cover one period exactly once", () => {
  const { period } = VERSAILLES_TILE;
  const pieces = versaillesPieces();
  for (const { points } of pieces) {
    assert.ok(signedArea(points) > 1e-6);
    for (const { x, y } of points) {
      assert.ok(x > -1e-9 && x < period + 1e-9 && y > -1e-9 && y < period + 1e-9);
    }
  }
  near(sum(pieces.map(({ points }) => signedArea(points))), period ** 2, "area");
  const steps = 97;
  for (let i = 0; i < steps; i++) {
    for (let j = 0; j < steps; j++) {
      const at = { x: ((i + 0.5137) / steps) * period, y: ((j + 0.4719) / steps) * period };
      assert.equal(pieces.filter(({ points }) => contains(points, at)).length, 1, `${at.x}, ${at.y}`);
    }
  }
});

test("Versailles lattice is diagonal, woven and inside a straight frame", () => {
  const { period, panel } = VERSAILLES_TILE;
  const pieces = versaillesPieces();
  const isDiagonal = ({ angle }) => Math.abs(Math.abs(Math.sin(2 * angle)) - 1) < 1e-9;
  const diagonal = pieces.filter(isDiagonal);
  assert.ok(diagonal.length >= 16 && pieces.length - diagonal.length >= 7);
  for (const { points } of diagonal) {
    for (const { x, y } of points) assert.ok(Math.min(x, y) > period - panel + 0.05 && Math.max(x, y) < period - 0.05);
  }
  const center = period - panel / 2;
  const middle = pieces.find(({ points }) => contains(points, { x: center + 0.001, y: center + 0.0005 }));
  assert.ok(isDiagonal(middle), "straps cross in the centre");
  const directions = new Set(diagonal.map(({ angle }) => Math.sign(Math.sin(2 * angle))));
  assert.equal(directions.size, 2);
});

/** Distance between two joints on a tile that repeats. */
function wrapped(a, b) {
  const distance = Math.abs(a - b) % PLANK_TILE.length;
  return Math.min(distance, PLANK_TILE.length - distance);
}

const plankRows = () => {
  const boards = plankBoards();
  return Array.from({ length: PLANK_TILE.rows }, (_, row) => boards.filter((board) => board.row === row));
};

test("planks are about 14 cm wide, long, varied, and fill every row", () => {
  near(PLANK_TILE.width / PLANK_TILE.rows, 0.14);
  for (const row of plankRows()) {
    near(sum(row.map(({ length }) => length)), PLANK_TILE.length, "row length");
    row.forEach(({ start, length }, k) => {
      assert.ok(start >= 0 && start < PLANK_TILE.length);
      assert.ok(length >= 0.9 - 1e-9 && length <= 2.2 + 1e-9, `length ${length}`);
      near(wrapped(start + length, row[(k + 1) % row.length].start), 0, "boards touch");
    });
  }
  assert.ok(new Set(plankBoards().map(({ length }) => length.toFixed(2))).size > 30);
});

test("plank joints never line up on neighbouring rows, also across the tile edge", () => {
  const rows = plankRows();
  rows.forEach((row, k) => {
    for (const [step, gap] of [[1, 0.3], [2, 0.15]]) {
      for (const { start } of row) {
        for (const other of rows[(k + step) % rows.length]) {
          assert.ok(wrapped(start, other.start) >= gap - 1e-9, `rows ${k} and +${step}`);
        }
      }
    }
  });
});

test("the plank layout is the same on every call", () => {
  assert.deepEqual(plankBoards(), plankBoards());
});

test("each doorway has an inscription on both faces naming the room it leads to", () => {
  const rects = inscriptionRects();
  assert.equal(rects.length, 2 * DOORWAYS.length);
  DOORWAYS.forEach((door, d) => {
    const pair = rects.slice(2 * d, 2 * d + 2);
    const across = door.axis === "x" ? "z" : "x";
    for (const { center, roomIndex, rotationY } of pair) {
      assert.equal(roomIndex, door.rooms[1]);
      near(center[door.axis], door.center[door.axis], "centred on the doorway");
      const out = center[across] - door.center[across];
      assert.ok(Math.abs(out) > WALL_THICKNESS / 2 && Math.abs(out) < WALL_THICKNESS / 2 + 0.04);
      near(across === "x" ? Math.sin(rotationY) : Math.cos(rotationY), Math.sign(out), "faces the room");
    }
    near(pair[0].center[across] + pair[1].center[across], 2 * door.center[across], "one per face");
  });
});

test("inscriptions lie inside the frieze band and clear of the corners", () => {
  const bandBottom = Math.max(...PROFILES.architrave.map(({ y }) => y));
  const bandTop = Math.min(...PROFILES.crown.map(({ y }) => y));
  assert.ok(bandTop < CEILING_HEIGHT);
  for (const { center } of inscriptionRects()) {
    assert.ok(center.y - INSCRIPTION.height / 2 > bandBottom);
    assert.ok(center.y + INSCRIPTION.height / 2 < bandTop);
  }
  for (const door of DOORWAYS) {
    for (const roomIndex of door.rooms) {
      const ends = wallFaces(roomIndex).flatMap(({ start, end }) => [start[door.axis], end[door.axis]]);
      const reach = Math.min(...[Math.min(...ends), Math.max(...ends)].map((end) => Math.abs(end - door.center[door.axis])));
      assert.ok(reach > INSCRIPTION.width / 2 + 0.5);
    }
  }
});

test("the longest name fits: 18 cm letters, scaled down evenly if a font runs wider", () => {
  assert.ok(INSCRIPTION.textWidth <= 3.4 && INSCRIPTION.textWidth < INSCRIPTION.width);
  assert.ok(INSCRIPTION.textWidth > DOOR_WIDTH + 2 * CASING_WIDTH);
  // "EARLY RENAISSANCE" in Cormorant Garamond 600 with 0.1 em spacing: 11.64 em wide, capitals 0.625 em.
  const cormorant = 11.64 / 0.625;
  near(inscriptionCapHeight(cormorant), 0.18);
  for (const widthPerCap of [5, cormorant, 22, 30]) {
    const capHeight = inscriptionCapHeight(widthPerCap);
    assert.ok(capHeight > 0 && capHeight <= 0.18);
    assert.ok(capHeight * widthPerCap <= INSCRIPTION.textWidth + 1e-9);
  }
});

test("name and years are stacked without touching, centred in the inscription", () => {
  const { nameBaseline, yearsBaseline, yearsCapHeight } = inscriptionLines(0.18);
  const top = nameBaseline - 0.18;
  assert.ok(top > 0);
  assert.ok(yearsBaseline - yearsCapHeight > nameBaseline + 0.03);
  near(top, INSCRIPTION.height - yearsBaseline, "equal margins");
});
