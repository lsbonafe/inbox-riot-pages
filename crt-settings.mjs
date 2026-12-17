/** @typedef {{enabled:boolean,curvature:number,scanlines:number,grain:number,brightness:number}} CRTSettings */
/** @param {CRTSettings} s */
export function validateCRT(s) {
  if (!s || typeof s.enabled !== "boolean") throw Error("Invalid CRT flag");
  for (const [value, min, max] of [
    [s.curvature, 0, 0.15],
    [s.scanlines, 120, 480],
    [s.grain, 0, 0.04],
    [s.brightness, 0.4, 1],
  ])
    if (!Number.isFinite(value) || value < min || value > max)
      throw Error("Invalid CRT setting");
  return s;
}
