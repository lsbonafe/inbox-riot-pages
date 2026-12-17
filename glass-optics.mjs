/** @typedef {{mode:string,ior:number,coating:number,attenuationDistance:number,reflectionSize:number,refreshMs:number}} GlassOptics */
/** @param {GlassOptics} s */
export function validateGlassOptics(s) {
  if (!s || !["overlay", "clear", "coated"].includes(s.mode))
    throw Error("Invalid glass optical mode");
  for (const [value, min, max] of [
    [s.ior, 1.3, 1.8],
    [s.coating, 0, 0.35],
    [s.attenuationDistance, 0.4, 10],
    [s.refreshMs, 120, 1000],
  ])
    if (!Number.isFinite(value) || value < min || value > max)
      throw Error("Invalid glass optical value");
  if (![256, 512, 1024].includes(s.reflectionSize))
    throw Error("Invalid glass reflection budget");
  return s;
}
/** @param {GlassOptics} settings @param {string|null} query */
export function selectGlassOptics(settings, query) {
  validateGlassOptics(settings);
  return {
    ...settings,
    mode:
      query && ["overlay", "clear", "coated"].includes(query)
        ? query
        : settings.mode,
  };
}
/** A fixed-eye off-axis capture covers precisely the glazing, independent of neck rotation.
 * @param {number[]} eye @param {{front:number,width:number,height:number}} glass @param {number} height @param {number} size @param {number} pixelBudget
 */
export function reflectionView(
  eye,
  glass,
  height,
  size,
  pixelBudget = Infinity,
) {
  if (
    eye.length !== 3 ||
    !eye.every(Number.isFinite) ||
    eye[2] >= glass.front ||
    ![256, 512, 1024].includes(size) ||
    !(pixelBudget >= 1) ||
    ![glass.width, glass.height, height].every(
      (n) => Number.isFinite(n) && n > 0,
    )
  )
    throw Error("Invalid reflection viewpoint");
  const distance = glass.front - eye[2],
    near = 0.05,
    scale = near / distance,
    targetHeight = Math.max(1, Math.round((size * glass.height) / glass.width)),
    resolution = Math.min(1, Math.sqrt(pixelBudget / (size * targetHeight)));
  return {
    eye: [eye[0], eye[1], 2 * glass.front - eye[2]],
    left: (-glass.width / 2 - eye[0]) * scale,
    right: (glass.width / 2 - eye[0]) * scale,
    bottom: ((height - glass.height) / 2 - eye[1]) * scale,
    top: ((height + glass.height) / 2 - eye[1]) * scale,
    near,
    far: distance + 40,
    width: Math.max(1, Math.floor(size * resolution)),
    height: Math.max(1, Math.floor(targetHeight * resolution)),
  };
}
/** @param {number} cosine @param {number} ior @param {number} coating */
export function glassReflectance(cosine, ior, coating = 0) {
  const base = ((ior - 1) / (ior + 1)) ** 2;
  const r = base + (1 - base) * coating;
  return r + (1 - r) * (1 - Math.max(0, Math.min(1, cosine))) ** 5;
}

/** Exit a parallel slab, then cross its rear air gap. Room-local metres.
 * @param {number[]} eye @param {number[]} point @param {number} ior @param {number} thickness @param {number} recess
 */
export function transmittedPoint(eye, point, ior, thickness, recess) {
  const delta = point.map((v, i) => v - eye[i]),
    length = Math.hypot(...delta),
    ray = delta.map((v) => v / length);
  if (!(ray[2] > 0) || ior < 1 || thickness <= 0 || recess <= 0)
    throw Error("Invalid transmitted ray");
  const inside = [
    ray[0] / ior,
    ray[1] / ior,
    Math.sqrt(1 - (ray[0] ** 2 + ray[1] ** 2) / ior ** 2),
  ];
  return point.map(
    (v, i) =>
      v + (inside[i] * thickness) / inside[2] + (ray[i] * recess) / ray[2],
  );
}
/** Cover all transmitted corner rays without smearing edge texels.
 * @param {number[]} eye @param {{front:number,width:number,height:number}} g @param {number} height
 * @param {{ior:number}} optics @param {number} thickness @param {number} recess
 */
export function transmissionCoverage(
  eye,
  g,
  height,
  optics,
  thickness,
  recess,
) {
  const points = [];
  for (const x of [-g.width / 2, g.width / 2])
    for (const y of [(height - g.height) / 2, (height + g.height) / 2])
      points.push(
        transmittedPoint(eye, [x, y, g.front], optics.ior, thickness, recess),
      );
  return [
    Math.max(...points.map((p) => Math.abs(p[0]))) * 2.002,
    Math.max(...points.map((p) => Math.abs(p[1] - height / 2))) * 2.002,
  ];
}
