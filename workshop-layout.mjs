import { validateService } from "./service-layout.mjs";
import { validateRoomFinish } from "./room-finish.mjs";
/** @typedef {{preset:string,seed:number,textureSize:number,wear:number,paperCount:number,paperDisplay:string,ambient:number,keyLight:number,service:import("./service-layout.mjs").ServiceSettings}} Environment */
/** @param {Environment} s */
export function validateEnvironment(s) {
  if (!s || !["original", "workshop"].includes(s.preset))
    throw Error("Unknown writer environment");
  if (!Number.isInteger(s.seed) || s.seed < 0 || s.seed > 0xffffffff)
    throw Error("Invalid environment seed");
  if (![512, 1024].includes(s.textureSize))
    throw Error("Invalid surface budget");
  for (const key of /** @type {const} */ (["wear", "ambient", "keyLight"]))
    if (
      !Number.isFinite(s[key]) ||
      s[key] < 0 ||
      s[key] > (key === "wear" ? 1 : 4)
    )
      throw Error("Invalid environment " + key);
  if (!Number.isInteger(s.paperCount) || s.paperCount < 2 || s.paperCount > 8)
    throw Error("Invalid workshop paper count");
  if (!["floor", "leaning-proof"].includes(s.paperDisplay))
    throw Error("Invalid paper display");
  validateService(s.service);
  return s;
}
/** @param {Environment} s @param {string|null} query */
export function selectEnvironment(s, query) {
  validateEnvironment(s);
  return {
    ...s,
    preset: query === "workshop" || query === "original" ? query : s.preset,
  };
}
/** @param {number} seed */
export function workshopRandom(seed) {
  let value = seed >>> 0;
  return () => {
    value = (Math.imul(value, 1664525) + 1013904223) >>> 0;
    return value / 4294967296;
  };
}
/** Metres, room-local axes. The screen is the positive-Z wall. No pose-dependent layout.
 * @param {number} width @param {number} depth @param {number} height @param {Environment} settings
 * @param {import("./room-finish.mjs").RoomFinish} finish
 * @param {import('./room-structure.mjs').Fitting[]} [fittings]
 */
export function workshopLayout(
  width,
  depth,
  height,
  settings,
  finish,
  fittings = [],
) {
  validateEnvironment(settings);
  validateRoomFinish(finish);
  if (
    ![width, depth, height].every(Number.isFinite) ||
    width < 8 ||
    depth < 8 ||
    height < 5
  )
    throw Error("Workshop needs a bounded room");
  const trimHeight = finish.skirtingHeight,
    trimDepth = finish.skirtingDepth;
  const x = depth / 2,
    z = width / 2,
    random = workshopRandom(settings.seed);
  /** @type {{name:string,material:string,position:number[],size:number[]}[]} */
  const structure = [];
  /** @param {string} name @param {string} material @param {number[]} position @param {number[]} size */
  const box = (name, material, position, size) =>
    structure.push({ name, material, position, size });
  for (const side of [-1, 1]) {
    box(
      "ceiling bearing",
      "steel",
      [0, height - 0.23, side * (z - 0.1)],
      [depth, 0.14, 0.2],
    );
    box(
      "ceiling bearing",
      "steel",
      [side * (x - 0.1), height - 0.23, 0],
      [0.2, 0.14, width - 0.4],
    );
    box(
      "base joint",
      "plinth",
      [0, trimHeight / 2, side * (z - trimDepth / 2)],
      [depth, trimHeight, trimDepth],
    );
    box(
      "base joint",
      "plinth",
      [side * (x - trimDepth / 2), trimHeight / 2, 0],
      [trimDepth, trimHeight, width - 2 * trimDepth],
    );
    box(
      "diffuser housing",
      "steel",
      [side * (x - 0.36), height - 0.31, 0],
      [0.18, 0.12, width - 0.9],
    );
    box(
      "diffuser",
      "light",
      [side * (x - 0.36), height - 0.375, 0],
      [0.105, 0.012, width - 1.1],
    );
    for (const other of [-1, 1])
      box(
        "corner seam",
        "plinth",
        [side * (x - 0.018), height / 2, other * (z - 0.018)],
        [0.036, height, 0.036],
      );
    for (let n = 0; n < 8; n++) {
      const p = (n / 7 - 0.5) * (depth - 0.7);
      box(
        "bearing bracket",
        "steel",
        [p, height - 0.4, side * (z - 0.08)],
        [0.11, 0.32, 0.16],
      );
      box(
        "bracket bolt",
        "bolt",
        [p, height - 0.49, side * (z - 0.167)],
        [0.04, 0.04, 0.016],
      );
    }
  }
  box("screen sill channel", "steel", [0, 0.16, z - 0.09], [depth, 0.19, 0.18]);
  box("screen sill cap", "dark", [0, 0.26, z - 0.125], [depth, 0.018, 0.25]);
  box(
    "screen service riser",
    "steel",
    [x - 0.19, height / 2, z - 0.045],
    [0.15, height, 0.09],
  );
  for (let y = 0.6; y < height - 0.3; y += 1.2)
    box("service clamp", "bolt", [x - 0.19, y, z - 0.1], [0.2, 0.045, 0.03]);
  const origin = [depth / 2 - 1.75, 0, z - 2.3];
  /** @type {{kind:string,position:number[],size:number[],rotation:number,lean:boolean}[]} */
  const waste = [];
  for (let i = 0; i < settings.paperCount; i++) {
    const narrow = i % 3 === 2;
    waste.push({
      kind: narrow ? "offcut" : "proof",
      lean: i === 0 && settings.paperDisplay === "leaning-proof",
      position: [
        i === 0 && settings.paperDisplay === "leaning-proof"
          ? depth / 2 - 0.028
          : origin[0] + (i % 3) * 0.58 + random() * 0.02,
        0,
        origin[2] - Math.floor(i / 3) * 0.43 + random() * 0.02,
      ],
      size: [
        narrow ? 0.1 : (i === 0 ? 0.58 : 0.38) + random() * 0.025,
        0.022 + random() * 0.025,
        (i === 0 ? 0.43 : 0.29) + random() * 0.025,
      ],
      rotation: (random() - 0.5) * 0.5,
    });
  }
  for (const item of waste.filter((item) => item.lean)) {
    const backing = fittings.find(
      (part) =>
        part.name === "exposed backing" &&
        part.position[0] > 0 &&
        part.size[2] > item.size[0],
    );
    if (backing) {
      item.position[0] = backing.position[0] - backing.size[0] / 2 - 0.003;
      const margin = (backing.size[2] - item.size[0]) / 2;
      item.position[2] = Math.max(
        backing.position[2] - margin,
        Math.min(backing.position[2] + margin, item.position[2]),
      );
    }
  }
  return { structure, waste, origin, width, depth, height };
}
