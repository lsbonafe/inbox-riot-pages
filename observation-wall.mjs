import * as T from "./vendor/three/three.module.min.js";
import { MachineMesh } from "./machine-mesh.mjs";
import { observationGlass } from "./observation-glass.mjs";
import { observationOptics } from "./observation-optics.mjs";
import { RoomReflection } from "./room-reflection.mjs";
import { transmissionCoverage } from "./glass-optics.mjs";
import { observationSections } from "./room-design.mjs";

export class ObservationWall {
  constructor(parent, plan, settings) {
    this.plan = plan;
    this.settings = settings;
    const { height: h, glass: g } = plan;
    this.group = new T.Group();
    this.group.name = "observation-wall";
    parent.add(this.group);
    this.image = new T.Mesh(
      new T.PlaneGeometry(g.width, g.height),
      new T.MeshBasicMaterial({ color: "#28312e", toneMapped: false }),
    );
    this.image.rotation.y = Math.PI;
    this.image.position.set(0, h / 2, g.image);
    this.image.name = "camera-wall-image";
    this.group.add(this.image);
    if (!plan.enabled) return;
    const m = new MachineMesh(),
      rim = settings.rim,
      total = g.image - g.front;
    m.materials.shell.color.set("#202624");
    m.materials.shell.userData.boxEdges = true;
    m.materials.shell.roughness = 0.72;
    m.materials.metal.color.set("#535a56");
    m.materials.edge = new T.MeshStandardMaterial({
      color: settings.tint,
      roughness: 0.22,
      metalness: 0,
    });
    for (const sign of [-1, 1]) {
      const y = h / 2 + sign * (g.height / 2 + rim / 2),
        x = sign * (g.width / 2 + rim / 2);
      m.box(
        "shell",
        [0, y, g.front + total / 2],
        [g.width + 2 * rim, rim, total + 0.035],
      );
      m.box(
        "shell",
        [x, h / 2, g.front + total / 2],
        [rim, g.height, total + 0.035],
      );
      for (let j = 0; j < 9; j++) {
        const yy = (h - g.height) / 2 + 0.25 + (j * (g.height - 0.5)) / 8;
        m.box("metal", [x, yy, g.front - 0.018], [rim * 0.62, 0.12, 0.025]);
        m.cylinder("black", [x, yy, g.front - 0.033], 0.012, 0.008, [
          Math.PI / 2,
          0,
          0,
        ]);
      }
    }
    for (const section of observationSections(plan, settings)) {
      m.box("black", section.gasket.position, section.gasket.size);
      m.box("edge", section.edge.position, section.edge.size);
      for (const layer of [0.33, 0.67]) {
        const p = [...section.edge.position],
          s = [...section.edge.size];
        p[2] = g.front + settings.thickness * layer;
        s[section.axis] += 0.001;
        s[2] = 0.0015;
        m.box("edge", p, s);
      }
    }
    this.group.add(m.finish());
    parent.updateWorldMatrix(true, false);
    const material = (
      settings.optics.mode === "overlay" ? observationGlass : observationOptics
    )(plan, settings, parent.matrixWorld.clone().invert());
    this.pane = new T.Mesh(new T.PlaneGeometry(g.width, g.height), material);
    this.pane.name = "observation-glazing";
    this.pane.rotation.y = Math.PI;
    this.pane.position.set(0, h / 2, g.front);
    this.pane.renderOrder = 2;
    this.group.add(this.pane);
    this.image.visible = settings.optics.mode === "overlay";
  }
  prepareReflection(parent, eye, maxPixels) {
    if (!this.pane) return;
    const s = this.settings;
    this.imageSize = transmissionCoverage(
      parent.worldToLocal(eye.clone()).toArray(),
      this.plan.glass,
      this.plan.height,
      s.optics,
      s.thickness,
      s.recess,
    );
    this.image.geometry.dispose();
    this.image.geometry = new T.PlaneGeometry(...this.imageSize);
    if (this.settings.optics.mode === "overlay") return;
    this.reflection = new RoomReflection(parent, this.plan, eye, {
      ...this.settings.optics,
      pixelBudget: Math.floor(maxPixels / 3),
    });
    const u = this.pane.material.uniforms;
    u.reflectionMap.value = this.reflection.target.texture;
    u.reflectionMatrix.value.copy(this.reflection.matrix);
    u.imageSize.value.set(...this.imageSize);
    u.reflectionTexel.value.set(
      1 / this.reflection.target.width,
      1 / this.reflection.target.height,
    );
  }
  updateReflection(renderer, scene, camera, now) {
    if (!this.reflection) return;
    const direction = camera.getWorldDirection(new T.Vector3());
    const normal = new T.Vector3(0, 0, 1).transformDirection(
      this.group.parent.matrixWorld,
    );
    if (direction.dot(normal) < 0.15) return;
    this.reflection.update(renderer, scene, [this.group], now);
  }
  setVideo(texture) {
    const m = this.image.material;
    m.map = texture;
    m.color.set("#ffffff");
    m.needsUpdate = true;
    const u = this.pane?.material.uniforms;
    if (u?.videoMap) {
      u.videoMap.value = texture;
      u.videoRepeat.value.copy(texture.repeat);
      u.videoOffset.value.copy(texture.offset);
      u.live.value = true;
    }
    this.live = true;
  }
  dispose() {
    this.reflection?.dispose();
  }
  get diagnostics() {
    return {
      ...this.plan.glass,
      enabled: this.plan.enabled,
      live: !!this.live,
      reflection: this.reflection
        ? "cached-room-planar"
        : "analytic-ceiling-diffusers",
      mode: this.settings.optics.mode,
      reflectionFrames: this.reflection?.frames || 0,
      reflectionCalls: this.reflection?.calls || 0,
      reflectionPixels: this.reflection?.pixels || 0,
      imageSize: this.imageSize,
    };
  }
}
