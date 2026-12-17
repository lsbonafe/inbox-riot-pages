/** @typedef {{enabled:boolean,count:number,cycleMs:number,seed:number,screenGap:number,spacing:number}} ObserverSettings */
/** @param {ObserverSettings} s */
export function validateObservers(s) {
  if (!s || typeof s.enabled !== "boolean" || s.count !== 4)
    throw Error("Configure exactly four observer puppets");
  for (const [
    key,
    min,
    max,
  ] of /** @type {[keyof ObserverSettings,number,number][]} */ ([
    ["cycleMs", 24000, 90000],
    ["seed", 0, 65535],
    ["screenGap", 2, 4],
    ["spacing", 1.3, 2.4],
  ])) {
    const v = s[key];
    if (typeof v !== "number" || !Number.isFinite(v) || v < min || v > max)
      throw Error("Invalid observers " + key);
  }
  if (!Number.isInteger(s.seed)) throw Error("Invalid observer seed");
  return s;
}
/** Fixed behind the actual reader, not hidden depending on the active viewpoint.
 * @param {number} width @param {number} depth @param {number} readerZ @param {ObserverSettings} s */
export function observerLayout(width, depth, readerZ, s) {
  validateObservers(s);
  if (![width, depth, readerZ].every(Number.isFinite) || width < 8 || depth < 8)
    throw Error("Invalid observer room");
  const spacing = Math.min(s.spacing, (width - 2) / 3),
    z = depth / 2 - s.screenGap;
  if (z - 0.7 <= readerZ + 0.5)
    throw Error("Observer chairs need fixed clearance behind the reader");
  return Array.from({ length: s.count }, (_, i) => ({
    id: i,
    x: (i - 1.5) * spacing,
    z: z + (i === 1 || i === 2 ? 0.25 : 0),
    yaw: [0.28, -0.18, 0.2, -0.3][i],
    scale: [1.02, 0.96, 1.05, 0.99][i],
  }));
}
const smooth = (/** @type {number} */ v) => {
  v = Math.max(0, Math.min(1, v));
  return v * v * (3 - 2 * v);
};
/** @param {number} time @param {number} id @param {ObserverSettings} settings @param {boolean} [reduced] */
export function observerPose(time, id, settings, reduced = false) {
  const loop = Math.floor(time / settings.cycleMs),
    fraction = (time % settings.cycleMs) / settings.cycleMs;
  const phase = fraction * 8,
    cue = Math.floor(phase),
    local = phase - cue;
  const envelope = smooth(local / 0.24) * smooth((1 - local) / 0.24);
  const turn = ((loop + settings.seed) % 2) * 2,
    actor = (id - turn + 4) % 4;
  const roles = [
    ["notes", "notes", "watch", "notes"],
    ["point", "nod", "watch", "notes"],
    ["listen", "whisper", "watch", "notes"],
    ["notes", "listen", "disagree", "watch"],
    ["notes", "notes", "listen", "whisper"],
    ["nod", "watch", "point", "notes"],
    ["whisper", "listen", "notes", "watch"],
    ["watch", "notes", "notes", "nod"],
  ];
  const action = reduced ? "watch" : roles[cue][actor];
  const t = time / 1000,
    weight = reduced ? 0 : envelope,
    neighbor = id % 2 === 0 ? 1 : -1;
  const speaking = ["point", "whisper", "disagree"].includes(action);
  return {
    action,
    weight,
    turn:
      (action === "whisper"
        ? neighbor * 0.9
        : action === "listen"
          ? neighbor * 0.55
          : action === "notes"
            ? 0.16 * Math.sin(id)
            : 0) * weight,
    nod:
      action === "nod"
        ? Math.sin(local * Math.PI * 5) * 0.11 * weight
        : action === "notes"
          ? 0.2 * weight
          : 0,
    shake:
      action === "disagree" ? Math.sin(local * Math.PI * 5) * 0.25 * weight : 0,
    lean:
      (action === "whisper"
        ? 0.075
        : action === "point"
          ? 0.04
          : action === "notes"
            ? 0.025
            : 0) * weight,
    point: action === "point" ? weight : 0,
    palm: action === "disagree" ? weight : 0,
    writing: action === "notes" ? weight : 0,
    stroke: reduced ? 0 : Math.sin(t * 11 + id) * 0.012 * weight,
    speech: speaking && weight > 0.25 ? (action === "whisper" ? 1 : 0) : -1,
    thought:
      action === "watch" && cue === 0 && actor === 2 && !reduced ? weight : 0,
    breath: reduced ? 0 : Math.sin(t * 0.8 + id * 1.9) * 0.004,
  };
}
/** Two rigid arm strips: the wrist remains reachable and the elbow keeps its bend.
 * @param {number[]} shoulder @param {number[]} target @param {number} upper @param {number} lower @param {number} side */
export function elbowJoint(shoulder, target, upper, lower, side) {
  const d = target.map((v, i) => v - shoulder[i]),
    actual = Math.hypot(...d);
  const length = Math.max(
    Math.abs(upper - lower) + 0.001,
    Math.min(upper + lower - 0.001, actual),
  );
  const axis = d.map((v) => v / (actual || 1)),
    along = (upper * upper - lower * lower + length * length) / (2 * length);
  let bend = [axis[1], -axis[0], 0];
  if (Math.hypot(...bend) < 0.01) bend = [1, 0, 0];
  const norm = Math.hypot(...bend),
    height = Math.sqrt(Math.max(0, upper * upper - along * along));
  return {
    elbow: shoulder.map(
      (v, i) => v + axis[i] * along + (bend[i] / norm) * height * side,
    ),
    wrist: shoulder.map((v, i) => v + axis[i] * length),
  };
}
