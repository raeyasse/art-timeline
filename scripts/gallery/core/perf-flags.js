// Dev-only performance switches, read from the page's query string. They only apply together
// with ?debug, so the shipped site never changes. Used to find what costs frames on a device.

const ALLOWED_PIXEL_RATIOS = [1, 1.5, 2];
const OFF = "0";

/**
 * The shipped behaviour: shipped pixel ratio cap, antialias, reflections and the baked laylight
 * on. `areaLights` only matters with `bake: false`, which brings back the live area lights.
 */
export const DEFAULT_PERF_FLAGS = Object.freeze({
  debug: false, pixelRatio: null, antialias: true, areaLights: true, environment: true, bake: true,
});

/**
 * Parse ?debug and its switches: &dpr=1|1.5|2, &aa=0, &area=0, &env=0, &bake=0.
 * @param {string} search The query string, e.g. location.search.
 * @returns {{debug:boolean, pixelRatio:number|null, antialias:boolean, areaLights:boolean, environment:boolean,
 *   bake:boolean}} `pixelRatio` null means the shipped cap; `bake` false (A/B check, SPEC-14) uses the live
 *   area lights instead of the baked laylight.
 */
export function parsePerfFlags(search) {
  const params = new URLSearchParams(search);
  if (!params.has("debug")) return { ...DEFAULT_PERF_FLAGS };
  const ratio = Number(params.get("dpr"));
  return {
    debug: true,
    pixelRatio: ALLOWED_PIXEL_RATIOS.includes(ratio) ? ratio : null,
    antialias: params.get("aa") !== OFF,
    areaLights: params.get("area") !== OFF,
    environment: params.get("env") !== OFF,
    bake: params.get("bake") !== OFF,
  };
}
