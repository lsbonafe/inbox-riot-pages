/** @typedef {{width: number, height: number}} Size */
/** @typedef {Size & {left: number, top: number}} Rect */
/**
 * Place a rotated label on the object's local vertical axis, then keep it in view.
 * @param {Rect} anchor Transformed viewport bounds.
 * @param {Size} object Untransformed dimensions.
 * @param {Size} label Rendered label dimensions.
 * @param {number} angle Object rotation in radians.
 * @param {Size} viewport
 */
export function placeArtworkLabel(anchor, object, label, angle, viewport) {
  const gap = 12,
    c = Math.cos(angle),
    s = Math.sin(angle);
  const scale =
    anchor.width / (Math.abs(c) * object.width + Math.abs(s) * object.height);
  const halfHeight = (object.height * scale) / 2;
  const cx = anchor.left + anchor.width / 2,
    cy = anchor.top + anchor.height / 2;
  const corners = [-label.width / 2, label.width / 2].flatMap((x) =>
    [0, label.height].map((y) => ({ x: c * x - s * y, y: s * x + c * y })),
  );
  const minX = Math.min(...corners.map((p) => p.x)),
    maxX = Math.max(...corners.map((p) => p.x));
  const minY = Math.min(...corners.map((p) => p.y)),
    maxY = Math.max(...corners.map((p) => p.y));
  let x = cx - s * (halfHeight + gap),
    y = cy + c * (halfHeight + gap);
  if (y + maxY > viewport.height - gap) {
    x = cx + s * (halfHeight + gap + label.height);
    y = cy - c * (halfHeight + gap + label.height);
  }
  x = Math.max(gap - minX, Math.min(viewport.width - gap - maxX, x));
  y = Math.max(gap - minY, Math.min(viewport.height - gap - maxY, y));
  return { left: x - label.width / 2, top: y };
}
