import * as T from "./vendor/three/three.module.min.js";
import { toRoom } from "./writer-space.mjs";
export const vector = (p) => new T.Vector3(...toRoom(p));
export function meshTriangles(triangles, material) {
  const g = new T.BufferGeometry();
  g.setAttribute(
    "position",
    new T.Float32BufferAttribute(
      triangles.flatMap((t) => [t.a, t.b, t.c].flatMap(toRoom)),
      3,
    ),
  );
  g.computeVertexNormals();
  const m = new T.Mesh(g, material);
  m.castShadow = true;
  // Source furniture has two-sided paper faces; avoid self-shadow acne on those faces.
  m.receiveShadow = false;
  return m;
}
export function plane(points, material) {
  const g = new T.BufferGeometry();
  g.setAttribute(
    "position",
    new T.Float32BufferAttribute(points.flatMap(toRoom), 3),
  );
  g.setAttribute(
    "uv",
    new T.Float32BufferAttribute([0, 1, 1, 1, 1, 0, 0, 0], 2),
  );
  g.setIndex([0, 1, 2, 0, 2, 3]);
  g.computeVertexNormals();
  const mesh = new T.Mesh(g, material);
  mesh.castShadow = mesh.receiveShadow = true;
  return mesh;
}
export function line(points, color = "#777363") {
  return new T.Line(
    new T.BufferGeometry().setFromPoints(points.map(vector)),
    new T.LineBasicMaterial({ color }),
  );
}
export function release(group) {
  const textures = new Set(),
    materials = new Set();
  group.traverse((o) => {
    if (o.isInstancedMesh) o.dispose();
    o.geometry?.dispose();
    o.shadow?.dispose();
    if (o.material)
      for (const m of [o.material].flat()) {
        materials.add(m);
        for (const v of Object.values(m)) if (v?.isTexture) textures.add(v);
      }
  });
  for (const t of textures) t.dispose();
  for (const m of materials) m.dispose();
}
