// Stars and the exit receipt (owner request): the paintings a visitor stars on this visit, and
// the content of the museum receipt printed when they leave. Pure.

/** The reading card's star button text. */
export const STAR_TEXT = Object.freeze({ off: "☆ Star", on: "★ Starred" });

/**
 * Short quotes about art and seeing, all published before 1929.
 * @type {ReadonlyArray<{text:string, source:string}>}
 */
export const QUOTES = Object.freeze([
  { text: "A thing of beauty is a joy for ever.", source: "John Keats, Endymion (1818)" },
  { text: "Beauty is truth, truth beauty.", source: "John Keats, Ode on a Grecian Urn (1819)" },
  { text: "Art is long, and Time is fleeting.", source: "H. W. Longfellow, A Psalm of Life (1838)" },
  { text: "All art is quite useless.", source: "Oscar Wilde, The Picture of Dorian Gray (1891)" },
  { text: "The eye is the window of the soul.", source: "after Leonardo da Vinci, Notebooks" },
  { text: "Beauty is in the eye of the gazer.", source: "Margaret Wolfe Hungerford, Molly Bawn (1878)" },
  { text: "Life is short, the art long.", source: "Hippocrates, Aphorisms" },
]);

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const pad = (n, width = 2) => String(n).padStart(width, "0");

/**
 * Whether an artwork is starred.
 * @param {{id:number}[]} stars
 * @param {number} id
 * @returns {boolean}
 */
export function isStarred(stars, id) {
  return stars.some((star) => star.id === id);
}

/**
 * The card's star button text for an artwork.
 * @param {{id:number}[]} stars
 * @param {number} id
 * @returns {string} STAR_TEXT.on or STAR_TEXT.off.
 */
export function starButtonText(stars, id) {
  return isStarred(stars, id) ? STAR_TEXT.on : STAR_TEXT.off;
}

/**
 * Star an artwork, or unstar it if it is already starred.
 * @param {{id:number, title:string, artist:string, date:string}[]} stars
 * @param {{id:number, title?:string|null, artist?:string|null, date?:string|null}} artwork
 * @param {string} era The era of the room it hangs in.
 * @returns {{id:number, title:string, artist:string, date:string, era:string}[]} A new list.
 */
export function toggleStar(stars, artwork, era) {
  if (isStarred(stars, artwork.id)) return stars.filter((star) => star.id !== artwork.id);
  return [...stars, {
    id: artwork.id,
    title: artwork.title || "Untitled",
    artist: artwork.artist || "Unknown artist",
    date: artwork.date || "",
    era,
  }];
}

/**
 * @param {Date} date
 * @returns {string} e.g. "19 Dec 2026 · 14:05".
 */
export function formatVisitDate(date) {
  return `${date.getDate()} ${MONTHS[date.getMonth()]} ${date.getFullYear()} · ${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

/**
 * @param {number} ms
 * @returns {string} e.g. "13 min" or "1 h 12 min"; at least "1 min".
 */
export function formatDuration(ms) {
  const minutes = Math.max(1, Math.round(ms / 60000));
  return minutes < 60 ? `${minutes} min` : `${Math.floor(minutes / 60)} h ${minutes % 60} min`;
}

/**
 * One of QUOTES, the same for the same seed.
 * @param {number} seed Any integer (e.g. from the visit's time).
 * @returns {{text:string, source:string}}
 */
export function pickQuote(seed) {
  const n = QUOTES.length;
  return QUOTES[((Math.floor(seed) % n) + n) % n];
}

/**
 * Everything printed on the receipt.
 * @param {{stars:object[], startedAt:Date, endedAt:Date, roomsVisited:number, roomCount:number, visitNumber:number}} visit
 * @returns {{title:string, subtitle:string, visit:string, date:string, facts:[string, string][],
 *   items:{number:string, title:string, artist:string, date:string, era:string}[],
 *   quote:{text:string, source:string}, thanks:string}}
 */
export function receiptModel({ stars, startedAt, endedAt, roomsVisited, roomCount, visitNumber }) {
  return {
    title: "REVERIE",
    subtitle: "A walk through the Art Institute of Chicago's open collection",
    visit: `Visit No. ${pad(visitNumber, 6)}`,
    date: formatVisitDate(endedAt),
    facts: [
      ["Time in the gallery", formatDuration(endedAt - startedAt)],
      ["Rooms visited", `${roomsVisited} of ${roomCount}`],
      ["Works starred", String(stars.length)],
    ],
    items: stars.map((star, index) => ({ number: pad(index + 1), ...star })),
    quote: pickQuote(visitNumber),
    thanks: "Thank you for visiting",
  };
}

/**
 * @param {Date} date
 * @returns {string} e.g. "Reverie-receipt-2026-12-19.png".
 */
export function receiptFileName(date) {
  return `Reverie-receipt-${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}.png`;
}
