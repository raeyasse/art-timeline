// Gallery bootstrap. Three.js is only requested after the visitor enters (NFR-12):
// shell/app.js (which imports three) is loaded with a dynamic import on start.
// SPEC-04b: desktop-only check before any Three.js import; Exit/Back return to the landing
// page (scripts/landing.js shows itself on "gallery:exit"); re-entering resumes the gallery.

const ENTER_PARAM = "enter";
const DEBUG_PARAM = "debug";
const ENTER_EVENT = "landing:enter";
const EXIT_EVENT = "gallery:exit";
const UNSUPPORTED_TEXT = "The 3D gallery needs a desktop browser with WebGL";
const COARSE_POINTER_QUERY = "(pointer: coarse)";
const FINE_POINTER_QUERY = "(pointer: fine)";
const WEBGL2_CONTEXT = "webgl2";
const LOSE_CONTEXT_EXTENSION = "WEBGL_lose_context";

/** Promise of the shell handle ({pause, resume}) once the gallery has been started. */
let galleryPromise = null;

/**
 * Hide the landing page the way scripts/landing.js does after hold-to-enter.
 * Used only by the `?enter` development shortcut.
 * @returns {void}
 */
function skipLanding() {
  document.getElementById("landing-page")?.classList.add("is-hidden");
  document.body.classList.remove("landing-active");
}

/**
 * True when the browser can create a WebGL2 context. The probe context is released.
 * @returns {boolean}
 */
function hasWebGL2() {
  try {
    const gl = document.createElement("canvas").getContext(WEBGL2_CONTEXT);
    if (!gl) return false;
    gl.getExtension(LOSE_CONTEXT_EXTENSION)?.loseContext();
    return true;
  } catch {
    return false;
  }
}

/**
 * True when the only pointer is a coarse one (touch-only device).
 * @returns {boolean}
 */
function isTouchOnly() {
  return window.matchMedia(COARSE_POINTER_QUERY).matches && !window.matchMedia(FINE_POINTER_QUERY).matches;
}

/**
 * Desktop-only check (FR-12): WebGL2 available and not touch-only.
 * @returns {boolean}
 */
function isDesktopCapable() {
  return hasWebGL2() && !isTouchOnly();
}

/**
 * Hide #gallery-root and ask the landing page to show itself again.
 * @returns {void}
 */
function returnToLanding() {
  document.getElementById("gallery-root").hidden = true;
  document.dispatchEvent(new CustomEvent(EXIT_EVENT));
}

/**
 * Show the "needs a desktop browser" card; Back returns to the landing page. No Three.js.
 * @param {HTMLElement} root #gallery-root (already visible).
 * @returns {Promise<void>}
 */
async function showUnsupported(root) {
  const { showNotice } = await import("./shell/hud.js");
  showNotice(root.querySelector("#gallery-hud"), UNSUPPORTED_TEXT, returnToLanding);
}

/**
 * Load the 3D shell and start it in `root`.
 * @param {HTMLElement} root #gallery-root (already visible).
 * @returns {Promise<{pause:() => void, resume:() => void}>}
 */
async function startShell(root) {
  const params = new URLSearchParams(window.location.search);
  const { startGallery } = await import("./shell/app.js");
  return startGallery(root, { debug: params.has(DEBUG_PARAM), search: window.location.search, onExit: returnToLanding });
}

/**
 * Show #gallery-root. First entry: run the desktop check and start the shell.
 * Later entries: resume the same gallery (no reload, no refetch).
 * @returns {Promise<void>}
 */
async function enterGallery() {
  const root = document.getElementById("gallery-root");
  root.hidden = false;
  if (!isDesktopCapable()) {
    await showUnsupported(root);
    return;
  }
  if (galleryPromise) {
    (await galleryPromise).resume();
    return;
  }
  galleryPromise = startShell(root);
  await galleryPromise;
}

document.addEventListener(ENTER_EVENT, enterGallery);

if (new URLSearchParams(window.location.search).has(ENTER_PARAM)) {
  skipLanding();
  enterGallery();
}
