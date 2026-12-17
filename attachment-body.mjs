import { restingAngle } from "./attachment-geometry.mjs";
export const BODY_PROFILES = Object.freeze([
  "sheet",
  "rigid-plate",
  "shallow-box",
]);
export const CONTACT_HARDWARE = Object.freeze([
  "clip",
  "collar",
  "ring",
  "pin",
]);
/** @typedef {{x:number,y:number}} Point */
/** @typedef {{profile:string,coordinateSpace?:string,contacts:Array<Point & {hardware:string}>,pivot:Point,centerOfMass:Point,bounds:{x:number,y:number,width:number,height:number},suspension?:string,restAngleDeg?:number,loadPath?:{visible:boolean,type:string},depthM?:number,surfaceFraction?:number,spreader?:{left:Point,right:Point},collar?:{left:Point,right:Point},holes?:Array<Point & {radius:number}>}} Rig */
/** @param {unknown} p */
const point = (p) => {
  const v = /** @type {Point} */ (p);
  return v && [v.x, v.y].every((n) => Number.isFinite(n) && n >= 0 && n <= 1);
};
/** @param {Rig|undefined} rig */
export function validateRig(rig) {
  if (!rig) return;
  if (
    !BODY_PROFILES.includes(rig.profile) ||
    !point(rig.pivot) ||
    !point(rig.centerOfMass) ||
    !Array.isArray(rig.contacts) ||
    !rig.contacts.length ||
    rig.contacts.length > 2 ||
    rig.contacts.some(
      (p) => !point(p) || !CONTACT_HARDWARE.includes(p.hardware),
    ) ||
    !rig.bounds ||
    !point(rig.bounds) ||
    ![rig.bounds.width, rig.bounds.height].every(
      (n) => Number.isFinite(n) && n > 0,
    ) ||
    rig.bounds.x + rig.bounds.width > 1 ||
    rig.bounds.y + rig.bounds.height > 1
  )
    throw Error("Invalid source-local attachment rig");
  if (
    rig.surfaceFraction !== undefined &&
    (!Number.isFinite(rig.surfaceFraction) ||
      rig.surfaceFraction <= 0 ||
      rig.surfaceFraction > 1)
  )
    throw Error("Invalid occupied source area");
  for (const ext of [rig.spreader, rig.collar])
    if (
      ext &&
      (!point(ext.left) || !point(ext.right) || ext.left.x >= ext.right.x)
    )
      throw Error("Invalid hardware extent");
  for (const hole of rig.holes || [])
    if (
      !point(hole) ||
      !Number.isFinite(hole.radius) ||
      hole.radius <= 0 ||
      hole.radius > 0.2
    )
      throw Error("Invalid intrinsic hole");
  for (const contact of rig.contacts) {
    const wrap = /** @type {{wrap?:{width:number,height:number}}} */ (contact)
      .wrap;
    if (
      wrap &&
      (!Number.isFinite(wrap.width) ||
        !Number.isFinite(wrap.height) ||
        wrap.width <= 0 ||
        wrap.height <= 0 ||
        wrap.width > 0.2 ||
        contact.y + wrap.height > 1)
    )
      throw Error("Invalid collar return extent");
  }
  if (
    rig.coordinateSpace &&
    !["source", "carrier"].includes(rig.coordinateSpace)
  )
    throw Error("Invalid attachment coordinate space");
  const b = rig.bounds;
  for (const p of [...rig.contacts, rig.centerOfMass])
    if (p.x < b.x || p.x > b.x + b.width || p.y < b.y || p.y > b.y + b.height)
      throw Error(
        "Attachment contact or mass lies outside occupied source bounds",
      );
  if (rig.centerOfMass.y <= rig.pivot.y)
    throw Error("A suspended load must hang below its pivot");
  if (
    rig.restAngleDeg !== undefined &&
    (!Number.isFinite(rig.restAngleDeg) ||
      Math.abs(rig.restAngleDeg) > 20 ||
      rig.contacts.length !== 2 ||
      rig.suspension === "bridle")
  )
    throw Error("Only independent paired lines may set their hanging angle");
  if (rig.suspension && !["direct", "bridle"].includes(rig.suspension))
    throw Error("Invalid suspension topology");
  if (
    rig.suspension === "bridle" &&
    (rig.contacts.length !== 2 || !rig.loadPath?.visible)
  )
    throw Error(
      "Bridle requires two load-bearing contacts and visible load path",
    );
  if (
    rig.profile === "shallow-box" &&
    (!((rig.depthM ?? 0) > 0) ||
      !rig.loadPath?.visible ||
      !["sling", "strap"].includes(rig.loadPath.type))
  )
    throw Error("Shallow load needs depth and a visible sling or strap");
}
/** Actual pivot/mass offsets in metres of the displayed source plane.
 * @param {Rig} rig @param {number} width @param {number} height */
export function attachmentBody(rig, width, height) {
  validateRig(rig);
  const pivot = { x: rig.pivot.x * width, y: rig.pivot.y * height },
    com = { x: rig.centerOfMass.x * width, y: rig.centerOfMass.y * height };
  return {
    pivotToCenter: Math.hypot(com.x - pivot.x, com.y - pivot.y),
    restAngle:
      rig.contacts.length === 1 || rig.suspension === "bridle"
        ? restingAngle(pivot, com)
        : ((rig.restAngleDeg || 0) * Math.PI) / 180,
    suspension: rig.suspension === "bridle" ? 1 : rig.contacts.length,
    span:
      rig.contacts.length === 2
        ? Math.abs(rig.contacts[1].x - rig.contacts[0].x) * width
        : 0,
    occupiedWidth: width * rig.bounds.width,
    occupiedHeight: height * rig.bounds.height,
    depth: rig.depthM || 0,
  };
}
