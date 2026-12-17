/** @param {number} n */
export const clampLook = (n) => Math.max(-1, Math.min(1, n));
/** @typedef {{yaw:number,up:number,down:number,restPitch:number}} NeckSettings */
export const defaultNeck = Object.freeze({
  yaw: 105,
  up: 86,
  down: 57,
  restPitch: -8,
});
/** @param {NeckSettings} s */
export function validateNeck(s) {
  if (!s) throw Error("Missing neck configuration");
  for (const [
    key,
    min,
    max,
  ] of /** @type {[keyof NeckSettings,number,number][]} */ ([
    ["yaw", 90, 120],
    ["up", 60, 88],
    ["down", 40, 65],
    ["restPitch", -12, 0],
  ]))
    if (!Number.isFinite(s[key]) || s[key] < min || s[key] > max)
      throw Error("Invalid neck " + key);
  return s;
}
// Fade the desk's downward rest angle as the neck lifts, without crossing the pole.
/** @param {number} x @param {number} y @param {NeckSettings} [limits] */
export function lookAt(x, y, limits = defaultNeck) {
  const yaw = clampLook(x) * limits.yaw,
    vertical = clampLook(y);
  const rest =
    limits.restPitch *
    Math.cos((yaw * Math.PI) / 180) *
    (1 - Math.max(0, vertical));
  return {
    yaw,
    pitch: vertical * (vertical > 0 ? limits.up : limits.down) + rest,
  };
}

// Distances from the seated eye in focal lengths. Extend the ceiling while the floor stays under the chair.
export const room = Object.freeze({ radius: 7.2, floor: 1.25, ceiling: 6.25 });
/** @param {number} yaw @param {number} pitch */
export function sightline(yaw, pitch) {
  const rad = Math.PI / 180,
    forward = Math.cos(yaw * rad),
    right = Math.sin(yaw * rad);
  const slope = Math.tan(pitch * rad);
  const up = (slope * room.radius) / (slope > 0 ? room.ceiling : room.floor);
  if (Math.abs(up) >= Math.max(Math.abs(forward), Math.abs(right)))
    return up > 0 ? "ceiling" : "floor";
  if (Math.abs(right) >= Math.abs(forward)) return right > 0 ? "right" : "left";
  return forward > 0 ? "front" : "back";
}
