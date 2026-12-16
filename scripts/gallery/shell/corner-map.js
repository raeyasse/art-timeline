// Corner map (SPEC-06): a small north-up floor plan in the HUD with the current room
// highlighted and a "location with view cone" marker for the visitor. The SVG is built once; per frame only
// attributes change (no DOM creation).

import { headingDegrees, horizontalFovDegrees, mapSize, planBounds, toMap, wedgePath } from "../core/map-projection.js";

const SVG_NS = "http://www.w3.org/2000/svg";
const MAP_WIDTH = 180;
const MAP_PADDING = 6;
const DOT_RADIUS = 5;
const CONE_LENGTH = 30;
const CONE_START_OPACITY = 0.55;
const CONE_GRADIENT_ID = "gallery-map-cone-gradient";
const CURRENT_CLASS = "gallery-map-room is-current";
const ROOM_CLASS = "gallery-map-room";
const NO_ROOM = -1;
const PIXEL_PRECISION = 10;

/** Create an SVG element with string attributes. */
function svgElement(tag, attributes) {
  const element = document.createElementNS(SVG_NS, tag);
  for (const [name, value] of Object.entries(attributes)) element.setAttribute(name, String(value));
  return element;
}

/** Round to a tenth of a pixel so unchanged frames can skip the DOM write. */
function roundPixels(value) {
  return Math.round(value * PIXEL_PRECISION) / PIXEL_PRECISION;
}

/**
 * Build the corner map inside `container` (hidden from assistive tech: the room chip announces the room).
 * @param {HTMLElement} container HUD container inside #gallery-root.
 * @param {ReadonlyArray<{minX:number, maxX:number, minZ:number, maxZ:number}>} rooms Rooms in index order.
 * @param {ReadonlyArray<{center:{x:number,z:number}, axis:"x"|"z", width:number}>} doorways Doorways.
 * @param {import("three").PerspectiveCamera} camera Gallery camera; its FOV and aspect set the cone angle.
 * @returns {{update:(x:number, z:number, yaw:number, roomIndex:number) => void,
 *   setHidden:(hidden:boolean) => void, dispose:() => void}} `update` takes the visitor's world
 *   position (meters), camera yaw (radians) and current room index.
 */
export function createCornerMap(container, rooms, doorways, camera) {
  const bounds = planBounds(rooms);
  const size = mapSize(bounds, MAP_WIDTH, MAP_PADDING);
  const wrapper = document.createElement("div");
  wrapper.className = "gallery-corner-map";
  wrapper.setAttribute("aria-hidden", "true");
  const svg = svgElement("svg", { viewBox: `0 0 ${size.width} ${size.height}`, width: size.width, height: size.height });

  const roomShapes = rooms.map((room) => {
    const corner = toMap({ x: room.minX, z: room.minZ }, bounds, size, MAP_PADDING);
    const far = toMap({ x: room.maxX, z: room.maxZ }, bounds, size, MAP_PADDING);
    return svgElement("rect", { class: ROOM_CLASS, x: corner.x, y: corner.y, width: far.x - corner.x, height: far.y - corner.y });
  });
  const doorShapes = doorways.map((door) => {
    const half = door.width / 2;
    const along = door.axis === "z" ? { x: 0, z: half } : { x: half, z: 0 };
    const start = toMap({ x: door.center.x - along.x, z: door.center.z - along.z }, bounds, size, MAP_PADDING);
    const end = toMap({ x: door.center.x + along.x, z: door.center.z + along.z }, bounds, size, MAP_PADDING);
    return svgElement("line", { class: "gallery-map-door", x1: start.x, y1: start.y, x2: end.x, y2: end.y });
  });
  const gradient = svgElement("linearGradient", {
    id: CONE_GRADIENT_ID, gradientUnits: "userSpaceOnUse", x1: 0, y1: 0, x2: 0, y2: -CONE_LENGTH,
  });
  gradient.append(
    svgElement("stop", { class: "gallery-map-cone-stop", offset: 0, "stop-opacity": CONE_START_OPACITY }),
    svgElement("stop", { class: "gallery-map-cone-stop", offset: 1, "stop-opacity": 0 }),
  );
  const defs = svgElement("defs", {});
  defs.append(gradient);
  const cone = svgElement("path", { class: "gallery-map-cone", fill: `url(#${CONE_GRADIENT_ID})` });
  const visitor = svgElement("g", { class: "gallery-map-visitor" });
  visitor.append(cone, svgElement("circle", { class: "gallery-map-dot", r: DOT_RADIUS }));
  svg.append(defs, ...roomShapes, ...doorShapes, visitor);
  wrapper.append(svg);
  container.append(wrapper);

  /** Redraw the cone for the camera's current horizontal field of view. */
  function updateCone() {
    cone.setAttribute("d", wedgePath(CONE_LENGTH, horizontalFovDegrees(camera.fov, camera.aspect)));
  }
  updateCone();
  window.addEventListener("resize", updateCone);

  let shownRoom = NO_ROOM;
  let lastX = NaN;
  let lastY = NaN;
  let lastHeading = NaN;

  /** Move the visitor marker and highlight the current room; writes only what changed. */
  function update(x, z, yaw, roomIndex) {
    const point = toMap({ x, z }, bounds, size, MAP_PADDING);
    const mapX = roundPixels(point.x);
    const mapY = roundPixels(point.y);
    const heading = Math.round(headingDegrees(yaw));
    if (mapX !== lastX || mapY !== lastY || heading !== lastHeading) {
      lastX = mapX;
      lastY = mapY;
      lastHeading = heading;
      visitor.setAttribute("transform", `translate(${mapX} ${mapY}) rotate(${heading})`);
    }
    if (roomIndex !== shownRoom && roomIndex >= 0 && roomIndex < roomShapes.length) {
      roomShapes[shownRoom]?.setAttribute("class", ROOM_CLASS);
      roomShapes[roomIndex].setAttribute("class", CURRENT_CLASS);
      shownRoom = roomIndex;
    }
  }

  /** Hide or show the whole map (hidden while zoomed into a painting). */
  function setHidden(hidden) {
    wrapper.hidden = hidden;
  }

  function dispose() {
    window.removeEventListener("resize", updateCone);
    wrapper.remove();
  }

  return { update, setHidden, dispose };
}
