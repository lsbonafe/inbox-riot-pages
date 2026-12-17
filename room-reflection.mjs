import * as T from "./vendor/three/three.module.min.js";
import { reflectionView } from "./glass-optics.mjs";

// One fixed-eye planar cache. It never captures the webcam or the glass itself.
export class RoomReflection {
  constructor(parent, plan, eye, settings) {
    this.settings = settings;
    const view = reflectionView(
      parent.worldToLocal(eye.clone()).toArray(),
      plan.glass,
      plan.height,
      settings.reflectionSize,
      settings.pixelBudget,
    );
    this.target = new T.WebGLRenderTarget(view.width, view.height, {
      type: T.HalfFloatType,
      depthBuffer: true,
    });
    this.camera = new T.PerspectiveCamera();
    this.camera.position.copy(parent.localToWorld(new T.Vector3(...view.eye)));
    parent.getWorldQuaternion(this.camera.quaternion);
    this.camera.projectionMatrix.makePerspective(
      view.left,
      view.right,
      view.top,
      view.bottom,
      view.near,
      view.far,
    );
    this.camera.projectionMatrixInverse
      .copy(this.camera.projectionMatrix)
      .invert();
    this.camera.updateMatrixWorld();
    this.matrix = new T.Matrix4()
      .set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1)
      .multiply(this.camera.projectionMatrix)
      .multiply(this.camera.matrixWorldInverse);
    this.frames = 0;
    this.last = -Infinity;
    this.calls = 0;
    this.pixels = view.width * view.height;
    this.dirty = true;
  }
  update(renderer, scene, excluded, now) {
    if (!this.dirty || now - this.last < this.settings.refreshMs) return false;
    const target = renderer.getRenderTarget(),
      shadow = renderer.shadowMap.autoUpdate;
    const shadowDirty = renderer.shadowMap.needsUpdate;
    // At this distance tiny fasteners/vents are subpixel; reflect the actual major surfaces.
    const names = new Set([
      "floor",
      "backdrop",
      "end-wall",
      "desk",
      "desk-leg",
      "seat",
      "chair-leg",
      "chair-back",
      "display",
      "keyboard",
      "paper-body",
    ]);
    const omitted = [...excluded];
    scene.traverse((o) => {
      if (!o.isMesh && !o.isLine && !o.isSprite) return;
      let keep = !!o.userData.glassReflection;
      for (let p = o; p; p = p.parent) if (names.has(p.name)) keep = true;
      // Hairline suspensions and fingertips resolve below a pixel in the distant cache.
      if (o.isLine || o.name === "paper-fingers") keep = false;
      if (!keep) omitted.push(o);
    });
    const visible = omitted.map((o) => o.visible);
    const calls = renderer.info.render.calls;
    try {
      omitted.forEach((o) => {
        o.visible = false;
      });
      renderer.shadowMap.autoUpdate = false;
      renderer.shadowMap.needsUpdate = false;
      renderer.setRenderTarget(this.target);
      renderer.clear();
      renderer.render(scene, this.camera);
      this.last = now;
      this.frames++;
      this.dirty = false;
      this.calls = renderer.info.render.calls - calls;
    } finally {
      omitted.forEach((o, i) => {
        o.visible = visible[i];
      });
      renderer.shadowMap.autoUpdate = shadow;
      renderer.shadowMap.needsUpdate = shadowDirty;
      renderer.setRenderTarget(target);
    }
    return true;
  }
  dispose() {
    this.target.dispose();
  }
}
