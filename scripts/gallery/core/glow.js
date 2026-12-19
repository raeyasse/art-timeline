// The lightbox's ambient glow (owner): one colour sampled from a photo, toned into a rich, dark
// range, behind the photo as a radial gradient. Pure: pixels in, a CSS colour out.

/** Only the middle band is sampled: above it bright ceilings, below it the floor. */
export const SKIP_TOP = 0.25;
export const SKIP_BOTTOM = 0.25;
/** The toned glow stays inside these ranges (percent). */
export const GLOW_SATURATION = Object.freeze({ min: 35, max: 55 });
export const GLOW_LIGHTNESS = Object.freeze({ min: 18, max: 28 });
/** Used when nothing could be sampled: a warm, dark neutral. */
export const GLOW_FALLBACK = Object.freeze({ r: 74, g: 62, b: 52 });
/** Hue bins for finding the dominant colour (10° each), so a burgundy wall and a brown floor
 * stay apart. */
const HUE_BINS = 36;
/** Rows near this height of the image count most (eye level: the walls and paintings). */
const EYE_LEVEL = 0.45;

/** Hue (0-1), saturation and lightness (0-1) of one pixel, cheaply. */
function pixelHsl(r, g, b) {
  const max = Math.max(r, g, b) / 255;
  const min = Math.min(r, g, b) / 255;
  const l = (max + min) / 2;
  const d = max - min;
  if (d === 0) return { h: 0, s: 0, l };
  const s = d / (1 - Math.abs(2 * l - 1));
  const [rn, gn, bn] = [r / 255, g / 255, b / 255];
  let h;
  if (max === rn) h = ((gn - bn) / d + 6) % 6;
  else if (max === gn) h = (bn - rn) / d + 2;
  else h = (rn - gn) / d + 4;
  return { h: h / 6, s, l };
}

/**
 * The dominant colour of the middle band of RGBA pixels (rows SKIP_TOP to 1 - SKIP_BOTTOM): the
 * hue that covers the most colourful area wins (pixels weighted by saturation and by closeness to
 * eye level, near-black and near-white counting little), and the result is the average of the
 * pixels of that hue and its neighbours. A grey image gives its plain average.
 * @param {Uint8ClampedArray|number[]} data RGBA, row by row (ImageData.data).
 * @param {number} width
 * @param {number} height
 * @returns {{r:number, g:number, b:number}} 0-255, rounded.
 */
export function sampleGlowColor(data, width, height) {
  const bins = Array.from({ length: HUE_BINS }, () => ({ weight: 0, r: 0, g: 0, b: 0 }));
  const all = { weight: 0, r: 0, g: 0, b: 0 };
  const first = Math.floor(height * SKIP_TOP);
  const last = Math.max(first + 1, Math.ceil(height * (1 - SKIP_BOTTOM)));
  for (let y = first; y < Math.min(last, height); y += 1) {
    const eye = 1 - Math.min(1, Math.abs((y + 0.5) / height - EYE_LEVEL) * 2.5);
    for (let x = 0; x < width; x += 1) {
      const i = (y * width + x) * 4;
      if (data[i + 3] === 0) continue;
      const [r, g, b] = [data[i], data[i + 1], data[i + 2]];
      const { h, s, l } = pixelHsl(r, g, b);
      const tone = l < 0.08 || l > 0.92 ? 0.15 : 1;
      const weight = s * tone * (0.25 + eye);
      const bin = bins[Math.floor(h * HUE_BINS) % HUE_BINS];
      for (const target of [bin, all]) {
        const w = target === all ? 1 : weight;
        target.weight += w;
        target.r += r * w;
        target.g += g * w;
        target.b += b * w;
      }
    }
  }
  if (all.weight === 0) return GLOW_FALLBACK;
  // The strongest hue, counting its two neighbours, if the image has any real colour.
  let best = -1;
  let bestWeight = 0;
  for (let k = 0; k < HUE_BINS; k += 1) {
    const w = bins[(k + HUE_BINS - 1) % HUE_BINS].weight + bins[k].weight + bins[(k + 1) % HUE_BINS].weight;
    if (w > bestWeight) [best, bestWeight] = [k, w];
  }
  const source = bestWeight > all.weight * 0.05
    ? [best - 1, best, best + 1].map((k) => bins[(k + HUE_BINS) % HUE_BINS])
      .reduce((sum, bin) => ({ weight: sum.weight + bin.weight, r: sum.r + bin.r, g: sum.g + bin.g, b: sum.b + bin.b }))
    : all;
  return {
    r: Math.round(source.r / source.weight),
    g: Math.round(source.g / source.weight),
    b: Math.round(source.b / source.weight),
  };
}

