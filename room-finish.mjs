export const ART_METRES_PER_UNIT = 0.004;

/** @typedef {{enabled:boolean,seed:number,textureSize:number,tileMetres:number,wallGrain:number,floorGrain:number,floorReflectance:number,shadowStrength:number,wallColor:string,floorColor:string,trimColor:string,skirtingHeight:number,skirtingDepth:number}} RoomFinish */
/** @param {RoomFinish} s */
export function validateRoomFinish(s) {
  if (
    !s ||
    typeof s.enabled !== "boolean" ||
    !Number.isInteger(s.seed) ||
    s.seed < 0 ||
    s.seed > 0xffffffff
  )
    throw Error("Invalid room finish seed");
  if (![128, 256, 512].includes(s.textureSize))
    throw Error("Room finish exceeds texture budget");
  for (const k of /** @type {const} */ ([
    "wallColor",
    "floorColor",
    "trimColor",
  ]))
    if (!/^#[0-9a-f]{6}$/i.test(s[k]))
      throw Error("Invalid room finish colour");
  for (const [k, lo, hi] of /** @type {[keyof RoomFinish,number,number][]} */ ([
    ["tileMetres", 0.25, 2],
    ["wallGrain", 0, 0.08],
    ["floorGrain", 0, 0.08],
    ["floorReflectance", 0.5, 1],
    ["shadowStrength", 0, 0.35],
    ["skirtingHeight", 0.06, 0.2],
    ["skirtingDepth", 0.015, 0.08],
  ]))
    if (
      typeof s[k] !== "number" ||
      !Number.isFinite(s[k]) ||
      Number(s[k]) < lo ||
      Number(s[k]) > hi
    )
      throw Error("Invalid room finish " + k);
  return s;
}
/** @param {string} color */
export const finishRGB = (color) =>
  [1, 3, 5].map((i) => parseInt(color.slice(i, i + 2), 16));
/** @param {RoomFinish} s */
export const wallTone = (s) =>
  finishRGB(s.wallColor).map(
    (channel) => (channel * (1 - s.wallGrain / 2)) / 255,
  );
/** Shared immutable source bytes; each renderer owns its own GPU upload.
 * @param {RoomFinish} s @param {boolean} floor
 */
export function finishPixels(s, floor = false) {
  validateRoomFinish(s);
  const size = s.textureSize,
    data = new Uint8Array(size * size * 4),
    rgb = finishRGB(floor ? s.floorColor : s.wallColor),
    grain = floor ? s.floorGrain : s.wallGrain;
  let seed = (s.seed + (floor ? 7919 : 0)) >>> 0;
  const random = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  const cells = 16,
    patches = Array.from({ length: cells * cells }, random);
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const cx = (x / size) * cells,
        cy = (y / size) * cells,
        ix = Math.floor(cx),
        iy = Math.floor(cy),
        fx = cx - ix,
        fy = cy - iy;
      /** @param {number} a @param {number} b */
      const sample = (a, b) => patches[(b % cells) * cells + (a % cells)];
      const m =
        (sample(ix, iy) * (1 - fx) + sample(ix + 1, iy) * fx) * (1 - fy) +
        (sample(ix, iy + 1) * (1 - fx) + sample(ix + 1, iy + 1) * fx) * fy;
      const shade = 1 - grain * (0.65 * random() + 0.35 * m),
        i = (y * size + x) * 4;
      for (let c = 0; c < 3; c++) data[i + c] = Math.round(rgb[c] * shade);
      data[i + 3] = 255;
    }
  return data;
}
/** Source coordinates are Z-up and 250 units per metre.
 * @param {number[]} p @param {number[]} normal @param {{right:number[],front:number[]}} axes @param {RoomFinish} s
 */
export function finishUV(p, normal, axes, s) {
  const right = p[0] * axes.right[0] + p[1] * axes.right[1],
    front = p[0] * axes.front[0] + p[1] * axes.front[1];
  const side =
    Math.abs(normal[0] * axes.right[0] + normal[1] * axes.right[1]) > 0.5;
  return [
    ((side ? front : right) * ART_METRES_PER_UNIT) / s.tileMetres,
    ((Math.abs(normal[2]) > 0.5 ? front : p[2]) * ART_METRES_PER_UNIT) /
      s.tileMetres,
  ];
}
