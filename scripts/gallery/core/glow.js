// The lightbox's ambient glow (owner): one colour sampled from a photo, toned into a rich, dark
// range, behind the photo as a radial gradient. Pure: pixels in, a CSS colour out.

/** Rows above this share of the image are skipped: bright ceilings would wash the colour out. */
export const SKIP_TOP = 0.25;
/** The toned glow stays inside these ranges (percent). */
export const GLOW_SATURATION = Object.freeze({ min: 35, max: 55 });
export const GLOW_LIGHTNESS = Object.freeze({ min: 18, max: 28 });
/** Used when nothing could be sampled: a warm, dark neutral. */
export const GLOW_FALLBACK = Object.freeze({ r: 74, g: 62, b: 52 });

/**
 * A dominant colour from RGBA pixels: the average below the top SKIP_TOP of the image, each pixel
 * weighted by its own saturation (plus a little), so colourful areas lead and greys follow.
 * @param {Uint8ClampedArray|number[]} data RGBA, row by row (ImageData.data).
 * @param {number} width
 * @param {number} height
 * @returns {{r:number, g:number, b:number}} 0-255, rounded.
 */
export function sampleGlowColor(data, width, height) {
  let r = 0;
  let g = 0;
  let b = 0;
  let total = 0;
  for (let y = Math.floor(height * SKIP_TOP); y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const i = (y * width + x) * 4;
      if (data[i + 3] === 0) continue;
      const max = Math.max(data[i], data[i + 1], data[i + 2]);
      const min = Math.min(data[i], data[i + 1], data[i + 2]);
      const weight = (max === 0 ? 0 : (max - min) / max) + 0.1;
      r += data[i] * weight;
      g += data[i + 1] * weight;
      b += data[i + 2] * weight;
      total += weight;
    }
  }
  if (total === 0) return GLOW_FALLBACK;
  return { r: Math.round(r / total), g: Math.round(g / total), b: Math.round(b / total) };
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
