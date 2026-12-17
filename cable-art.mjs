import { projectWorld } from "./vendor/operator-scene/screen-room-lighting.js";
import { add3, mul3, plugBasis } from "./cable-geometry.mjs";
import { plugVertices } from "./cable-mesh.mjs";

function tracePortLead(ctx, port, exit, next) {
  const dx = exit[0] - port[0],
    dy = exit[1] - port[1],
    tx = next[0] - exit[0],
    ty = next[1] - exit[1],
    reach = (Math.hypot(dx, dy) * 0.42) / (Math.hypot(tx, ty) || 1);
  ctx.beginPath();
  ctx.lineWidth = 3.2;
  ctx.moveTo(...port);
  ctx.lineTo(port[0] + dx * 0.24, port[1] + dy * 0.24);
  ctx.stroke();
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(...port);
  ctx.bezierCurveTo(
    port[0] + dx * 0.58,
    port[1] + dy * 0.58,
    exit[0] - tx * reach,
    exit[1] - ty * reach,
    ...exit,
  );
}

function roundFold(point, index, projected) {
  if (index === 0 || index === projected.length - 1) return point;
  const before = projected[index - 1],
    after = projected[index + 1];
  const [dx, dy] = point.map((value, axis) => value - before[axis]);
  const [ex, ey] = after.map((value, axis) => value - point[axis]);
  const cosine =
    (dx * ex + dy * ey) / (Math.hypot(dx, dy) * Math.hypot(ex, ey) || 1);
  // Ease sharp reversals toward the neighboring span before drawing the bend.
  const round = Math.min(1, Math.max(0, (-cosine - 0.35) / 0.25));
  return point.map(
    (value, axis) => value + ((before[axis] + after[axis]) / 2 - value) * round,
  );
}

/** Paint the cable above the scene using the same particles as its shadow. */
export function drawCable(ctx, geometry, points, connected) {
  if (!points?.length) return;
  const camera = geometry.table.projection;
  const projected = points.map((point) => projectWorld(point, camera));
  const [first, ...rest] = projected.map(roundFold);

  ctx.save();
  ctx.strokeStyle = geometry.cable.color ?? "#080909";
  ctx.fillStyle = geometry.cable.plugColor ?? "#080909";
  ctx.lineWidth = 2;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  const port = geometry.cable.port;
  if (port) tracePortLead(ctx, port, first, rest[0] ?? first);
  else {
    ctx.beginPath();
    ctx.moveTo(...first);
  }
  // Join the projected segments tangentially while keeping both endpoints fixed.
  for (let i = 0; i < rest.length - 1; i++) {
    const [x, y] = rest[i];
    const [nextX, nextY] = rest[i + 1];
    ctx.quadraticCurveTo(x, y, (x + nextX) / 2, (y + nextY) / 2);
  }
  if (rest.length) ctx.lineTo(...rest.at(-1));
  ctx.stroke();

  const vertices = plugVertices(points, camera);
  for (const face of [
    [0, 1, 2, 3],
    [0, 4, 5, 1],
    [1, 5, 6, 2],
    [2, 6, 7, 3],
    [3, 7, 4, 0],
    [4, 7, 6, 5],
  ]) {
    ctx.beginPath();
    for (const [i, index] of face.entries()) {
      const q = projectWorld(vertices[index], camera);
      if (i) ctx.lineTo(...q);
      else ctx.moveTo(...q);
    }
    ctx.closePath();
    ctx.fill();
  }
  if (!connected) {
    const end = points.at(-1);
    const basis = plugBasis(points, camera);
    ctx.strokeStyle = "#73776f";
    ctx.lineWidth = 1.25;
    for (const side of [-1, 1]) {
      const a = add3(
          end,
          add3(mul3(basis.up, 6), mul3(basis.right, side * 2.3)),
        ),
        b = add3(a, mul3(basis.up, 4));
      ctx.beginPath();
      ctx.moveTo(...projectWorld(a, camera));
      ctx.lineTo(...projectWorld(b, camera));
      ctx.stroke();
    }
  }
  ctx.restore();
}
export function darkenComputer(ctx, geometry) {
  ctx.save();
  ctx.fillStyle = "#111514";
  ctx.beginPath();
  const aperture = geometry.notebook.aperture ?? geometry.notebook.screen;
  aperture.forEach((p, i) => (i ? ctx.lineTo(...p) : ctx.moveTo(...p)));
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}
