import {
  add3,
  sub3,
  mul3,
  unit3,
  cross3,
  plugBasis,
} from "./cable-geometry.mjs";
/** @typedef {import('./cable-geometry.mjs').V3} V3 */
/** @typedef {{a:V3,b:V3,c:V3,normal:V3,min:V3,max:V3,id:string}} CableTriangle */
/** @param {V3} a @param {V3} b @param {V3} c @param {string} id */
function triangle(a, b, c, id) {
  return {
    a,
    b,
    c,
    id,
    normal: unit3(cross3(sub3(b, a), sub3(c, a))),
    min: a.map((v, i) => Math.min(v, b[i], c[i])),
    max: a.map((v, i) => Math.max(v, b[i], c[i])),
  };
}
/** @param {V3[]} points @param {import('./cable-geometry.mjs').Camera} camera */
export function plugVertices(points, camera) {
  const { center, up, right, front } = plugBasis(points, camera);
  return [-1, 1].flatMap((d) =>
    [
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, 1],
    ].map(([x, y]) =>
      add3(
        center,
        add3(mul3(right, x * 5), add3(mul3(up, y * 6), mul3(front, d * 3))),
      ),
    ),
  );
}
/** Constant topology: a four-sided cable and one rigid connector.
 * @param {V3[]} points @param {number} radius @param {import('./cable-geometry.mjs').Camera} camera */
export function cableMesh(points, radius, camera) {
  /** @type{CableTriangle[]} */ const out = [];
  const quad = (
    /** @type{V3} */ a,
    /** @type{V3} */ b,
    /** @type{V3} */ c,
    /** @type{V3} */ d,
    /** @type{string} */ id,
  ) => out.push(triangle(a, b, c, id), triangle(a, c, d, id));
  for (let i = 0; i < points.length - 1; i++) {
    const a = points[i],
      b = points[i + 1],
      t = unit3(sub3(b, a)),
      right = unit3(cross3(t, Math.abs(t[2]) > 0.95 ? [0, 1, 0] : [0, 0, 1])),
      up = cross3(t, right);
    const ring = (/** @type{V3} */ p) =>
      Array.from({ length: 4 }, (_, n) =>
        add3(
          p,
          add3(
            mul3(right, radius * Math.cos((n * Math.PI) / 2)),
            mul3(up, radius * Math.sin((n * Math.PI) / 2)),
          ),
        ),
      );
    const front = ring(a),
      back = ring(b);
    for (let n = 0; n < 4; n++)
      quad(
        front[n],
        back[n],
        back[(n + 1) % 4],
        front[(n + 1) % 4],
        "dynamic-power-cord",
      );
  }
  const v = plugVertices(points, camera);
  for (const face of [
    [0, 1, 2, 3],
    [4, 7, 6, 5],
    [0, 4, 5, 1],
    [1, 5, 6, 2],
    [2, 6, 7, 3],
    [3, 7, 4, 0],
  ])
    quad(v[face[0]], v[face[1]], v[face[2]], v[face[3]], "dynamic-power-plug");
  return out;
}
/** @typedef {{min:V3,max:V3,items?:CableTriangle[],left?:Tree,right?:Tree}} Tree */
export class CableShadow {
  /** @param {{tree:Tree,triangles:CableTriangle[]}} scene @param {V3[]} points @param {number} radius @param {import('./cable-geometry.mjs').Camera} camera @param {(triangles:CableTriangle[])=>Tree} makeTree */
  constructor(scene, points, radius, camera, makeTree) {
    this.radius = radius;
    this.camera = camera;
    this.dynamic = cableMesh(points, radius, camera);
    scene.triangles.push(...this.dynamic);
    scene.tree = makeTree(scene.triangles);
    this.tree = scene.tree;
    /** @type{Tree[]} */ this.nodes = [];
    /** @type{CableTriangle[]} */ this.triangles = [];
    const visit = (/** @type{Tree} */ node) => {
      this.nodes.push(node);
      if (node.items) this.triangles.push(...node.items);
      else if (node.left && node.right) {
        visit(node.left);
        visit(node.right);
      }
    };
    visit(this.tree);
    this.revision = -1;
  }
  /** Refit existing buffers/tree; never allocate another GPU texture while dragging.
   * @param {V3[]} points @param {number} revision @param {{nodes:Float32Array,triangles:Float32Array}} packed */
  update(points, revision, packed) {
    if (revision === this.revision) return false;
    this.revision = revision;
    const next = cableMesh(points, this.radius, this.camera);
    this.dynamic.forEach((t, i) => Object.assign(t, next[i]));
    for (let i = this.nodes.length - 1; i >= 0; i--) {
      const node = this.nodes[i],
        items =
          node.items || [node.left, node.right].filter((n) => n !== undefined);
      node.min = [0, 1, 2].map((a) => Math.min(...items.map((t) => t.min[a])));
      node.max = [0, 1, 2].map((a) => Math.max(...items.map((t) => t.max[a])));
      packed.nodes.set(node.min, i * 12);
      packed.nodes.set(node.max, i * 12 + 4);
      for (let a = 0; a < 3; a++) {
        packed.nodes[i * 12 + a] -= 0.001;
        packed.nodes[i * 12 + 4 + a] += 0.001;
      }
    }
    this.triangles.forEach((t, i) => {
      packed.triangles.set(t.a, i * 12);
      packed.triangles.set(sub3(t.b, t.a), i * 12 + 4);
      packed.triangles.set(sub3(t.c, t.a), i * 12 + 8);
    });
    return true;
  }
}
