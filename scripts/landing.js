// ELEMENTS

const landingPage = document.getElementById("landing-page");
const landingVideo = document.getElementById("landing-video");
const landingAboutBtn = document.getElementById("landing-about-btn");
const landingEnterBtn = document.getElementById("landing-enter-btn");
const landingClipProgress = document.getElementById("landing-clip-progress");
const landingAboutPanel = document.getElementById("landing-about-panel");
const landingAboutClose = document.getElementById("landing-about-close");
const landingAboutText = document.querySelector(".landing-about-content p");

const DORMANT_DELAY_MS = 400;
let dormantTimer = null;

// HELPERS

function escapeHTML(value = "") {
  return String(value).replace(/[&<>"']/g, char => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#039;"
  }[char]));
}

function openLandingAbout() {
  resetLandingAboutWords();
  landingAboutPanel.classList.add("is-open");
  landingAboutPanel.setAttribute("aria-hidden", "false");
}

function closeLandingAbout() {
  landingAboutPanel.classList.remove("is-open");
  landingAboutPanel.setAttribute("aria-hidden", "true");
}

function resetLandingAboutWords() {
  if (!landingAboutText) return;

  if (!landingAboutText.dataset.plainText) {
    landingAboutText.dataset.plainText = landingAboutText.textContent.trim();
  }

  const words = landingAboutText.dataset.plainText.split(/\s+/);
  landingAboutText.innerHTML = words.map((word, index) =>
    `<span class="landing-about-word" style="--word-index:${index}">${escapeHTML(word)}&nbsp;</span>`
  ).join("");
}

function enterGallery() {
  clearTimeout(dormantTimer);
  landingVideo?.pause();
  landingPage.classList.add("is-hidden");
  document.body.classList.remove("landing-active");
  document.body.classList.add("gallery-active");
  dormantTimer = setTimeout(() => {
    landingPage.classList.add("is-dormant");
  }, DORMANT_DELAY_MS);
  document.dispatchEvent(new CustomEvent("landing:enter"));
}

const HOLD_TO_ENTER_MS = 1500;
const HOLD_RETREAT_MS = 450;
let holdProgress = 0;
let holdAnimationFrame = null;
let holdAnimationStart = 0;
let holdAnimationFrom = 0;
let holdAnimationTo = 0;
let holdAnimationDuration = HOLD_TO_ENTER_MS;
let holdCompleted = false;
let clipPathLength = 1;

if (landingClipProgress) {
  clipPathLength = landingClipProgress.getTotalLength();
  landingClipProgress.style.setProperty("--clip-path-length", clipPathLength);
}

function setHoldProgress(value) {
  holdProgress = Math.max(0, Math.min(1, value));
  if (landingClipProgress) {
    landingClipProgress.style.strokeDashoffset = clipPathLength * (1 - holdProgress);
  }
}

function stopHoldAnimation() {
  if (holdAnimationFrame) {
    cancelAnimationFrame(holdAnimationFrame);
    holdAnimationFrame = null;
  }
}

function animateHoldProgress(timestamp) {
  if (!holdAnimationStart) holdAnimationStart = timestamp;

  const elapsed = timestamp - holdAnimationStart;
  const rawProgress = holdAnimationDuration === 0 ? 1 : Math.min(elapsed / holdAnimationDuration, 1);
  const easedProgress = holdAnimationTo === 0 ? 1 - Math.pow(1 - rawProgress, 3) : rawProgress;

  setHoldProgress(holdAnimationFrom + (holdAnimationTo - holdAnimationFrom) * easedProgress);

  if (rawProgress < 1) {
    holdAnimationFrame = requestAnimationFrame(animateHoldProgress);
    return;
  }

  holdAnimationFrame = null;

  if (holdAnimationTo === 1 && !holdCompleted) {
    holdCompleted = true;
    enterGallery();
  }
}

function animateHoldTo(target, duration) {
  stopHoldAnimation();
  holdAnimationStart = 0;
  holdAnimationFrom = holdProgress;
  holdAnimationTo = target;
  holdAnimationDuration = Math.max(0, duration);
  holdAnimationFrame = requestAnimationFrame(animateHoldProgress);
}

// Re-entry (SPEC-04b): the gallery's Exit/Back dispatches "gallery:exit"; show the landing
// page again and reset hold-to-enter so it can be completed again.
function showLanding() {
  clearTimeout(dormantTimer);
  stopHoldAnimation();
  holdCompleted = false;
  setHoldProgress(0);
  landingPage.classList.remove("is-dormant");
  landingPage.classList.remove("is-hidden");
  document.body.classList.remove("gallery-active");
  document.body.classList.add("landing-active");
  landingVideo?.play?.().catch(() => {});
}

