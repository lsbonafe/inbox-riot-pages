import * as T from "./vendor/three/three.module.min.js";
// Flatten articulated paper and repeated hardware into bounded draw calls.
export class ObserverBatch {
  constructor(root, dynamic, name) {
    root.updateMatrixWorld(true);
    this.parts = [];
    const positions = [],
      colors = [],
      normals = [],
      matrix = new T.Matrix4();
    root.traverse((o) => {
      if (!o.isMesh) return;
      const source = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry;
      for (let n = 0; n < (o.isInstancedMesh ? o.count : 1); n++) {
        if (o.isInstancedMesh) o.getMatrixAt(n, matrix);
        else matrix.identity();
        const offset = positions.length / 3,
          p = source.attributes.position,
          normal = source.attributes.normal;
        this.parts.push({
          object: o,
          instance: matrix.clone(),
          offset,
          source: p,
          normal,
        });
        for (let i = 0; i < p.count; i++) {
          positions.push(0, 0, 0);
          colors.push(
            o.material.color.r,
            o.material.color.g,
            o.material.color.b,
          );
          normals.push(0, 1, 0);
        }
      }
      if (source !== o.geometry) source.dispose();
    });
    this.geometry = new T.BufferGeometry();
    for (const [name, values] of Object.entries({
      position: positions,
      color: colors,
      normal: normals,
    }))
      this.geometry.setAttribute(name, new T.Float32BufferAttribute(values, 3));
    if (dynamic) this.geometry.attributes.position.setUsage(T.DynamicDrawUsage);
    this.mesh = new T.Mesh(
      this.geometry,
      new T.MeshStandardMaterial({
        vertexColors: true,
        side: T.DoubleSide,
        roughness: 0.94,
        metalness: 0,
      }),
    );
    this.mesh.name = name;
    this.mesh.userData.glassReflection = true;
    this.mesh.frustumCulled = false;
    this.root = root;
    this.matrix = new T.Matrix4();
    this.normalMatrix = new T.Matrix3();
    this.v = new T.Vector3();
    this.sync();
  }
  sync() {
    this.root.updateMatrixWorld(true);
    const p = this.geometry.attributes.position,
      n = this.geometry.attributes.normal;
    for (const part of this.parts) {
      this.matrix.multiplyMatrices(part.object.matrixWorld, part.instance);
      this.normalMatrix.getNormalMatrix(this.matrix);
      for (let i = 0; i < part.source.count; i++) {
        this.v.fromBufferAttribute(part.source, i).applyMatrix4(this.matrix);
        p.setXYZ(part.offset + i, this.v.x, this.v.y, this.v.z);
        if (part.normal) {
          this.v
            .fromBufferAttribute(part.normal, i)
            .applyNormalMatrix(this.normalMatrix);
          n.setXYZ(part.offset + i, this.v.x, this.v.y, this.v.z);
        }
      }
    }
    p.needsUpdate = true;
    n.needsUpdate = true;
  }
}
