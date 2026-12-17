/** @typedef {number[]} V3 */
/** @typedef {{azimuth:number,distance:number,eyeHeight:number,focalLength:number,horizon:number,centerX:number}} Camera */
/** @typedef {{min:V3,max:V3}} Box */
/** @param {V3} a @param {V3} b */
export const add3 = (a, b) => a.map((v, i) => v + b[i]);
/** @param {V3} a @param {V3} b */
export const sub3 = (a, b) => a.map((v, i) => v - b[i]);
/** @param {V3} a @param {number} k */
export const mul3 = (a, k) => a.map((v) => v * k);
/** @param {V3} a @param {V3} b */
export const dot3 = (a, b) => a.reduce((s, v, i) => s + v * b[i], 0);
/** @param {V3} a @param {V3} b */
export const cross3 = (a, b) => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
/** @param {V3} v */
export const unit3 = (v) => mul3(v, 1 / (Math.hypot(...v) || 1));
/** @param {Camera} c */
export const cameraAxes = (c) => {
  const a = (c.azimuth * Math.PI) / 180;
  return {
    right: [Math.cos(a), Math.sin(a), 0],
    front: [Math.sin(a), -Math.cos(a), 0],
  };
};
/** @param {V3} p @param {Camera} c */
export const cableDepth = (p, c) => c.distance - dot3(p, cameraAxes(c).front);
/** @param {V3} p @param {Camera} c */
export function projectCable(p, c) {
  const depth = cableDepth(p, c);
  return [
    c.centerX + (c.focalLength * dot3(p, cameraAxes(c).right)) / depth,
    c.horizon + (c.focalLength * (c.eyeHeight - p[2])) / depth,
  ];
}
/** @param {number[]} p @param {number} depth @param {Camera} c */
export function unprojectCable(p, depth, c) {
  const axes = cameraAxes(c),
    x = ((p[0] - c.centerX) * depth) / c.focalLength;
  return add3(
    mul3(axes.right, x),
    add3(mul3(axes.front, c.distance - depth), [
      0,
      0,
      c.eyeHeight - ((p[1] - c.horizon) * depth) / c.focalLength,
    ]),
  );
}
/** Match the source SVG plate, including its border, rather than its circular center.
 * @param {{table:{projection:Camera},cable:{outlet:{center:V3,width:number,height:number}}}} geometry */
export function outletPlateBounds(geometry) {
  const camera = geometry.table.projection,
    plate = geometry.cable.outlet,
    [x, y] = projectCable(plate.center, camera),
    scale = camera.focalLength / cableDepth(plate.center, camera);
  return {
    left: x - (plate.width * scale) / 2 - 0.625,
    right: x + (plate.width * scale) / 2 + 0.625,
    top: y - (plate.height * scale) / 2 - 0.625,
    bottom: y + (plate.height * scale) / 2 + 0.625,
  };
}
/** @param {number[]} point @param {ReturnType<typeof outletPlateBounds>} plate */
export const overOutletPlate = (point, plate) =>
  point[0] >= plate.left &&
  point[0] <= plate.right &&
  point[1] >= plate.top &&
  point[1] <= plate.bottom;
/** Ease a held plug into the socket's depth instead of teleporting along the view ray.
 * @param {number[]} pointer @param {number} depth @param {V3} socket @param {Camera} camera @param {number} scale @param {number} radius @param {number} engagement */
export function cableDragTarget(
  pointer,
  depth,
  socket,
  camera,
  scale,
  radius,
  engagement = 1,
) {
  const projected = projectCable(socket, camera),
    distance =
      Math.hypot(pointer[0] - projected[0], pointer[1] - projected[1]) * scale,
    approach = Math.max(0, Math.min(1, (radius * 2 - distance) / radius)),
    blend =
      approach *
      approach *
      (3 - 2 * approach) *
      Math.max(0, Math.min(1, engagement)),
    plane = unprojectCable(pointer, depth, camera);
  if (blend === 1) return [...socket];
  return add3(plane, mul3(sub3(socket, plane), blend));
}
/** Equal arclength keeps the original cable's length, not its bitmap sampling density.
 * @param {V3[]} input @param {number} count */
export function resampleCable(input, count) {
  if (input.length < 2 || count < 3) throw Error("Cable needs a sampled path");
  const cumulative = [0];
  for (let i = 1; i < input.length; i++)
    cumulative.push(
      cumulative[i - 1] + Math.hypot(...sub3(input[i], input[i - 1])),
    );
  const total = cumulative.at(-1) || 0;
  if (!(total > 0)) throw Error("Cable length must be positive");
  let edge = 1;
  return Array.from({ length: count }, (_, i) => {
    const at = (i * total) / (count - 1);
    while (edge < input.length - 1 && cumulative[edge] < at) edge++;
    const t =
      (at - cumulative[edge - 1]) /
      (cumulative[edge] - cumulative[edge - 1] || 1);
    return add3(input[edge - 1], mul3(sub3(input[edge], input[edge - 1]), t));
  });
}
/** Conservative solid proxies are derived from the original carved furniture.
 * @param {{table:{height:number,thickness:number,side:number,worldTop?:V3[],legs:Array<{vertices:V3[]}>},chair:{legs:Array<{vertices:V3[]}>,worldSeat:V3[],backVertices:V3[]},notebook:{worldLid:V3[]}}} g */
export function cableColliders(g) {
  const box = (/** @type{V3[]} */ points) => ({
    min: [0, 1, 2].map((i) => Math.min(...points.map((p) => p[i]))),
    max: [0, 1, 2].map((i) => Math.max(...points.map((p) => p[i]))),
  });
  const half = g.table.side / 2;
  return [
    g.table.worldTop
      ? box(
          g.table.worldTop.flatMap((p) => [
            p,
            add3(p, [0, 0, -g.table.thickness]),
          ]),
        )
      : {
          min: [-half, -half, g.table.height - g.table.thickness],
          max: [half, half, g.table.height],
        },
    ...g.table.legs.map((l) => box(l.vertices)),
    ...g.chair.legs.map((l) => box(l.vertices)),
    box(g.chair.backVertices),
    box(g.chair.worldSeat.flatMap((p) => [p, add3(p, [0, 0, -7])])),
  ];
}
/** @param {V3} point @param {Box} box @param {number} radius */
export function pushOutOfBox(point, box, radius) {
  const low = box.min.map((v) => v - radius),
    high = box.max.map((v) => v + radius);
  if (!point.every((v, i) => v > low[i] && v < high[i])) return;
  let axis = 0,
    side = low[0],
    distance = Infinity;
  for (let i = 0; i < 3; i++)
    for (const bound of [low[i], high[i]]) {
      const d = Math.abs(point[i] - bound);
      if (d < distance) {
        distance = d;
        axis = i;
        side = bound;
      }
    }
  point[axis] = side;
}
/** The plug follows its terminal strain relief; its box uses the same world basis as its shadow.
 * @param {V3[]} points @param {Camera} camera */
export function plugBasis(points, camera) {
  const center = points.at(-1) || [0, 0, 0],
    up = unit3(sub3(center, points.at(-2) || add3(center, [0, 0, -1])));
  const candidate = unit3(cross3(up, cameraAxes(camera).front));
  const right =
    Math.hypot(...candidate) > 0.5 ? candidate : cameraAxes(camera).right;
  return {
    center,
    up,
    right,
    front: unit3(cross3(right, up)),
  };
}