function startHoldToEnter(e) {
  if (holdCompleted) return;
  if (e.pointerType === "mouse" && e.button !== 0) return;

  e.preventDefault();
  if (e.pointerId !== undefined) {
    landingEnterBtn.setPointerCapture?.(e.pointerId);
  }
  animateHoldTo(1, (1 - holdProgress) * HOLD_TO_ENTER_MS);
}

function releaseHoldToEnter(e) {
  if (holdCompleted) return;

  e.preventDefault();
  if (e.pointerId !== undefined && landingEnterBtn.hasPointerCapture?.(e.pointerId)) {
    landingEnterBtn.releasePointerCapture(e.pointerId);
  }
  animateHoldTo(0, holdProgress * HOLD_RETREAT_MS);
}

document.body.classList.add("landing-active");
landingAboutBtn.addEventListener("click", openLandingAbout);
landingAboutClose.addEventListener("click", closeLandingAbout);
landingEnterBtn.addEventListener("click", e => e.preventDefault());
landingEnterBtn.addEventListener("pointerdown", startHoldToEnter);
landingEnterBtn.addEventListener("pointerup", releaseHoldToEnter);
landingEnterBtn.addEventListener("pointercancel", releaseHoldToEnter);
landingEnterBtn.addEventListener("lostpointercapture", releaseHoldToEnter);
landingEnterBtn.addEventListener("keydown", e => {
  if ((e.key === " " || e.key === "Enter") && !e.repeat) startHoldToEnter(e);
});
landingEnterBtn.addEventListener("keyup", e => {
  if (e.key === " " || e.key === "Enter") releaseHoldToEnter(e);
});

document.addEventListener("gallery:exit", showLanding);

landingAboutPanel.addEventListener("click", e => {
  if (e.target === landingAboutPanel) closeLandingAbout();
});

// KEYBOARD ESCAPE

document.addEventListener("keydown", e => {
  if (e.key !== "Escape") return;

  if (landingAboutPanel.classList.contains("is-open")) {
    closeLandingAbout();
  }
});

// Audio: starts on the first click, plays across the landing page and the gallery.
// Turning it off pauses it (no decoding), and the choice is remembered. The gallery's
// sound button and the N key ask for a toggle with "sound:toggle" (scripts/gallery/core/sound.js).
const landingAudio = document.getElementById('landing-audio');
const landingMuteBtn = document.getElementById('landing-mute-btn');
const SOUND_STORAGE_KEY = 'reverie-sound';
let audioStarted = false;
let soundOn = readSoundPreference();

function readSoundPreference() {
  try {
    return localStorage.getItem(SOUND_STORAGE_KEY) !== 'off';
  } catch {
    return true;
  }
}

function saveSoundPreference() {
  try {
    localStorage.setItem(SOUND_STORAGE_KEY, soundOn ? 'on' : 'off');
  } catch {
    // Storage unavailable: the choice lasts for this visit only.
  }
}

/** Play now; if the browser refuses, try again on the next key press or click. */
function playAudio() {
  landingAudio.play().catch(() => {
    const retry = () => {
      document.removeEventListener('keydown', retry, true);
      document.removeEventListener('pointerdown', retry, true);
      if (soundOn) landingAudio.play().catch(() => {});
    };
    document.addEventListener('keydown', retry, true);
    document.addEventListener('pointerdown', retry, true);
  });
}

function applySound() {
  document.documentElement.dataset.sound = soundOn ? 'on' : 'off';
  landingMuteBtn?.classList.toggle('muted', !soundOn);
  landingMuteBtn?.setAttribute('aria-pressed', String(!soundOn));
  landingMuteBtn?.setAttribute('aria-label', soundOn ? 'Turn sound off' : 'Turn sound on');
  if (soundOn && audioStarted) playAudio();
  else landingAudio.pause();
  document.dispatchEvent(new CustomEvent('sound:change', { detail: { on: soundOn } }));
}

function toggleSound() {
  soundOn = !soundOn;
  saveSoundPreference();
  applySound();
}

document.addEventListener('click', () => {
  if (audioStarted) return;
  audioStarted = true;
  if (soundOn) playAudio();
});

// Owner: N in the gallery should start the music at once. The file loads only when asked
// (preload="none"), so start buffering on entry; a later N then plays without a wait.
document.addEventListener('landing:enter', () => {
  if (landingAudio.readyState > 0 || !landingAudio.paused) return;
  landingAudio.preload = 'auto';
  landingAudio.load();
});

landingMuteBtn?.addEventListener('click', (e) => {
  e.stopPropagation();
  audioStarted = true;
  toggleSound();
});

// N toggles the sound on the landing page too (the gallery handles N itself while it is open).
document.addEventListener('keydown', (e) => {
  if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
  if (e.key.toLowerCase() !== 'n' || !document.body.classList.contains('landing-active')) return;
  audioStarted = true;
  toggleSound();
});

document.addEventListener('sound:toggle', () => {
  audioStarted = true;
  toggleSound();
});

applySound();
