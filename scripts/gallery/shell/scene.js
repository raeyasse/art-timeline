// Renderer, environment, camera and lights (SPEC-02 behavior 3, SPEC-05c behaviors 3 and 5,
// SPEC-08a behavior 4, SPEC-08b, SPEC-14).

import {
  ACESFilmicToneMapping,
  Color,
  PerspectiveCamera,
  PMREMGenerator,
  Scene,
  WebGLRenderer,
} from "three";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { createPictureLights, createRoomLights } from "./lighting.js";
import { DEFAULT_PERF_FLAGS } from "../core/perf-flags.js";

const FOV = 70;
const NEAR = 0.1;
const FAR = 100;
const MAX_PIXEL_RATIO = 1.5;
const EYE_HEIGHT = 1.6;
const BACKGROUND_COLOR = 0x101010;
/** Low enough that the ivory trim isn't clipped to white (SPEC-09b). */
const EXPOSURE = 1.1;
const ENVIRONMENT_INTENSITY = 0.4;
const ENVIRONMENT_BLUR = 0.04;

/**
 * Render a generic lit room once into a blurred environment map for soft reflections.
 * @returns {import("three").WebGLRenderTarget} Its `texture` is the map; the caller disposes it.
 */
function createEnvironment(renderer) {
  const generator = new PMREMGenerator(renderer);
  const room = new RoomEnvironment();
  const target = generator.fromScene(room, ENVIRONMENT_BLUR);
  room.dispose();
  generator.dispose();
  return target;
}

/**
 * Create the renderer (appended to `container`), scene, environment, camera and lights, and keep
 * the renderer sized to the window.
 * @param {HTMLElement} container Element that receives the canvas.
 * @param {ReadonlyArray<{center:{x:number,z:number}}>} rooms ROOMS; each gets a laylight.
 * @param {{x:number,z:number,yaw:number}} start Where the visitor starts, from spawnPoint().
 * @param {{pixelRatio:number|null, antialias:boolean, areaLights:boolean, environment:boolean, bake:boolean}} [perf]
 *   Dev-only switches from core/perf-flags.js; the defaults are the shipped look (baked laylight).
 * @returns {{renderer:WebGLRenderer, scene:Scene, camera:PerspectiveCamera, eyeHeight:number,
 *   pictureLights:ReturnType<typeof createPictureLights>, dispose:() => void}}
 *   `pictureLights` starts empty; add() each painting once its size is final.
 */
export function createScene(container, rooms, start, perf = DEFAULT_PERF_FLAGS) {
  const renderer = new WebGLRenderer({ antialias: perf.antialias, powerPreference: "high-performance" });
  renderer.setPixelRatio(perf.pixelRatio ?? Math.min(window.devicePixelRatio, MAX_PIXEL_RATIO));
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.toneMapping = ACESFilmicToneMapping;
  renderer.toneMappingExposure = EXPOSURE;
  container.appendChild(renderer.domElement);

  const scene = new Scene();
  scene.background = new Color(BACKGROUND_COLOR);
  const environment = createEnvironment(renderer);
  if (perf.environment) scene.environment = environment.texture;
  scene.environmentIntensity = ENVIRONMENT_INTENSITY;

  const camera = new PerspectiveCamera(FOV, window.innerWidth / window.innerHeight, NEAR, FAR);
  camera.position.set(start.x, EYE_HEIGHT, start.z);
  camera.rotation.y = start.yaw;

  const roomLights = createRoomLights(scene, rooms, { areaLights: perf.areaLights, bake: perf.bake });
  const pictureLights = createPictureLights(scene);

  function handleResize() {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
  }
  window.addEventListener("resize", handleResize);

  function dispose() {
    window.removeEventListener("resize", handleResize);
    roomLights.dispose();
    pictureLights.dispose();
    environment.dispose();
    renderer.dispose();
    renderer.domElement.remove();
  }

  return { renderer, scene, camera, eyeHeight: EYE_HEIGHT, pictureLights, dispose };
}
