/** @typedef {{mode:'black'|'surface'|'baseline', blackColor:string, concreteTint:string, repeatMetres:number, normalStrength:number, reflectionStrength:number, edgeRadius:number}} MaterialSettings */
/** @param {MaterialSettings} s */
export function validateMaterials(s) {
  if (!s || !["black", "surface", "baseline"].includes(s.mode))
    throw Error("Invalid room material mode");
  if (!/^#[0-9a-f]{6}$/i.test(s.concreteTint))
    throw Error("Invalid concrete tint");
  if (!/^#[0-9a-f]{6}$/i.test(s.blackColor))
    throw Error("Invalid black construction colour");
  for (const [value, min, max] of [
    [s.repeatMetres, 2, 8],
    [s.normalStrength, 0, 2],
    [s.reflectionStrength, 0, 1],
    [s.edgeRadius, 0.001, 0.02],
  ])
    if (!Number.isFinite(value) || value < min || value > max)
      throw Error("Invalid room material setting");
  return s;
}

/** @param {MaterialSettings} s @param {string|null} mode */
export function selectMaterials(s, mode) {
  return validateMaterials({
    ...s,
    mode:
      mode === "black" || mode === "baseline" || mode === "surface"
        ? mode
        : s.mode,
  });
}
