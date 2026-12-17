/** @typedef {{x:number,y:number}} Point */
/** @typedef {{width:number,height:number}} Size */
/**
 * Shared projection for a source-local contact, pivot, hardware or mass point.
 * Box is the image content box after border/padding; object-fit is contain.
 * @param {Point} point @param {Size} source @param {Size & Point} box
 */
export function sourcePointInBox(point, source, box) {
  if (
    ![source.width, source.height, box.width, box.height].every(
      (v) => Number.isFinite(v) && v > 0,
    )
  )
    throw Error("Invalid source/display dimensions");
  const scale = Math.min(box.width / source.width, box.height / source.height);
  return {
    x:
      box.x +
      (box.width - source.width * scale) / 2 +
      point.x * source.width * scale,
    y:
      box.y +
      (box.height - source.height * scale) / 2 +
      point.y * source.height * scale,
  };
}
/** @param {Point} point @param {Point} pivot @param {Point} translation @param {number} angle */
export function projectAttachedPoint(point, pivot, translation, angle) {
  const x = point.x - pivot.x,
    y = point.y - pivot.y,
    c = Math.cos(angle),
    s = Math.sin(angle);
  return {
    x: translation.x + pivot.x + c * x - s * y,
    y: translation.y + pivot.y + s * x + c * y,
  };
}
/** @param {Point} pivot @param {Point} centerOfMass */
export function restingAngle(pivot, centerOfMass) {
  return Math.atan2(centerOfMass.x - pivot.x, centerOfMass.y - pivot.y);
}
