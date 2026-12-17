/** @typedef {{enabled:boolean,seed:number,columns:number,rows:number,textureSize:number,blink:boolean,blinkPeriodMs:number}} CeilingSettings */
/** @typedef {{x:number,z:number,width:number,depth:number,hero:boolean,kind:number,phase:number}} CircuitModule */
/** @param {CeilingSettings} s */
export function validateCeiling(s) {
  if (!s || typeof s.enabled !== "boolean" || typeof s.blink !== "boolean")
    throw Error("Invalid ceiling switches");
  for (const [
    key,
    min,
    max,
  ] of /** @type {[keyof CeilingSettings,number,number][]} */ ([
    ["seed", 0, 4294967295],
    ["columns", 4, 10],
    ["rows", 4, 10],
    ["textureSize", 512, 2048],
    ["blinkPeriodMs", 1800, 12000],
  ])) {
    const n = Number(s[key]);
    if (
      typeof s[key] !== "number" ||
      !Number.isInteger(n) ||
      n < min ||
      n > max
    )
      throw Error("Invalid ceiling " + key);
  }
  if (s.columns % 2 || s.rows % 2)
    throw Error("Ceiling grid must have even dimensions");
  if (Math.log2(s.textureSize) % 1)
    throw Error("Ceiling texture must be a power of two");
  return s;
}
/** Stable layout; the central processor occupies exactly four grid cells.
 * @param {number} width @param {number} depth @param {CeilingSettings} settings
 * @param {{minX:number,maxX:number,minZ:number,maxZ:number}|{minX:number,maxX:number,minZ:number,maxZ:number}[]} [reserved]
 * @returns {CircuitModule[]}
 */
export function ceilingLayout(width, depth, settings, reserved) {
  const s = validateCeiling(settings);
  if (![width, depth].every((n) => Number.isFinite(n) && n >= 8 && n <= 30))
    throw Error("Invalid ceiling dimensions");
  let seed = s.seed >>> 0;
  const random = () =>
    (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  const dx = (width - 0.8) / s.columns,
    dz = (depth - 0.8) / s.rows;
  const modules = [];
  for (let row = 0; row < s.rows; row++)
    for (let col = 0; col < s.columns; col++) {
      if (
        Math.abs(col + 0.5 - s.columns / 2) < 1 &&
        Math.abs(row + 0.5 - s.rows / 2) < 1
      )
        continue;
      modules.push({
        x: (col + 0.5 - s.columns / 2) * dx,
        z: (row + 0.5 - s.rows / 2) * dz,
        width: dx * 0.83,
        depth: dz * 0.83,
        hero: false,
        kind: Math.floor(random() * 3),
        phase: random(),
      });
    }
  modules.push({
    x: 0,
    z: 0,
    width: dx * 1.83,
    depth: dz * 1.83,
    hero: true,
    kind: 0,
    phase: random(),
  });
  const reservations = !reserved
    ? []
    : Array.isArray(reserved)
      ? reserved
      : [reserved];
  for (const r of reservations) {
    if (
      !Object.values(r).every(Number.isFinite) ||
      r.minX >= r.maxX ||
      r.minZ >= r.maxZ
    )
      throw Error("Invalid ceiling mounting reservation");
  }
  return modules.filter((m) =>
    reservations.every(
      (r) =>
        m.x + m.width / 2 < r.minX ||
        m.x - m.width / 2 > r.maxX ||
        m.z + m.depth / 2 < r.minZ ||
        m.z - m.depth / 2 > r.maxZ,
    ),
  );
}
/** Small asynchronous activity, never a full-panel flash. Reduced motion is steady.
 * @param {number} timeMs @param {number} phase @param {number} periodMs @param {boolean} steady
 */
export function indicatorLevel(timeMs, phase, periodMs, steady) {
  if (steady) return 0.65;
  const cycle =
    (((timeMs / (periodMs * (1 + phase * 0.7)) + phase) % 1) + 1) % 1;
  const distance = Math.abs(cycle - 0.5);
  return 0.12 + 0.88 * Math.max(0, 1 - distance / 0.12) ** 2;
}
