// Renderer, camera and lights (SPEC-02 behavior 3, SPEC-05c behaviors 3 and 5).

import { AmbientLight, Color, PerspectiveCamera, PointLight, Scene, WebGLRenderer } from "three";
import { CEILING_HEIGHT } from "../core/floor-plan.js";

const FOV = 70;
const NEAR = 0.1;
const FAR = 100;
const MAX_PIXEL_RATIO = 2;
const EYE_HEIGHT = 1.6;
const BACKGROUND_COLOR = 0x101010;
const AMBIENT_COLOR = 0xffffff;
const AMBIENT_INTENSITY = 0.9;
const ROOM_LIGHT_COLOR = 0xfff1dc;
const ROOM_LIGHT_INTENSITY = 30;
const ROOM_LIGHT_DROP = 0.6;

/**
 * Create the renderer (appended to `container`), scene, camera and lights, and keep the
 * renderer sized to the window.
 * @param {HTMLElement} container Element that receives the canvas.
 * @param {ReadonlyArray<{center:{x:number,z:number}}>} rooms ROOMS; one light is placed at each room's center.
 * @param {{x:number,z:number,yaw:number}} start Where the visitor starts, from spawnPoint().
 * @returns {{renderer:WebGLRenderer, scene:Scene, camera:PerspectiveCamera, eyeHeight:number, dispose:() => void}}
 */
export function createScene(container, rooms, start) {
  const renderer = new WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, MAX_PIXEL_RATIO));
  renderer.setSize(window.innerWidth, window.innerHeight);
  container.appendChild(renderer.domElement);

  const scene = new Scene();
  scene.background = new Color(BACKGROUND_COLOR);

  const camera = new PerspectiveCamera(FOV, window.innerWidth / window.innerHeight, NEAR, FAR);
  camera.position.set(start.x, EYE_HEIGHT, start.z);
  camera.rotation.y = start.yaw;

  scene.add(new AmbientLight(AMBIENT_COLOR, AMBIENT_INTENSITY));
  for (const { center } of rooms) {
    const light = new PointLight(ROOM_LIGHT_COLOR, ROOM_LIGHT_INTENSITY);
    light.position.set(center.x, CEILING_HEIGHT - ROOM_LIGHT_DROP, center.z);
    scene.add(light);
  }

  function handleResize() {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
  }
  window.addEventListener("resize", handleResize);

  function dispose() {
    window.removeEventListener("resize", handleResize);
    renderer.dispose();
    renderer.domElement.remove();
  }

  return { renderer, scene, camera, eyeHeight: EYE_HEIGHT, dispose };
}