/**
 * @param {{r:number, g:number, b:number}} rgb 0-255.
 * @returns {{h:number, s:number, l:number}} h in degrees, s and l in percent, to 0.1.
 */
export function rgbToHsl({ r, g, b }) {
  const tenth = (value) => Math.round(value * 10) / 10;
  const [rn, gn, bn] = [r / 255, g / 255, b / 255];
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const l = (max + min) / 2;
  const d = max - min;
  if (d === 0) return { h: 0, s: 0, l: tenth(l * 100) };
  const s = d / (1 - Math.abs(2 * l - 1));
  let h;
  if (max === rn) h = ((gn - bn) / d) % 6;
  else if (max === gn) h = (bn - rn) / d + 2;
  else h = (rn - gn) / d + 4;
  return { h: tenth((h * 60 + 360) % 360), s: tenth(s * 100), l: tenth(l * 100) };
}

const clamp = (value, { min, max }) => Math.min(max, Math.max(min, value));

/**
 * Keep the glow rich and moody: saturation and lightness clamped to GLOW_SATURATION and
 * GLOW_LIGHTNESS, the hue kept.
 * @param {{h:number, s:number, l:number}} hsl
 * @returns {{h:number, s:number, l:number}}
 */
export function toneGlow({ h, s, l }) {
  return { h, s: clamp(s, GLOW_SATURATION), l: clamp(l, GLOW_LIGHTNESS) };
}

/**
 * @param {{h:number, s:number, l:number}} hsl
 * @returns {string} A CSS colour, e.g. "hsl(352 45% 22%)".
 */
export function glowColor({ h, s, l }) {
  return `hsl(${Math.round(h)} ${Math.round(s)}% ${Math.round(l)}%)`;
}

/** Like the owner's reference: the halo by the frame leans a little warm, the glow a little cool
 * (a burgundy wall gives a rose halo and a crimson glow). Degrees, toward / away from orange. */
const HALO_WARM_SHIFT = 4;
const GLOW_COOL_SHIFT = 8;
const WARM_HUE = 30;

/** Move a hue up to `degrees` toward (positive) or away from (negative) warm orange. */
function towardWarm(h, degrees) {
  const toWarm = ((WARM_HUE - h + 540) % 360) - 180;
  const step = Math.sign(toWarm) * Math.min(Math.abs(degrees), Math.abs(toWarm)) * Math.sign(degrees);
  return (h + step + 360) % 360;
}

/**
 * The lightbox's three glow colours, matched to the owner's reference: a lighter, warmer, softer
 * halo hugging the frame (lightness ~32%), the glow itself (20-24%, saturation lifted 1.9x, 35-52%)
 * and a deep edge of the same hue (9%) before near-black.
 * @param {{h:number, s:number, l:number}} hsl The photo's colour, from rgbToHsl().
 * @returns {{halo:string, glow:string, deep:string}} CSS colours.
 */
export function glowPalette({ h, s, l }) {
  const glow = {
    h: towardWarm(h, -GLOW_COOL_SHIFT),
    s: Math.min(52, Math.max(GLOW_SATURATION.min, s * 1.9)),
    l: Math.min(24, Math.max(20, l * 0.6)),
  };
  const halo = { h: towardWarm(h, HALO_WARM_SHIFT), s: glow.s * 0.68, l: glow.l + 12 };
  const deep = { h: glow.h, s: Math.min(60, glow.s + 5), l: 9 };
  return { halo: glowColor(halo), glow: glowColor(glow), deep: glowColor(deep) };
}
