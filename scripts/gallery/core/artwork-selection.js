// Which search results hang in a room, and the reading card's plain-text description
// (SPEC-13, ADR-014).

const PAINTING_TYPE = "Painting";
const PAPER_TYPE = "Drawing and Watercolor";

/** Tags that end a line or paragraph, so their neighbours must not run together. */
const BREAK_TAGS = /<\/?(?:br|p|div|li|ul|ol|h[1-6]|blockquote)\b[^>]*>/gi;
/** Any other tag. A "<" not followed by a tag name is ordinary text. */
const OTHER_TAGS = /<\/?[a-z][^>]*>/gi;
const ENTITY = /&(#x[0-9a-f]+|#[0-9]+|[a-z]+);/gi;
const NAMED_ENTITIES = new Map([
  ["amp", "&"], ["lt", "<"], ["gt", ">"], ["quot", '"'], ["apos", "'"], ["nbsp", " "],
  ["ndash", "–"], ["mdash", "—"], ["lsquo", "‘"], ["rsquo", "’"], ["ldquo", "“"], ["rdquo", "”"],
  ["hellip", "…"],
]);
const MAX_CODE_POINT = 0x10ffff;

/** Selection group of a record, lowest first: paintings before paper, highlights first in each. */
function rank({ artworkType, isBoosted }) {
  return (artworkType === PAINTING_TYPE ? 0 : 2) + (isBoosted ? 0 : 1);
}

/**
 * Pick a room's works: boosted paintings, other paintings, boosted drawings and watercolours,
 * other drawings and watercolours, keeping the given order within each group.
 * @param {ReadonlyArray<{artworkType:string, isBoosted:boolean, imageId:?string}|null>} artworks
 *   Normalized search results, in AIC's order.
 * @param {number} max The room's capacity.
 * @returns {Array<object>} At most `max` flat works that have an image.
 */
export function selectArtworks(artworks, max) {
  return artworks
    .filter((work) => work?.imageId && (work.artworkType === PAINTING_TYPE || work.artworkType === PAPER_TYPE))
    .sort((a, b) => rank(a) - rank(b))
    .slice(0, max);
}

function decodeEntity(match, name) {
  if (name[0] !== "#") return NAMED_ENTITIES.get(name.toLowerCase()) ?? match;
  const isHex = name[1] === "x" || name[1] === "X";
  const code = Number.parseInt(name.slice(isHex ? 2 : 1), isHex ? 16 : 10);
  return code <= MAX_CODE_POINT ? String.fromCodePoint(code) : match;
}

/**
 * Reduce an HTML fragment to one line of plain text. The result is data for `textContent`,
 * never markup: entities are decoded once, after the tags are gone.
 * @param {*} value AIC text, possibly with tags and entities.
 * @returns {string} The text with whitespace collapsed; "" when there is none.
 */
export function plainText(value) {
  if (typeof value !== "string") return "";
  return value
    .replace(BREAK_TAGS, " ")
    .replace(OTHER_TAGS, "")
    .replace(ENTITY, decodeEntity)
    .replace(/\s+/g, " ")
    .trim();
}
