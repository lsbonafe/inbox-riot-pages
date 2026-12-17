import * as T from "./vendor/three/three.module.min.js";
import { observerLayout, observerPose } from "./observer-score.mjs";
import { paperObserver } from "./observer-paper.mjs";
import { observerHardware } from "./observer-hardware.mjs";
import { ObserverBatch } from "./observer-batch.mjs";
import { ObserverMarks } from "./observer-marks.mjs";
import { release } from "./writer-mesh.mjs";
export class WriterObservers {
  constructor(parent, settings, readerZ) {
    this.settings = settings.observers;
    this.parent = parent;
    this.time = 0;
    this.frames = 0;
    this.animate = false;
    this.plan = observerLayout(
      settings.roomDepth,
      settings.roomWidth,
      readerZ,
      this.settings,
    );
    this.root = new T.Group();
    this.actors = this.plan.map((p) => paperObserver(p));
    for (const a of this.actors) {
      a.animate(observerPose(0, a.plan.id, this.settings, true));
      this.root.add(a.root);
    }

    this.hardware = observerHardware(
      this.actors,
      settings.roomHeight,
      settings.machinery,
    );
    this.marks = new ObserverMarks();
    const positions = new Float32Array(this.actors.length * 3 * 2 * 3);
    const geometry = new T.BufferGeometry();
    geometry.setAttribute("position", new T.BufferAttribute(positions, 3));
    this.cords = new T.LineSegments(
      geometry,
      new T.LineBasicMaterial({
        color: "#686c60",
        transparent: true,
        opacity: 0.8,
      }),
    );
    this.cords.frustumCulled = false;
    this.cords.name = "observer-strings";
    this.group = new T.Group();
    this.group.name = "observer-cast";
    this.group.add(this.hardware.mesh, this.cords, this.marks.mesh);
    parent.add(this.group);
    // Winding stripes share the dynamic paper batch, instead of another draw call.
    this.rotors = this.hardware.plans.flatMap((plan) =>
      Array.from({ length: 3 }, (_, j) => {
        const m = new T.Mesh(
          new T.BoxGeometry(0.005, 0.15, 0.16),
          new T.MeshBasicMaterial({ color: "#c3b897" }),
        );
        m.position.set(
          plan.center[0] + (j - 1) * 0.19,
          plan.center[1] + 0.035,
          plan.center[2],
        );
        this.root.add(m);
        return m;
      }),
    );
    this.batch = new ObserverBatch(this.root, true, "paper-observers");
    this.group.add(this.batch.mesh);
    this.bounds = new T.Sphere(
      new T.Vector3(0, 1.2, this.plan[0].z),
      settings.roomDepth * 0.27,
    );
    this.projection = new T.Matrix4();
    this.frustum = new T.Frustum();
    this.last = null;
  }
  update(now, camera, reduced) {
    this.parent.updateWorldMatrix(true, false);
    const visible = this.frustum
      .setFromProjectionMatrix(
        this.projection.multiplyMatrices(
          camera.projectionMatrix,
          camera.matrixWorldInverse,
        ),
      )
      .intersectsSphere(
        this.bounds.clone().applyMatrix4(this.parent.matrixWorld),
      );
    this.animate = visible && !reduced;
    if (this.animate && this.last !== null)
      this.time += Math.min(64, Math.max(0, now - this.last));
    this.last = now;
    if (!visible && this.frames) return false;
    this.poses = this.actors.map((a, i) =>
      observerPose(this.time, i, this.settings, reduced),
    );
    for (const [i, a] of this.actors.entries()) a.animate(this.poses[i]);
    const lines = this.cords.geometry.attributes.position;
    this.joins = [];
    for (const [i, a] of this.actors.entries())
      for (let j = 0; j < 3; j++) {
        const end = a.anchors[j].getWorldPosition(new T.Vector3()),
          start = this.hardware.plans[i].outlets[j],
          offset = (i * 3 + j) * 2;
        lines.setXYZ(offset, ...start);
        lines.setXYZ(offset + 1, end.x, end.y, end.z);
        this.joins.push({ start, end: end.toArray() });
        this.rotors[i * 3 + j].rotation.x = (start[1] - end.y) * 8;
      }
    lines.needsUpdate = true;
    this.batch.sync();
    this.marks.update(this.actors, this.poses, camera, this.parent);
    this.frames++;
    return this.animate;
  }
  get diagnostics() {
    return {
      count: this.actors.length,
      time: this.time,
      animate: this.animate,
      frames: this.frames,
      plan: this.plan,
      actions: this.poses?.map((p) => p.action),
      joins: this.joins,
      vertices: this.batch.geometry.attributes.position.count,
      reservations: this.hardware.reservations,
      guides: this.hardware.guides,
    };
  }
  dispose() {
    release(this.root);
    this.root.clear();
  }
}
