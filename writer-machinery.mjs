import * as T from "./vendor/three/three.module.min.js";
import { controllerPlan, printerPlan } from "./suspension-machinery.mjs";
import { controlMachine, printerMachine } from "./machine-models.mjs";
import { release } from "./writer-mesh.mjs";

const guideCenters = (group) =>
  group.userData.guides.map(({ mesh, index }) => {
    const matrix = new T.Matrix4();
    mesh.getMatrixAt(index, matrix);
    return mesh
      .localToWorld(new T.Vector3().setFromMatrixPosition(matrix))
      .toArray();
  });

export class WriterControl {
  constructor(scene, body, settings) {
    const cords = body.userData.suspensions;
    this.plan = controllerPlan(
      cords.map((s) => s.point),
      settings.roomHeight,
      settings.machinery,
    );
    this.group = controlMachine(
      this.plan,
      settings.design?.enabled && settings.environment?.preset === "workshop"
        ? settings.design.apparatus
        : null,
    );
    this.group.position.set(...this.plan.center);
    scene.add(this.group);
    cords.forEach((s, i) => {
      s.cord.geometry.attributes.position.setXYZ(0, ...this.plan.outlets[i]);
      s.cord.geometry.attributes.position.needsUpdate = true;
      s.cord.geometry.computeBoundingSphere();
    });
    this.cords = cords;
  }
  exclusion(parent) {
    this.group.updateWorldMatrix(true, true);
    parent.updateWorldMatrix(true, false);
    const world = new T.Box3().setFromObject(this.group),
      corners = [];
    for (const x of [world.min.x, world.max.x])
      for (const z of [world.min.z, world.max.z])
        corners.push(parent.worldToLocal(new T.Vector3(x, world.max.y, z)));
    return {
      minX: Math.min(...corners.map((p) => p.x)) - 0.08,
      maxX: Math.max(...corners.map((p) => p.x)) + 0.08,
      minZ: Math.min(...corners.map((p) => p.z)) - 0.08,
      maxZ: Math.max(...corners.map((p) => p.z)) + 0.08,
    };
  }
  get diagnostics() {
    return {
      outlets: this.plan.outlets,
      guides: guideCenters(this.group),
      ceiling: this.plan.center[1] + this.plan.height,
      ends: this.cords.map((s) =>
        new T.Vector3()
          .fromBufferAttribute(s.cord.geometry.attributes.position, 0)
          .toArray(),
      ),
    };
  }
}

export class WriterPrinter {
  constructor(scene, azimuth, settings) {
    Object.assign(this, { scene, azimuth, settings });
  }
  sync(anchors) {
    if (!anchors.length) return;
    // Source anchors stay fixed through pendulum motion; only a real layout change refits the machine.
    const key = anchors
      .flat()
      .map((v) => v.toFixed(5))
      .join(",");
    if (key === this.key) return;
    const plan = printerPlan(anchors, this.azimuth, this.settings);
    if (this.group) {
      this.scene.remove(this.group);
      release(this.group);
    }
    this.group = printerMachine(plan, this.settings);
    this.group.position.set(...plan.center);
    this.group.quaternion.setFromRotationMatrix(
      new T.Matrix4().makeBasis(
        new T.Vector3(...plan.right),
        new T.Vector3(0, 1, 0),
        new T.Vector3(...plan.normal),
      ),
    );
    this.scene.add(this.group);
    this.key = key;
    this.builds = (this.builds || 0) + 1;
    this.plan = plan;
    this.group.updateWorldMatrix(true, true);
  }
  get diagnostics() {
    return this.plan
      ? {
          center: this.plan.center,
          width: this.plan.width,
          builds: this.builds,
          guides: guideCenters(this.group),
          outlets: this.plan.outlets.map((p) =>
            this.group.localToWorld(new T.Vector3(...p)).toArray(),
          ),
        }
      : null;
  }
}
