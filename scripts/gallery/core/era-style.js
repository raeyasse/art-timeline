// Wall colour and frame style of each era room, and the colours all rooms share
// (SPEC-08a, ADR-011). Pure data: tune the look here.

/**
 * @typedef {object} EraStyle
 * @property {string} wallColor  Wall colour above the chair rail, "#rrggbb" (sRGB).
 * @property {string} frameStyle One of FRAME_STYLES (used by SPEC-08c).
 */

const GILT_CLASSIC = "gilt-classic";
const GILT_ORNATE = "gilt-ornate";
const SLIM = "slim";

/** @type {ReadonlyArray<string>} Every frame style an era can use. */
export const FRAME_STYLES = Object.freeze([GILT_CLASSIC, GILT_ORNATE, SLIM]);

/** @param {string} wallColor @param {string} frameStyle @returns {Readonly<EraStyle>} */
function makeStyle(wallColor, frameStyle) {
  return Object.freeze({ wallColor, frameStyle });
}

/** @type {Readonly<Record<string, Readonly<EraStyle>>>} Style per era id (ERAS[i].id). */
export const ERA_STYLES = Object.freeze({
  "early-renaissance": makeStyle("#3f4632", GILT_CLASSIC),
  "high-renaissance": makeStyle("#23324a", GILT_CLASSIC),
  baroque: makeStyle("#5e1c20", GILT_ORNATE),
  rococo: makeStyle("#7a4a4e", GILT_ORNATE),
  romanticism: makeStyle("#233a2e", GILT_CLASSIC),
  impressionism: makeStyle("#8c8576", SLIM),
});

/** Colours shared by all rooms, "#rrggbb" (sRGB). `frieze` is the wall above the architrave. */
export const PALETTE = Object.freeze({
  trim: "#e6dcc6",
  panel: "#cfc3aa",
  frieze: "#ebe0c9",
  ceiling: "#efe8da",
  stone: "#d9d3c7",
});
