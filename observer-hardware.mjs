import * as T from "./vendor/three/three.module.min.js";
import { controlMachine } from "./machine-models.mjs";
import { controllerPlan } from "./suspension-machinery.mjs";
import { ObserverBatch } from "./observer-batch.mjs";
import { release } from "./writer-mesh.mjs";
export function observerHardware(actors, height, machinery) {
  const root = new T.Group(),
    plans = [],
    guides = [],
    reservations = [];
  const material = new T.MeshStandardMaterial({
    color: "#242623",
    roughness: 1,
  });
  for (const actor of actors) {
    const { x, z, yaw, scale } = actor.plan,
      chair = new T.Group();
    chair.position.set(x, 0, z);
    chair.rotation.y = yaw;
    chair.scale.setScalar(scale);
    root.add(chair);
    const box = (size, p) => {
      const m = new T.Mesh(new T.BoxGeometry(...size), material);
      m.position.set(...p);
      chair.add(m);
    };
    box([0.55, 0.04, 0.5], [0, 0.545, 0.015]);
    box([0.51, 0.045, 0.025], [0, 0.92, -0.24]);
    box([0.51, 0.03, 0.025], [0, 0.75, -0.24]);
    for (const side of [-1, 1])
      for (const end of [-1, 1])
        box(
          [0.036, end === -1 ? 1.08 : 0.53, 0.036],
          [side * 0.25, end === -1 ? 0.54 : 0.265, end * 0.22],
        );
    actor.root.updateMatrixWorld(true);
    const anchors = actor.anchors.map((a) =>
        a.getWorldPosition(new T.Vector3()).toArray(),
      ),
      plan = controllerPlan(anchors, height, machinery);
    const machine = controlMachine(plan);
    machine.position.set(...plan.center);
    root.add(machine);
    plans.push(plan);
    reservations.push({
      minX: plan.center[0] - plan.width / 2 - 0.16,
      maxX: plan.center[0] + plan.width / 2 + 0.16,
      minZ: plan.center[2] - plan.depth / 2 - 0.12,
      maxZ: plan.center[2] + plan.depth / 2 + 0.12,
    });
  }
  root.updateMatrixWorld(true);
  for (const machine of root.children.filter(
    (o) => o.name === "puppet-winch",
  )) {
    guides.push(
      machine.userData.guides.map((p) => {
        const m = new T.Matrix4();
        p.mesh.getMatrixAt(p.index, m);
        return new T.Vector3()
          .applyMatrix4(m)
          .applyMatrix4(p.mesh.matrixWorld)
          .toArray();
      }),
    );
  }
  const batch = new ObserverBatch(root, false, "observer-chairs-and-winches");
  release(root);
  return { mesh: batch.mesh, plans, reservations, guides };
}
