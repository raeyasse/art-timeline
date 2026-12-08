// HTML escaping for API strings (NFR-5). Same behavior as v1's escapeHTML.

const HTML_ESCAPES = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#039;" };

/**
 * Escape `& < > " '` so a value can be placed in HTML as inert text.
 * Prefer `textContent` in the shell; use this only where markup is unavoidable.
 * @param {*} [value=""] Any value; converted with `String()` (so `null` → "null", like v1).
 * @returns {string} The escaped text.
 */
export function escapeHTML(value = "") {
  return String(value).replace(/[&<>"']/g, (char) => HTML_ESCAPES[char]);
}
