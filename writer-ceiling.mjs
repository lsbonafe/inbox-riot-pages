import * as T from "./vendor/three/three.module.min.js";
import { ceilingLayout, indicatorLevel } from "./ceiling-layout.mjs";
import { ceilingTexture } from "./ceiling-texture.mjs";

// All geometry is owned by WriterRoom and released with its scene.
export class WriterCeiling {
  constructor(parent, settings, reserved) {
    this.settings = settings.ceiling;
    this.reservations = !reserved
      ? []
      : Array.isArray(reserved)
        ? reserved
        : [reserved];
    this.group = new T.Group();
    this.group.name = "circuit-ceiling";
    this.group.position.y = settings.roomHeight;
    parent.add(this.group);
    const width = settings.roomDepth,
      depth = settings.roomWidth;
    this.modules = ceilingLayout(width, depth, this.settings, reserved);
    const texture = new T.CanvasTexture(
      ceilingTexture(this.settings.textureSize, width, depth, this.modules),
    );
    texture.colorSpace = T.SRGBColorSpace;
    texture.anisotropy = 4;
    const board = new T.Mesh(
      new T.PlaneGeometry(width, depth),
      new T.MeshStandardMaterial({
        map: texture,
        roughness: 0.7,
        metalness: 0.25,
      }),
    );
    board.rotation.x = Math.PI / 2;
    board.userData.glassReflection = true;
    this.group.add(board);
    const styles = {
      rim: ["#202728", 0.5],
      substrate: ["#111b1b", 0.2],
      ceramic: ["#101314", 0.1],
      steel: ["#3a4140", 0.7],
      copper: ["#857453", 0.65],
      socket: ["#242d2b", 0.35],
    };
    const boxes = Object.fromEntries(Object.keys(styles).map((k) => [k, []]));
    const box = (kind, x, y, z, w, h, d) =>
      boxes[kind].push([x, y, z, w, h, d]);
    for (const sign of [-1, 1]) {
      box("rim", sign * (width / 2 - 0.07), -0.08, 0, 0.14, 0.16, depth - 0.28);
      box("rim", 0, -0.08, sign * (depth / 2 - 0.07), width, 0.16, 0.14);
    }
    // Continuous rails carry service cassettes; small components sit inside those assemblies.
    for (const sign of [-1, 1]) {
      box("rim", sign * width * 0.25, -0.2, 0, 0.12, 0.28, depth - 0.4);
      box("steel", sign * width * 0.25, -0.34, 0, 0.19, 0.035, depth - 0.4);
      box("rim", 0, -0.2, sign * depth * 0.25, width - 0.4, 0.28, 0.12);
    }
    this.lights = [];
    for (const m of this.modules) {
      const { x, z, width: w, depth: d, hero, kind } = m;
      box("substrate", x, -0.04, z, w, 0.07, d);
      for (const side of [-1, 1]) {
        box("rim", x + side * w * 0.48, -0.14, z, 0.055, 0.22, d);
        box("rim", x, -0.14, z + side * d * 0.48, w, 0.22, 0.055);
      }
      if (hero || kind === 0) {
        const n = hero ? 3 : 2,
          cellW = (w * 0.7) / n,
          cellD = (d * 0.64) / 2;
        for (let col = 0; col < n; col++)
          for (let row = 0; row < 2; row++) {
            const xx = x + (col - (n - 1) / 2) * cellW,
              zz = z + (row - 0.5) * cellD;
            box("socket", xx, -0.13, zz, cellW * 0.82, 0.12, cellD * 0.82);
            box("ceramic", xx, -0.22, zz, cellW * 0.72, 0.1, cellD * 0.72);
            for (let j = 0; j < 9; j++)
              box(
                "steel",
                xx + (j - 4) * cellW * 0.07,
                -0.32,
                zz,
                cellW * 0.025,
                0.13,
                cellD * 0.68,
              );
            for (let j = 0; j < 6; j++)
              for (const side of [-1, 1])
                box(
                  "copper",
                  xx + side * cellW * 0.42,
                  -0.13,
                  zz + (j - 2.5) * cellD * 0.1,
                  0.04,
                  0.025,
                  0.024,
                );
          }
      } else if (kind === 1) {
        // Parallel removable blades have their connectors on one service spine.
        box("socket", x, -0.09, z - d * 0.34, w * 0.83, 0.12, d * 0.12);
        for (let col = 0; col < 8; col++) {
          const xx = x + (col - 3.5) * w * 0.103;
          box("steel", xx, -0.2, z + d * 0.02, w * 0.069, 0.24, d * 0.68);
          box("ceramic", xx, -0.33, z, w * 0.052, 0.02, d * 0.55);
          box("copper", xx, -0.15, z - d * 0.3, w * 0.042, 0.025, d * 0.075);
        }
      } else {
        // Power/interface cassettes: broad sealed lids and a narrower vent lane.
        for (const side of [-1, 1]) {
          box(
            "socket",
            x + side * w * 0.21,
            -0.15,
            z,
            w * 0.34,
            0.22,
            d * 0.72,
          );
          box(
            "steel",
            x + side * w * 0.21,
            -0.27,
            z,
            w * 0.29,
            0.025,
            d * 0.67,
          );
          for (let j = 0; j < 12; j++)
            box(
              "ceramic",
              x + side * w * 0.21,
              -0.286,
              z + (j - 5.5) * d * 0.041,
              w * 0.22,
              0.012,
              d * 0.012,
            );
        }
      }
      for (let j = 0; j < 3; j++)
        this.lights.push({
          x: x - w * 0.37 + j * 0.085,
          y: -0.17,
          z: z - d * 0.44,
          phase: (m.phase + j * 0.213) % 1,
          color: new T.Color(j === 2 ? "#e4a04a" : "#7fd4a8"),
        });
    }
    const geometry = new T.BoxGeometry(1, 1, 1),
      transform = new T.Object3D();
    for (const [kind, items] of Object.entries(boxes)) {
      const [color, metalness] = styles[kind];
      const mesh = new T.InstancedMesh(
        geometry,
        new T.MeshStandardMaterial({ color, metalness, roughness: 0.48 }),
        items.length,
      );
      // The distant glass cache needs the traced board and rim, not subpixel chips.
      mesh.userData.glassReflection = kind === "rim";
      mesh.material.userData.surface = kind;
      mesh.material.userData.boxEdges = true;
      for (const [i, p] of items.entries()) {
        transform.position.set(...p.slice(0, 3));
        transform.scale.set(...p.slice(3));
        transform.updateMatrix();
        mesh.setMatrixAt(i, transform.matrix);
      }
      mesh.computeBoundingSphere();
      this.group.add(mesh);
    }
    this.leds = new T.InstancedMesh(
      new T.BoxGeometry(0.035, 0.014, 0.035),
      new T.MeshBasicMaterial({ color: "#ffffff" }),
      this.lights.length,
    );
    for (const [i, p] of this.lights.entries()) {
      transform.position.set(p.x, p.y, p.z);
      transform.scale.set(1, 1, 1);
      transform.updateMatrix();
      this.leds.setMatrixAt(i, transform.matrix);
      this.leds.setColorAt(i, p.color);
    }
    this.leds.computeBoundingSphere();
    this.leds.instanceColor.setUsage(T.DynamicDrawUsage);
    this.group.add(this.leds);
    this.color = new T.Color();
    this.frame = 0;
    this.animate = false;
  }
  update(time, visible, reduced) {
    this.animate = visible && this.settings.blink && !reduced;
    if (!visible) return;
    for (const [i, p] of this.lights.entries())
      this.leds.setColorAt(
        i,
        this.color
          .copy(p.color)
          .multiplyScalar(
            indicatorLevel(
              time,
              p.phase,
              this.settings.blinkPeriodMs,
              !this.animate,
            ),
          ),
      );
    this.leds.instanceColor.needsUpdate = true;
    this.frame++;
  }
  get diagnostics() {
    return {
      modules: this.modules.length,
      reservations: this.reservations,
      indicators: this.lights.length,
      animated: this.animate,
      frame: this.frame,
      brightness: Array.from(this.leds.instanceColor.array.slice(0, 18)),
    };
  }
}
