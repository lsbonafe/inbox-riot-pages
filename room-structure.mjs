/** @typedef {{name:string,material:string,position:number[],size:number[]}} Fitting */
/** Construction stays on fixed hidden surfaces; overhead routes follow real endpoints.
 * @param {ReturnType<import('./room-design.mjs').roomDesignPlan>} plan
 * @param {import('./room-design.mjs').RoomDesign} settings
 * @param {number[]|null} winch
 */
export function designFittings(plan, settings, winch = null) {
  /** @type {Fitting[]} */ const parts = [];
  /** @param {string} name @param {string} material @param {number[]} p @param {number[]} s */
  const box = (name, material, p, s) =>
    parts.push({ name, material, position: p, size: s });
  if (!plan.enabled) return parts;
  const { depth: d, width: w, height: h, hidden, railY: y } = plan;
  if (
    winch &&
    (winch.length !== 3 ||
      !winch.every(Number.isFinite) ||
      Math.abs(winch[0]) >= d / 2 ||
      winch[1] <= 0 ||
      winch[1] >= h ||
      Math.abs(winch[2]) >= w / 2)
  )
    throw Error("Invalid controller connection");
  if (hidden) {
    const length = hidden.end - hidden.start,
      center = (hidden.end + hidden.start) / 2;
    for (const sign of [-1, 1])
      box(
        "exposed backing",
        "substrate",
        [sign * (d / 2 - 0.1), h / 2, center],
        [0.2, h, length],
      );
    const border = settings.glass.surround,
      z = plan.glass.front - 0.08;
    if (border > 0) {
      for (const sign of [-1, 1]) {
        box(
          "cast concrete pier",
          "substrate",
          [sign * (d / 2 - border / 2), h / 2, z],
          [border, h, 0.42],
        );
        box(
          sign < 0 ? "concrete sill" : "concrete lintel",
          "substrate",
          [0, sign < 0 ? border / 2 : h - border / 2, z],
          [d - 2 * border, border, 0.42],
        );
      }
      box(
        "sill shadow joint",
        "dark",
        [0, border + 0.012, z - 0.215],
        [d - 2 * border, 0.024, 0.016],
      );
    }
  }
  if (settings.apparatus.enabled) {
    const x = d / 2 - 0.6,
      z = w / 2 - 0.32,
      end = winch ? winch[2] : -w / 2 + 0.6;
    // A service riser meets the horizontal ladder tray below the computing plane.
    box("service column", "dark", [x, y / 2, z], [0.14, y, 0.15]);
    for (const side of [-1, 1])
      box(
        "tray rail",
        "metal",
        [x + side * 0.12, y, (z + end) / 2],
        [0.035, 0.13, Math.abs(z - end) + 0.04],
      );
    const count = Math.max(1, Math.ceil(Math.abs(z - end) / 0.45));
    for (let i = 0; i <= count; i++) {
      const zz = end + ((z - end) * i) / count;
      box("tray rung", "metal", [x, y - 0.045, zz], [0.27, 0.025, 0.035]);
      if (i % 5 === 0) {
        box(
          "tray hanger",
          "metal",
          [x, y + (h - y) / 2, zz],
          [0.025, h - y, 0.035],
        );
        box("ceiling anchor", "dark", [x, h - 0.04, zz], [0.17, 0.08, 0.13]);
      }
    }
    for (const offset of [-0.055, 0, 0.055])
      box(
        "service trunk",
        "black",
        [x + offset, y + 0.005, (z + end) / 2],
        [0.028, 0.035, Math.max(0.035, Math.abs(z - end))],
      );
    if (winch) {
      box(
        "controller branch",
        "dark",
        [(x + winch[0]) / 2, y, end],
        [Math.max(0.065, Math.abs(x - winch[0])), 0.065, 0.09],
      );
      box(
        "controller feed",
        "dark",
        [winch[0], (y + winch[1]) / 2, end],
        [0.09, Math.abs(winch[1] - y) + 0.065, 0.09],
      );
    }
  }
  return parts;
}

/** An unfinished plaster edge is one continuous surface, not repeated paint stickers.
 * @param {ReturnType<import('./room-design.mjs').roomDesignPlan>} plan
 */
export function plasterBoundary(plan) {
  if (!plan.hidden) return [];
  const { start, end } = plan.hidden,
    h = plan.height,
    w = Math.min(0.65, (end - start) * 0.25);
  return [
    [0, 0],
    [h, 0],
    [h, w * 0.74],
    [h * 0.85, w * 0.73],
    [h * 0.84, w * 0.92],
    [h * 0.65, w * 0.85],
    [h * 0.64, w],
    [h * 0.39, w * 0.9],
    [h * 0.38, w * 0.72],
    [h * 0.14, w * 0.8],
    [h * 0.13, w * 0.68],
    [0, w * 0.68],
  ].map(([y, offset]) => [plan.depth / 2 - 0.208, y, start + offset]);
}
