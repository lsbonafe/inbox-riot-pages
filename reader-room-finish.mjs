import { makeReceiver } from "./vendor/operator-scene/night-room-lighting.js";
import {
  cameraOrigin,
  receiverFrame,
  unprojectAtDepth,
  sub,
  dot,
  add,
  mul,
} from "./vendor/operator-scene/screen-room-lighting.js";
import { validateRoomFinish } from "./room-finish.mjs";

// Intersect the same 3D skirting profile used in WriterRoom, ahead of the wall.
export function finishedReceiver(camera, finish) {
  validateRoomFinish(finish);
  const base = makeReceiver(camera, { cornerRadius: 0 }),
    eye = cameraOrigin(camera),
    axes = receiverFrame(camera);
  const h = finish.skirtingHeight / 0.004,
    d = finish.skirtingDepth / 0.004,
    wallDepth = 2100;
  return (x, y) => {
    const original = base(x, y),
      direction = sub(unprojectAtDepth([x, y], camera.distance, camera), eye);
    const dv = -dot(direction, axes.front),
      candidates = original ? [original] : [];
    if (dv > 0) {
      const t = (wallDepth - d) / dv,
        p = add(eye, mul(direction, t));
      if (p[2] >= 0 && p[2] <= h)
        candidates.push({
          point: p,
          normal: axes.front,
          surface: "skirting",
          t,
        });
    }
    if (direction[2] < 0) {
      const t = (h - eye[2]) / direction[2],
        depth = t * dv;
      if (t > 0 && depth >= wallDepth - d && depth <= wallDepth)
        candidates.push({
          point: add(eye, mul(direction, t)),
          normal: [0, 0, 1],
          surface: "skirting",
          t,
        });
    }
    return candidates.sort((a, b) => a.t - b.t)[0] || null;
  };
}
