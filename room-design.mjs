import { validateMaterials } from "./material-settings.mjs";
import { validateCRT } from "./crt-settings.mjs";
import { validateGlassOptics } from "./glass-optics.mjs";
/** @typedef {{enabled:boolean,materials:import('./material-settings.mjs').MaterialSettings,glass:{thickness:number,recess:number,rim:number,surround:number,crt:import('./crt-settings.mjs').CRTSettings,reflection:number,tint:string,mirrorVisitor:boolean,optics:import('./glass-optics.mjs').GlassOptics},construction:{enabled:boolean,width:number,clearance:number,finish:string,wear:number},apparatus:{enabled:boolean,railDrop:number,metal:string,shell:string,indicator:string}}} RoomDesign */
/** @param {RoomDesign} s */
export function validateRoomDesign(s) {
  if (
    !s ||
    typeof s.enabled !== "boolean" ||
    typeof s.glass?.mirrorVisitor !== "boolean" ||
    typeof s.construction?.enabled !== "boolean" ||
    typeof s.apparatus?.enabled !== "boolean"
  )
    throw Error("Invalid room design flags");
  validateMaterials(s.materials);
  validateGlassOptics(s.glass.optics);
  validateCRT(s.glass.crt);
  for (const [value, min, max] of [
    [s.glass?.thickness, 0.04, 0.2],
    [s.glass?.recess, 0.08, 0.4],
    [s.glass?.rim, 0.05, 0.18],
    [s.glass?.surround, 0, 1.2],
    [s.glass?.reflection, 0.02, 0.24],
    [s.construction.width, 0.5, 4],
    [s.construction.clearance, 0.4, 1],
    [s.construction.wear, 0, 0.5],
    [s.apparatus.railDrop, 0.42, 0.8],
  ])
    if (!Number.isFinite(value) || value < min || value > max)
      throw Error("Invalid room design dimension or intensity");
  for (const color of [
    s.glass.tint,
    s.construction.finish,
    s.apparatus.metal,
    s.apparatus.shell,
    s.apparatus.indicator,
  ])
    if (!/^#[0-9a-f]{6}$/i.test(color))
      throw Error("Invalid room design colour");
  return s;
}

/** Continuous glass edges and gaskets overlap the same four pane boundaries.
 * @param {ReturnType<typeof roomDesignPlan>} plan @param {RoomDesign['glass']} glass
 */
export function observationSections(plan, glass) {
  const { depth: d, height: h, glass: g } = plan,
    r = glass.rim + glass.surround;
  return [
    { axis: 1, center: [0, r], length: g.width },
    { axis: 1, center: [0, h - r], length: g.width },
    { axis: 0, center: [-d / 2 + r, h / 2], length: g.height },
    { axis: 0, center: [d / 2 - r, h / 2], length: g.height },
  ].map(({ axis, center, length }) => ({
    axis,
    gasket: {
      position: [...center, g.front - 0.007],
      size: axis === 1 ? [length, 0.02, 0.018] : [0.02, length, 0.018],
    },
    edge: {
      position: [...center, (g.front + g.back) / 2],
      size:
        axis === 1
          ? [length, 0.016, glass.thickness]
          : [0.016, length, glass.thickness],
    },
  }));
}

/** Cover the aperture without stretching edge pixels; prefer eye-height alignment where crop permits.
 * @param {number} width @param {number} height @param {number} videoWidth @param {number} videoHeight @param {number} eyeHeight @param {boolean} mirror
 */
export function observationVideoUV(
  width,
  height,
  videoWidth,
  videoHeight,
  eyeHeight,
  mirror,
) {
  if (
    ![width, height, videoWidth, videoHeight].every(
      (v) => Number.isFinite(v) && v > 0,
    ) ||
    !Number.isFinite(eyeHeight) ||
    typeof mirror !== "boolean"
  )
    throw Error("Invalid observation image dimensions");
  const scale = Math.max(width / videoWidth, height / videoHeight),
    x = width / (videoWidth * scale),
    y = height / (videoHeight * scale);
  return {
    repeat: [mirror ? -x : x, y],
    offset: [
      (1 - x) / 2 + (mirror ? x : 0),
      Math.max(0, Math.min(1 - y, 0.5 - eyeHeight / (videoHeight * scale))),
    ],
  };
}
/** Fixed physical zones; no view-dependent material or placement switches.
 * @param {number} width @param {number} depth @param {number} height @param {number} readerZ @param {RoomDesign} s
 */
export function roomDesignPlan(width, depth, height, readerZ, s) {
  validateRoomDesign(s);
  if (
    ![width, depth, height, readerZ].every(Number.isFinite) ||
    width < 8 ||
    depth < 8 ||
    height < 5 ||
    width > 30 ||
    depth > 30 ||
    height > 15
  )
    throw Error("Invalid design envelope");
  const front = width / 2 - 0.08,
    hiddenStart = Math.max(
      readerZ + s.construction.clearance,
      width / 2 - s.construction.width,
    );
  return {
    enabled: s.enabled,
    width,
    depth,
    height,
    readerZ,
    glass: {
      front,
      back: front + s.glass.thickness,
      image: front + s.glass.thickness + s.glass.recess,
      width: depth - 2 * (s.glass.rim + s.glass.surround),
      height: height - 2 * (s.glass.rim + s.glass.surround),
    },
    hidden:
      s.enabled && s.construction.enabled && hiddenStart < width / 2 - 0.3
        ? { start: hiddenStart, end: width / 2, side: depth / 2 }
        : null,
    railY: height - s.apparatus.railDrop,
  };
}
