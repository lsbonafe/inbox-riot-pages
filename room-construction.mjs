import * as T from "./vendor/three/three.module.min.js";
import { concreteMaterial } from "./concrete-material.mjs";
import { MachineMesh } from "./machine-mesh.mjs";
import { designFittings, plasterBoundary } from "./room-structure.mjs";

export function roomConstruction(parent, plan, settings, control) {
  let port = null;
  if (control) {
    const { center, width, height } = control.plan;
    port = parent
      .worldToLocal(
        new T.Vector3(
          center[0] + width * 0.38,
          center[1] + height * 0.35,
          center[2],
        ),
      )
      .toArray();
  }
  const parts = designFittings(plan, settings, port);
  if (!parts.length) return { parts, group: null };
  const m = new MachineMesh(settings.apparatus);
  m.materials.substrate = concreteMaterial(settings.construction);
  m.materials.plaster = new T.MeshStandardMaterial({
    color: "#ffffff",
    roughness: 1,
    side: T.DoubleSide,
  });
  const boundary = plasterBoundary(plan);
  if (boundary.length) {
    const shape = new T.Shape(boundary.map((p) => new T.Vector2(p[2], p[1])));
    const g = new T.ShapeGeometry(shape);
    g.rotateY(-Math.PI / 2);
    g.translate(boundary[0][0], 0, 0);
    const mesh = new T.Mesh(g, m.materials.plaster);
    mesh.material.side = T.DoubleSide;
    mesh.name = "unfinished-plaster-return";
    m.group.add(mesh);
    const opposite = mesh.clone();
    opposite.geometry = g.clone();
    opposite.geometry.scale(-1, 1, 1);
    m.group.add(opposite);
  }
  for (const p of parts) m.box(p.material, p.position, p.size);
  const group = m.finish();
  group.traverse((o) => {
    if (o.isMesh && settings.materials.mode === "surface") {
      o.receiveShadow = true;
    }
  });
  group.name = "concealed-construction";
  parent.add(group);
  return { group, parts };
}
