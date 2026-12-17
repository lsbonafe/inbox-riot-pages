import * as T from "./vendor/three/three.module.min.js";
import { mapConcrete } from "./surface-concrete.mjs";
import { softenBoxEdges } from "./box-surface.mjs";

// One local texture pack and one static room-light probe per opened room.
export class RoomMaterials {
  constructor(renderer, settings) {
    this.renderer = renderer;
    this.settings = settings;
    this.textures = [];
    this.status = "baseline";
  }
  async prepare(scene, envelope) {
    if (this.settings.mode === "baseline") return;
    if (this.settings.mode === "black") {
      scene.traverse((o) => {
        const m = o.material;
        if (m?.userData.surface !== "concrete") return;
        m.color.set(this.settings.blackColor);
        m.roughness = 0.96;
        m.metalness = 0;
        m.onBeforeCompile = () => {};
        m.customProgramCacheKey = () => "plain-black-construction";
        m.needsUpdate = true;
      });
      this.status = "ready";
      return;
    }
    this.status = "loading";
    const loader = new T.TextureLoader();
    try {
      await Promise.all(
        ["color", "normal", "roughness"].map(
          (name) =>
            new Promise((resolve, reject) => {
              this.textures.push(
                loader.load(
                  new URL(
                    `./assets/materials/concrete/${name}.jpg`,
                    import.meta.url,
                  ).href,
                  resolve,
                  undefined,
                  reject,
                ),
              );
            }),
        ),
      );
      if (this.disposed) return;
      for (const [i, t] of this.textures.entries()) {
        t.colorSpace = i === 0 ? T.SRGBColorSpace : T.NoColorSpace;
        t.wrapS = t.wrapT = T.RepeatWrapping;
        t.anisotropy = Math.min(
          4,
          this.renderer.capabilities.getMaxAnisotropy(),
        );
      }
      const materials = new Set();
      scene.traverse((o) => {
        for (const m of [o.material].flat()) if (m) materials.add(m);
      });
      for (const m of materials) {
        if (m.userData.surface === "concrete")
          mapConcrete(m, this.textures, this.settings);
      }
      scene.traverse((o) => {
        if (o.material?.userData.boxEdges) o.receiveShadow = true;
      });
      const generator = new T.PMREMGenerator(this.renderer);
      const captureStart = performance.now();
      try {
        this.probe = generator.fromScene(scene, 0.04, 0.1, 45, {
          size: 128,
          position: envelope.localToWorld(new T.Vector3(0, 3, 1)),
        });
      } finally {
        this.captureMs = performance.now() - captureStart;
        generator.dispose();
      }
      for (const m of materials) {
        const role = m.userData.surface;
        if (!role || role === "concrete" || !m.isMeshStandardMaterial) continue;
        m.envMap = this.probe.texture;
        if (m.userData.boxEdges) softenBoxEdges(m, this.settings.edgeRadius);
        m.envMapIntensity = this.settings.reflectionStrength;
        if (["metal", "steel", "brass", "copper"].includes(role)) {
          m.metalness = 0.9;
          m.roughness = role === "copper" || role === "brass" ? 0.42 : 0.35;
        } else {
          m.metalness = 0;
          m.roughness = ["black", "ceramic", "substrate"].includes(role)
            ? 0.84
            : 0.52;
        }
        m.needsUpdate = true;
      }
      this.status = "ready";
    } catch (error) {
      this.status = "unavailable";
      if (!this.disposed)
        console.warn(
          "Room material study unavailable; retaining base materials.",
          error,
        );
    }
  }
  dispose() {
    this.disposed = true;
    for (const t of this.textures) t.dispose();
    this.probe?.dispose();
  }
  get diagnostics() {
    return {
      mode: this.settings.mode,
      status: this.status,
      maps: this.textures.length,
      probeSize: this.probe ? 128 : 0,
      probePixels: this.probe ? this.probe.width * this.probe.height : 0,
      captureMs: this.captureMs || 0,
    };
  }
}
