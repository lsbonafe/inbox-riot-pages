import * as T from "./vendor/three/three.module.min.js";

// Repeated fasteners and vents share geometry/material batches, including on resize.
export class MachineMesh {
  constructor(palette) {
    this.group = new T.Group();
    this.materials = {
      shell: new T.MeshStandardMaterial({
        color: "#d4d8cc",
        roughness: 0.42,
        metalness: 0.25,
      }),
      dark: new T.MeshStandardMaterial({
        color: "#182421",
        roughness: 0.56,
        metalness: 0.35,
      }),
      metal: new T.MeshStandardMaterial({
        color: "#717d76",
        roughness: 0.35,
        metalness: 0.65,
      }),
      brass: new T.MeshStandardMaterial({
        color: "#a08b62",
        roughness: 0.4,
        metalness: 0.6,
      }),
      black: new T.MeshStandardMaterial({ color: "#080e0d", roughness: 0.9 }),
      glow: new T.MeshBasicMaterial({ color: "#7acdbd" }),
    };
    for (const [role, m] of Object.entries(this.materials))
      m.userData.surface = role;
    if (palette) {
      this.materials.shell.color.set(palette.shell);
      this.materials.metal.color.set(palette.metal);
      this.materials.glow.color.set(palette.indicator);
    }
    this.batches = new Map();
  }
  part(shape, material, position, scale, rotation = [0, 0, 0]) {
    const key = shape + material;
    if (!this.batches.has(key))
      this.batches.set(key, { shape, material, parts: [] });
    const part = { position, scale, rotation };
    this.batches.get(key).parts.push(part);
    return part;
  }
  box(material, position, scale) {
    this.part("box", material, position, scale);
  }
  cylinder(material, position, radius, length, rotation = [0, 0, 0]) {
    this.part(
      "cylinder",
      material,
      position,
      [radius, length, radius],
      rotation,
    );
  }
  ring(material, position, radius, rotation = [Math.PI / 2, 0, 0]) {
    return this.part(
      "ring",
      material,
      position,
      [radius, radius, radius],
      rotation,
    );
  }
  housing(width, height, depth, material = "shell") {
    const w = width / 2,
      r = Math.min(0.07, height / 4),
      shape = new T.Shape();
    shape.moveTo(-w + r, 0);
    shape.lineTo(w - r, 0);
    shape.quadraticCurveTo(w, 0, w, r);
    shape.lineTo(w, height - r);
    shape.quadraticCurveTo(w, height, w - r, height);
    shape.lineTo(-w + r, height);
    shape.quadraticCurveTo(-w, height, -w, height - r);
    shape.lineTo(-w, r);
    shape.quadraticCurveTo(-w, 0, -w + r, 0);
    const geometry = new T.ExtrudeGeometry(shape, {
      depth,
      bevelEnabled: false,
      curveSegments: 4,
      steps: 1,
    });
    const mesh = new T.Mesh(geometry, this.materials[material]);
    mesh.userData.glassReflection = true;
    this.group.add(mesh);
    return mesh;
  }
  finish() {
    const transform = new T.Object3D();
    for (const { shape, material, parts } of this.batches.values()) {
      const geometry =
        shape === "box"
          ? new T.BoxGeometry(1, 1, 1)
          : shape === "ring"
            ? new T.TorusGeometry(1, 0.16, 6, 24)
            : new T.CylinderGeometry(1, 1, 1, 16);
      const mesh = new T.InstancedMesh(
        geometry,
        this.materials[material],
        parts.length,
      );
      for (const [i, p] of parts.entries()) {
        transform.position.set(...p.position);
        transform.scale.set(...p.scale);
        transform.rotation.set(...p.rotation);
        transform.updateMatrix();
        mesh.setMatrixAt(i, transform.matrix);
        p.mesh = mesh;
        p.index = i;
      }
      mesh.computeBoundingSphere();
      this.group.add(mesh);
    }
    // Dispose even palette entries unused by this particular assembly.
    const used = new Set();
    this.group.traverse((o) => {
      if (o.material) used.add(o.material);
    });
    for (const m of Object.values(this.materials))
      if (!used.has(m)) m.dispose();
    return this.group;
  }
}
