/** @typedef {{enabled:boolean,width:number,height:number,depth:number,centerHeight:number,along:number,ledgeLength:number,ledgeDepth:number}} ServiceSettings */
/** @param {ServiceSettings} s */
export function validateService(s) {
  if (!s || typeof s.enabled !== "boolean")
    throw Error("Invalid room service settings");
  for (const [
    key,
    min,
    max,
  ] of /** @type {[keyof ServiceSettings,number,number][]} */ ([
    ["width", 0.5, 1.1],
    ["height", 0.7, 1.4],
    ["depth", 0.025, 0.1],
    ["centerHeight", 0.9, 1.5],
    ["along", 0.5, 0.8],
    ["ledgeLength", 0.6, 1.3],
    ["ledgeDepth", 0.12, 0.23],
  ]))
    if (
      typeof s[key] !== "number" ||
      !Number.isFinite(s[key]) ||
      Number(s[key]) < min ||
      Number(s[key]) > max
    )
      throw Error("Invalid room service " + key);
  return s;
}
/** Fixed side-wall station, strictly behind the actual source reader camera.
 * @param {number} width @param {number} depth @param {number} readerZ @param {ServiceSettings} s
 */
export function serviceLayout(width, depth, readerZ, s) {
  validateService(s);
  if (![width, depth, readerZ].every(Number.isFinite))
    throw Error("Invalid service room coordinates");
  if (!s.enabled) return null;
  const z = width * 0.5 * s.along,
    near = z - s.width / 2,
    far = z + s.width / 2 + s.ledgeLength * 1.11,
    clearance = 0.4;
  // Smaller rooms may not have a naturally concealed zone; omit rather than fake visibility.
  if (near <= readerZ + clearance || far >= width / 2 - 0.3) return null;
  return {
    ...s,
    position: [depth / 2 - 0.006, s.centerHeight, z],
    readerZ,
    hiddenNear: near,
    hiddenFar: far,
    clearance,
    conduitLength: width / 2 - z - 0.045,
  };
}
