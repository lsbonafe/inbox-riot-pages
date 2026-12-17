import { sharedSurface } from "./writer-surface.mjs";
import * as T from "./vendor/three/three.module.min.js";
import { finishPixels, finishUV } from "./room-finish.mjs";

export function finishMaterial(finish, floor, axes) {
  const texture = new T.DataTexture(
    finishPixels(finish, floor),
    finish.textureSize,
    finish.textureSize,
  );
  texture.colorSpace = T.SRGBColorSpace;
  texture.wrapS = texture.wrapT = T.RepeatWrapping;
  texture.magFilter = T.LinearFilter;
  texture.minFilter = T.LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.anisotropy = 4;
  texture.needsUpdate = true;
  return sharedSurface(
    new T.MeshStandardMaterial({
      map: texture,
      color: "#ffffff",
      roughness: floor ? 0.96 : 1,
      metalness: 0,
    }),
    finish,
    floor ? 1 : 2,
    axes,
  );
}

// World-anchored UVs match the reader's source coordinates, including after resize.
export function mapRoomFinish(mesh, axes, finish) {
  mesh.updateWorldMatrix(true, false);
  const geometry = mesh.geometry,
    p = geometry.attributes.position,
    n = geometry.attributes.normal;
  geometry.setAttribute("uv1", geometry.attributes.uv.clone());
  const uv = geometry.attributes.uv,
    normalMatrix = new T.Matrix3().getNormalMatrix(mesh.matrixWorld);
  for (let i = 0; i < p.count; i++) {
    const point = new T.Vector3()
      .fromBufferAttribute(p, i)
      .applyMatrix4(mesh.matrixWorld);
    const normal = new T.Vector3()
      .fromBufferAttribute(n, i)
      .applyNormalMatrix(normalMatrix);
    const value = finishUV(
      [point.x / 0.004, -point.z / 0.004, point.y / 0.004],
      [normal.x, -normal.z, normal.y],
      axes,
      finish,
    );
    uv.setXY(i, ...value);
  }
  uv.needsUpdate = true;
}
