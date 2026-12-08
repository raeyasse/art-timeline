/**
 * Placeholder until SPEC-02: reveals #gallery-root when the landing page is left.
 * @returns {void}
 */
function showGalleryPlaceholder() {
  document.getElementById("gallery-root").hidden = false;
}

document.addEventListener("landing:enter", showGalleryPlaceholder);
