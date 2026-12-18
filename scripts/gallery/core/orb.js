// The orb (SPEC-18, ADR-016): the visitor's own collection of up to twenty paintings, kept in
// localStorage, and where its tiles sit on v1's carousel: a flat, slowly spinning ring. Pure.

/** localStorage key; unique on the shared raeyasse.github.io origin. */
export const ORB_STORAGE_KEY = "reverie-orb";
/** Paintings the orb holds: v1's carousel showed about twenty. */
export const ORB_SIZE = 20;
/** The card's button text for each state. */
export const ORB_TEXT = Object.freeze({ add: "Add to orb", added: "In your orb ✓", full: "Orb full" });
/** Circle radius in vmin, as in v1's orbit. */
export const RING_RADIUS = 31;

/** @typedef {{id:number, title:string, artist:string, date:string, imageId:string, eraId:string}} OrbEntry */

/**
 * The collection from localStorage text: missing, corrupt or odd entries give what can be kept,
 * duplicates are dropped and at most ORB_SIZE survive.
 * @param {string|null|undefined} stored
 * @returns {OrbEntry[]}
 */
export function parseOrb(stored) {
  let raw;
  try {
    raw = JSON.parse(stored ?? "[]");
  } catch {
    return [];
  }
  if (!Array.isArray(raw)) return [];
  const seen = new Set();
  const entries = [];
  for (const item of raw) {
    if (!item || !Number.isInteger(item.id) || typeof item.imageId !== "string" || item.imageId === "") continue;
    if (seen.has(item.id)) continue;
    seen.add(item.id);
    entries.push({
      id: item.id,
      title: typeof item.title === "string" ? item.title : "",
      artist: typeof item.artist === "string" ? item.artist : "",
      date: typeof item.date === "string" ? item.date : "",
      imageId: item.imageId,
      eraId: typeof item.eraId === "string" ? item.eraId : "",
    });
    if (entries.length === ORB_SIZE) break;
  }
  return entries;
}

/**
 * Whether an artwork is in the orb.
 * @param {OrbEntry[]} entries
 * @param {number} id
 */
export function inOrb(entries, id) {
  return entries.some((entry) => entry.id === id);
}

/**
 * The card button's text for an artwork.
 * @param {OrbEntry[]} entries
 * @param {number} id
 * @returns {string} One of ORB_TEXT's values.
 */
export function orbButtonText(entries, id) {
  if (inOrb(entries, id)) return ORB_TEXT.added;
  return entries.length >= ORB_SIZE ? ORB_TEXT.full : ORB_TEXT.add;
}

/**
 * Add the artwork, or take it out if it is already in. A full orb is left as it is.
 * @param {OrbEntry[]} entries
 * @param {{id:number, title:string, artist:string, date:string, imageId:string}} artwork
 * @param {string} eraId
 * @returns {OrbEntry[]} A new list.
 */
export function toggleOrb(entries, artwork, eraId) {
  if (inOrb(entries, artwork.id)) return removeFromOrb(entries, artwork.id);
  if (entries.length >= ORB_SIZE) return entries.slice();
  const { id, title, artist, date, imageId } = artwork;
  return [...entries, { id, title, artist, date, imageId, eraId }];
}

/**
 * @param {OrbEntry[]} entries
 * @param {number} id
 * @returns {OrbEntry[]} A new list without that artwork.
 */
export function removeFromOrb(entries, id) {
  return entries.filter((entry) => entry.id !== id);
}

/**
 * Where a tile sits on v1's carousel ring (v1 openGallery): evenly round the circle, half a step
 * in, nearer the bottom stacked on top, with v1's slight size variety. The whole ring spins in
 * CSS and each tile counter-spins, so tiles stay upright.
 * @param {number} index Slot 0..ORB_SIZE-1.
 * @returns {{x:number, y:number, z:number, scale:number}} x and y in vmin from the centre; z for stacking.
 */
export function slotPosition(index) {
  const angle = (Math.PI * 2 * (index + 0.5)) / ORB_SIZE;
  const x = Math.cos(angle) * RING_RADIUS;
  const y = Math.sin(angle) * RING_RADIUS;
  return { x, y, z: Math.round((y + 24) * 2 + index), scale: 0.92 + (index % 4) * 0.04 };
}
