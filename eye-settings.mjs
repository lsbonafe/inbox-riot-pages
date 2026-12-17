/** @typedef {{enabled:boolean,maxFaces:number,fps:number,maxWidth:number,staleMs:number}} EyeSettings */
/** @param {EyeSettings} s */
export function validateEyes(s) {
  if (!s || typeof s.enabled !== "boolean")
    throw Error("Invalid eye effect flag");
  for (const [v, min, max] of [
    [s.maxFaces, 1, 4],
    [s.fps, 5, 15],
    [s.maxWidth, 320, 640],
    [s.staleMs, 100, 300],
  ])
    if (!Number.isInteger(v) || v < min || v > max)
      throw Error("Invalid eye effect limit");
  return s;
}
