// Gallery bootstrap. Three.js is only requested after the visitor enters (NFR-12):
// shell/app.js (which imports three) is loaded with a dynamic import on start.

const ENTER_PARAM = "enter";
const DEBUG_PARAM = "debug";

let galleryStarted = false;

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
 * Show #gallery-root, load the 3D shell and start it. Runs at most once.
 * @returns {Promise<void>}
 */
async function startGallery() {
  if (galleryStarted) return;
  galleryStarted = true;
  const root = document.getElementById("gallery-root");
  root.hidden = false;
  const params = new URLSearchParams(window.location.search);
  const { startGallery: startShell } = await import("./shell/app.js");
  startShell(root, { debug: params.has(DEBUG_PARAM) });
}

document.addEventListener("landing:enter", startGallery);

if (new URLSearchParams(window.location.search).has(ENTER_PARAM)) {
  skipLanding();
  startGallery();
}
