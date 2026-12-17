/** @typedef {{enabled:boolean,controllerDrop:number,printerHeight:number,printerDepth:number,printerMargin:number,printerMinWidth:number}} MachinerySettings */
/** @param {MachinerySettings} s */
export function validateMachinery(s) {
  if (!s || typeof s.enabled !== "boolean")
    throw Error("Invalid suspension machinery switch");
  for (const [
    key,
    min,
    max,
  ] of /** @type {[keyof MachinerySettings,number,number][]} */ ([
    ["controllerDrop", 0.4, 0.9],
    ["printerHeight", 0.25, 0.65],
    ["printerDepth", 0.4, 1],
    ["printerMargin", 0.15, 0.5],
    ["printerMinWidth", 0.8, 2],
  ]))
    if (
      typeof s[key] !== "number" ||
      !Number.isFinite(s[key]) ||
      Number(s[key]) < min ||
      Number(s[key]) > max
    )
      throw Error("Invalid suspension machinery " + key);
  return s;
}
/** @param {number[][]} points */
function checkPoints(points) {
  if (
    !points.length ||
    points.length > 16 ||
    points.some((p) => p.length !== 3 || !p.every(Number.isFinite))
  )
    throw Error("Invalid machinery attachments");
}
/** @param {number[][]} points @param {number} height @param {MachinerySettings} s */
export function controllerPlan(points, height, s) {
  checkPoints(points);
  validateMachinery(s);
  if (
    !Number.isFinite(height) ||
    points.some((p) => p[1] >= height - s.controllerDrop)
  )
    throw Error("No headroom for puppet controller");
  const xs = points.map((p) => p[0]),
    zs = points.map((p) => p[2]);
  const center = [
    (Math.min(...xs) + Math.max(...xs)) / 2,
    height - s.controllerDrop,
    (Math.min(...zs) + Math.max(...zs)) / 2,
  ];
  return {
    center,
    width: Math.max(0.8, Math.max(...xs) - Math.min(...xs) + 0.45),
    depth: Math.max(0.9, Math.max(...zs) - Math.min(...zs) + 0.45),
    height: s.controllerDrop,
    outlets: points.map((p) => [p[0], center[1], p[2]]),
  };
}
/** Preserve the source rig's actual anchor positions; the machine fits around them.
 * @param {number[][]} anchors @param {number} azimuth @param {MachinerySettings} s
 */
export function printerPlan(anchors, azimuth, s) {
  checkPoints(anchors);
  validateMachinery(s);
  if (!Number.isFinite(azimuth)) throw Error("Invalid printer orientation");
  const a = (azimuth * Math.PI) / 180,
    right = [Math.cos(a), 0, -Math.sin(a)],
    normal = [Math.sin(a), 0, Math.cos(a)];
  const along = anchors.map((p) => p[0] * right[0] + p[2] * right[2]);
  const min = Math.min(...along),
    max = Math.max(...along),
    mid = (min + max) / 2;
  const height = anchors[0][1],
    depth = anchors[0][0] * normal[0] + anchors[0][2] * normal[2];
  if (
    anchors.some(
      (p) =>
        Math.abs(p[1] - height) > 0.01 ||
        Math.abs(p[0] * normal[0] + p[2] * normal[2] - depth) > 0.01,
    )
  )
    throw Error("Printer outlets must share the source suspension rail");
  const center = [
    right[0] * mid + normal[0] * depth,
    height,
    right[2] * mid + normal[2] * depth,
  ];
  return {
    center,
    right,
    normal,
    width: Math.max(s.printerMinWidth, max - min + 2 * s.printerMargin),
    outlets: anchors.map((p, i) => [
      along[i] - mid,
      p[1] - height,
      p[0] * normal[0] + p[2] * normal[2] - depth,
    ]),
  };
}
