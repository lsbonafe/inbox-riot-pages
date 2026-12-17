export const PRESENTATION = Object.freeze({
  shape: ["rectangle", "oval", "circle", "arch"],
  finish: [
    "original",
    "oak",
    "walnut",
    "brass",
    "steel",
    "ink",
    "paper",
    "linen",
    "acrylic",
  ],
  format: [
    "original",
    "matted",
    "flush",
    "float",
    "shadowbox",
    "polaroid",
    "pinned",
  ],
  glazing: ["none", "glass"],
});
export const MOUNT_TYPES = Object.freeze([
  "frame",
  "print",
  "note",
  "tape",
  "object",
]);
/** @typedef {{shape?:string,finish?:string,format?:string,glazing?:string,ratio?:number}} Presentation */
/** @param {Presentation | undefined} value */
export function validatePresentation(value) {
  if (value === undefined) return;
  if (!value || typeof value !== "object")
    throw Error("Invalid artwork presentation");
  for (const [key, allowed] of Object.entries(PRESENTATION)) {
    const field = value[/** @type {keyof Presentation} */ (key)];
    if (field !== undefined && !allowed.includes(/** @type {string} */ (field)))
      throw Error("Invalid artwork " + key);
  }
  if (
    Object.keys(value).some(
      (key) => !(key in PRESENTATION) && key !== "ratio",
    ) ||
    (value.ratio !== undefined &&
      (!Number.isFinite(value.ratio) || value.ratio < 0.4 || value.ratio > 3))
  )
    throw Error("Invalid artwork presentation ratio or field");
  if (value.shape === "circle" && value.ratio !== 1)
    throw Error("Circular mounts need a square outer ratio");
}
/** @param {Presentation | undefined} value */
export function presentationFor(value) {
  validatePresentation(value);
  return {
    shape: value?.shape || "rectangle",
    finish: value?.finish || "original",
    format: value?.format || "original",
    glazing: value?.glazing || "none",
  };
}

/** @param {string|undefined} shape @param {number} x @param {number} width @param {number} height */
export function suspensionOffset(shape, x, width, height) {
  if (!["oval", "circle", "arch"].includes(shape || "")) return 0;
  const radius = height * (shape === "arch" ? 0.3 : 0.5);
  return radius * (1 - Math.sqrt(Math.max(0, 1 - (x / (width / 2)) ** 2)));
}

// Declared estimates for reproduction mounts, not measurements of museum originals.
export const MOUNT_DENSITIES = Object.freeze({
  oak: { surfaceDensity: 0.65, edgeDensity: 0.35 },
  walnut: { surfaceDensity: 0.85, edgeDensity: 0.5 },
  brass: { surfaceDensity: 1, edgeDensity: 0.85 },
  steel: { surfaceDensity: 0.6, edgeDensity: 0.55 },
  ink: { surfaceDensity: 0.7, edgeDensity: 0.3 },
  linen: { surfaceDensity: 0.5, edgeDensity: 0.25 },
  acrylic: { surfaceDensity: 2.4, edgeDensity: 0.05 },
});
