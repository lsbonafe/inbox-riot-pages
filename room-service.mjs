import * as T from "./vendor/three/three.module.min.js";
import { MachineMesh } from "./machine-mesh.mjs";

// One static maintenance station; shared instancing and room-owned disposal.
export function roomService(parent, plan, finish) {
  if (!plan) return null;
  const m = new MachineMesh(),
    { width: w, height: h, depth: d, ledgeLength: l, ledgeDepth: ld } = plan;
  m.materials.shell.color.set(finish.wallColor);
  m.materials.shell.roughness = 0.92;
  m.materials.shell.metalness = 0.08;
  m.materials.dark.color.set("#959a96");
  m.materials.metal.color.set("#a5aaa4");
  m.materials.paper = new T.MeshStandardMaterial({
    color: "#ede9df",
    roughness: 1,
  });
  // Thin shadow reveal, projecting door, real hinge barrels and recessed latch.
  m.box("dark", [0, 0, (d - 0.006) / 2], [w, h, d + 0.006]);
  m.box("shell", [0, 0, d + 0.006], [w - 0.014, h - 0.014, 0.012]);
  for (const y of [-h * 0.31, h * 0.31]) {
    m.cylinder("metal", [-w / 2 + 0.015, y, d + 0.014], 0.009, 0.075);
    m.box("metal", [-w / 2 + 0.024, y, d + 0.01], [0.022, 0.075, 0.008]);
  }
  m.box("dark", [w * 0.34, 0, d + 0.014], [0.032, 0.064, 0.004]);
  m.box("metal", [w * 0.34, 0, d + 0.018], [0.006, 0.042, 0.006]);
  for (const x of [-1, 1])
    for (const y of [-1, 1]) {
      m.cylinder(
        "metal",
        [x * (w / 2 - 0.035), y * (h / 2 - 0.035), d + 0.014],
        0.005,
        0.003,
        [Math.PI / 2, 0, 0],
      );
    }
  // Short louvres have a dark recess behind a projecting painted hood.
  for (let i = 0; i < 5; i++) {
    const y = -h * 0.18 - i * h * 0.052;
    m.box("dark", [0, y, d + 0.014], [w * 0.54, 0.022, 0.005]);
    m.part(
      "box",
      "shell",
      [0, y + 0.014, d + 0.025],
      [w * 0.56, 0.009, 0.025],
      [0.2, 0, 0],
    );
  }
  // The same-wall raceway turns into the existing screen riser, with no loose endpoints.
  const routeY = h / 2 + 0.12,
    routeX = plan.conduitLength;
  m.box("shell", [0, h / 2 + 0.05, 0.018], [0.065, 0.15, 0.036]);
  m.box("shell", [routeX / 2, routeY, 0.018], [routeX, 0.065, 0.036]);
  m.box("shell", [routeX, routeY, 0.1], [0.065, 0.065, 0.2]);
  for (const t of [0.27, 0.67])
    m.box("metal", [routeX * t, routeY, 0.039], [0.025, 0.078, 0.01]);
  const shelfX = w / 2 + l * 0.61,
    shelfY = -h / 2 + 0.06;
  m.box("shell", [shelfX, shelfY, ld / 2], [l, 0.025, ld]);
  for (const x of [-1, 1]) {
    m.box(
      "metal",
      [shelfX + x * l * 0.34, shelfY - 0.065, 0.017],
      [0.022, 0.13, 0.046],
    );
    m.box(
      "metal",
      [shelfX + x * l * 0.34, shelfY - 0.03, ld * 0.45],
      [0.022, 0.035, ld * 0.8],
    );
  }
  for (let i = 0; i < 3; i++)
    m.part(
      "box",
      "paper",
      [shelfX - l * 0.19, shelfY + 0.0145 + i * 0.004, ld * 0.53],
      [Math.min(0.34, l * 0.42), 0.004, Math.min(0.14, ld * 0.78)],
      [0, (i - 1) * 0.06, 0],
    );
  // Tape has a hollow cardboard core and flat sides, rather than a solid cylinder.
  const radius = Math.min(0.069, ld * 0.38, l * 0.12);
  const ring = new T.Shape();
  ring.absarc(0, 0, radius, 0, Math.PI * 2, false);
  const hole = new T.Path();
  hole.absarc(0, 0, (radius * 2) / 3, 0, Math.PI * 2, true);
  ring.holes.push(hole);
  const tape = new T.Mesh(
    new T.ExtrudeGeometry(ring, {
      depth: 0.04,
      steps: 1,
      bevelEnabled: true,
      bevelSize: 0.001,
      bevelThickness: 0.001,
      bevelSegments: 1,
      curveSegments: 20,
    }),
    m.materials.paper,
  );
  tape.rotation.x = -Math.PI / 2;
  tape.position.set(shelfX + l * 0.25, shelfY + 0.0135, ld * 0.52);
  m.group.add(tape);
  const group = m.finish();
  group.name = "room-service";
  group.position.set(...plan.position);
  group.rotation.y = -Math.PI / 2;
  group.traverse((o) => {
    if (o.isMesh) {
      o.receiveShadow = true;
      o.castShadow = o.material === m.materials.shell;
    }
  });
  parent.add(group);
  group.updateWorldMatrix(true, true);
  const bounds = new T.Box3().setFromObject(group);
  return { group, bounds, plan };
}
