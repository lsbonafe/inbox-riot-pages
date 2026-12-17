import { unprojectCable } from "./cable-geometry.mjs";
import { ART_METRES_PER_UNIT } from "./room-finish.mjs";
/** Source artwork uses Z-up; the POV uses Y-up, in metres. */
/** @param {number[]} p @returns {number[]} */
export const toRoom = ([x, y, z]) => [
  x * ART_METRES_PER_UNIT,
  z * ART_METRES_PER_UNIT,
  -y * ART_METRES_PER_UNIT,
];
/**
 * @param {{x:number,y:number}} point Viewport pixels on the reader's wall.
 * @param {{surface:{left:number,top:number,width:number},sourceSize:number}} layout
 * @param {import('./cable-geometry.mjs').Camera} projection
 * @param {number} [depth]
 */
export function readerWallPoint(point, layout, projection, depth = 2092) {
  const { surface, sourceSize } = layout,
    scale = surface.width / sourceSize;
  return toRoom(
    unprojectCable(
      [(point.x - surface.left) / scale, (point.y - surface.top) / scale],
      depth,
      projection,
    ),
  );
}
/**
 * Fixed reader-facing plane; changing viewpoint must never rotate the content.
 * @param {number[]} center
 * @param {number} width
 * @param {number} height
 * @param {number} readerAzimuth
 * @returns {number[][]}
 */
export function readerFacingQuad(center, width, height, readerAzimuth) {
  const a = (readerAzimuth * Math.PI) / 180;
  return [
    [-1, 1],
    [1, 1],
    [1, -1],
    [-1, -1],
  ].map(([x, y]) => [
    center[0] + ((x * width) / 2) * Math.cos(a),
    center[1] + (y * height) / 2,
    center[2] - ((x * width) / 2) * Math.sin(a),
  ]);
}
/**
 * Recover the article's existing page placement on the original backdrop plane.
 * @param {{left:number,top:number,width:number,height:number}} bounds
 * @param {{left:number,top:number,width:number}} surface
 * @param {number} sourceSize
 * @param {import('./cable-geometry.mjs').Camera} projection
 * @returns {number[][]}
 */
export function readerArticleQuad(bounds, surface, sourceSize, projection) {
  const scale = surface.width / sourceSize,
    depth = 2098, // Just in front of the source backdrop, avoiding coplanar flicker.
    center = [
      (bounds.left + bounds.width / 2 - surface.left) / scale,
      (bounds.top + bounds.height / 2 - surface.top) / scale,
    ],
    metresPerPixel =
      (depth / projection.focalLength / scale) * ART_METRES_PER_UNIT;
  return readerFacingQuad(
    toRoom(unprojectCable(center, depth, projection)),
    bounds.width * metresPerPixel,
    bounds.height * metresPerPixel,
    projection.azimuth,
  );
}
/** @param {number} yaw @param {number} pitch @param {number[]} forward */
export function headDirection(yaw, pitch, forward) {
  const a = (yaw * Math.PI) / 180,
    b = (pitch * Math.PI) / 180;
  const x = forward[0] * Math.cos(a) - forward[2] * Math.sin(a);
  const z = forward[0] * Math.sin(a) + forward[2] * Math.cos(a);
  return [x * Math.cos(b), Math.sin(b), z * Math.cos(b)];
}
/** @param {{fov:number,maxPixels:number,roomWidth:number,roomDepth:number,roomHeight:number}} settings */
export function validateSpace(settings) {
  for (const [
    key,
    min,
    max,
  ] of /** @type {[keyof typeof settings,number,number][]} */ ([
    ["fov", 40, 75],
    ["maxPixels", 262144, 4194304],
    ["roomWidth", 8, 30],
    ["roomDepth", 8, 30],
    ["roomHeight", 5, 15],
  ]))
    if (
      !Number.isFinite(settings[key]) ||
      settings[key] < min ||
      settings[key] > max
    )
      throw Error("Invalid writer space " + key);
  return settings;
}
