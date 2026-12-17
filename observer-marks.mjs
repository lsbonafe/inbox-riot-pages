import * as T from "./vendor/three/three.module.min.js";
// A tiny local atlas of invented marks, not translated text or a camera assessment.
export class ObserverMarks {
  constructor() {
    const canvas = document.createElement("canvas");
    canvas.width = 1024;
    canvas.height = 256;
    const ctx = canvas.getContext("2d");
    for (let cell = 0; cell < 4; cell++) {
      const x = cell * 256;
      ctx.save();
      ctx.translate(x, 0);
      ctx.fillStyle = "#eeeade";
      ctx.strokeStyle = "#292d28";
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(12, 28);
      ctx.lineTo(237, 20);
      ctx.lineTo(244, 173);
      ctx.lineTo(116, 180);
      ctx.lineTo(64, 218);
      ctx.lineTo(73, 179);
      ctx.lineTo(15, 184);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      if (cell < 3)
        for (let row = 0; row < 2; row++)
          for (let i = 0; i < 7; i++) {
            const px = 31 + i * 27,
              py = 67 + row * 55,
              n = (i + cell * 3 + row * 5) % 5;
            ctx.beginPath();
            ctx.moveTo(px, py + 12);
            ctx.lineTo(px + 5, py - 12);
            ctx.lineTo(px + 12, py + (n % 2 ? 8 : -3));
            ctx.lineTo(px + 18, py - 14 + n * 4);
            ctx.stroke();
            if (n % 2 === 0) {
              ctx.beginPath();
              ctx.moveTo(px - 2, py + 2);
              ctx.lineTo(px + 15, py - 4);
              ctx.stroke();
            }
          }
      else {
        ctx.beginPath();
        ctx.ellipse(128, 85, 54, 35, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.beginPath();
        ctx.ellipse(128, 85, 12, 24, 0, 0, Math.PI * 2);
        ctx.stroke();
        for (let i = 0; i < 3; i++) {
          ctx.beginPath();
          ctx.moveTo(94 + i * 32, 137);
          ctx.lineTo(110 + i * 25, 157);
          ctx.stroke();
        }
      }
      ctx.restore();
    }
    this.texture = new T.CanvasTexture(canvas);
    this.texture.colorSpace = T.SRGBColorSpace;
    this.geometry = new T.BufferGeometry();
    this.geometry.setAttribute(
      "position",
      new T.Float32BufferAttribute(new Float32Array(4 * 6 * 3), 3),
    );
    this.geometry.setAttribute(
      "uv",
      new T.Float32BufferAttribute(new Float32Array(4 * 6 * 2), 2),
    );
    this.mesh = new T.Mesh(
      this.geometry,
      new T.MeshBasicMaterial({
        map: this.texture,
        transparent: true,
        forceSinglePass: true,
        alphaTest: 0.1,
        side: T.DoubleSide,
        depthWrite: false,
      }),
    );
    this.mesh.name = "observer-speech-marks";
    this.mesh.frustumCulled = false;
  }
  update(actors, poses, camera, parent) {
    const rotation = parent
        .getWorldQuaternion(new T.Quaternion())
        .invert()
        .multiply(camera.quaternion),
      right = new T.Vector3(1, 0, 0).applyQuaternion(rotation),
      up = new T.Vector3(0, 1, 0).applyQuaternion(rotation);
    const p = this.geometry.attributes.position,
      uv = this.geometry.attributes.uv,
      indices = [
        [0, 0],
        [1, 0],
        [1, 1],
        [0, 0],
        [1, 1],
        [0, 1],
      ];
    for (let i = 0; i < 4; i++) {
      const a = actors[i],
        pose = poses[i],
        active = pose.speech >= 0 || pose.thought > 0.25;
      const center = a.anchors[0]
        .getWorldPosition(new T.Vector3())
        .add(new T.Vector3(0, 0.47, 0));
      const width = active ? 0.76 : 0,
        cell = pose.thought > 0.25 ? 3 : (i + pose.speech) % 3;
      for (let j = 0; j < 6; j++) {
        const [x, y] = indices[j],
          v = center
            .clone()
            .addScaledVector(right, (x - 0.5) * width)
            .addScaledVector(up, (y - 0.5) * width * 0.8);
        p.setXYZ(i * 6 + j, v.x, v.y, v.z);
        uv.setXY(i * 6 + j, (Math.max(0, cell) + x) / 4, y);
      }
    }
    p.needsUpdate = true;
    uv.needsUpdate = true;
  }
}
