import * as T from "./vendor/three/three.module.min.js";
import { plane, line, vector } from "./writer-mesh.mjs";
// The existing silhouette expressed as joined, flat paper pieces. No volume or skin.
export function paperBody(geometry, screen, height) {
  const group = new T.Group();
  const pelvis = geometry.chair.worldSeat.reduce(
    (a, p) => a.map((v, i) => v + p[i] / 4),
    [0, 0, 0],
  );
  pelvis[2] += geometry.chair.seatThickness / 2;
  const dx = screen.keyboard[0] - pelvis[0],
    dy = screen.keyboard[1] - pelvis[1],
    length = Math.hypot(dx, dy);
  const forward = [dx / length, dy / length, 0],
    right = [forward[1], -forward[0], 0];
  const at = (x, y, z) => [
    pelvis[0] + right[0] * x + forward[0] * y,
    pelvis[1] + right[1] * x + forward[1] * y,
    z,
  ];
  group.userData.fingers = [];
  group.userData.suspensions = [];
  const suspend = (point) => {
    const cord = line([[point[0], point[1], height / 0.004], point]);
    cord.userData.glassReflection = true;
    group.add(cord);
    group.userData.suspensions.push({ point: vector(point).toArray(), cord });
  };
  const material = new T.MeshStandardMaterial({
    color: "#171815",
    roughness: 1,
    side: T.DoubleSide,
  });
  const patch = (points) => {
    const mesh = plane(points, material);
    group.add(mesh);
    return mesh;
  };
  patch([
    at(-37, 0, 325),
    at(37, 0, 325),
    at(45, 22, pelvis[2]),
    at(-45, 22, pelvis[2]),
  ]);
  patch([
    at(-45, 22, pelvis[2]),
    at(45, 22, pelvis[2]),
    at(30, 105, pelvis[2] - 10),
    at(-30, 105, pelvis[2] - 10),
  ]);
  for (const side of [-1, 1]) {
    const x = side * 22;
    patch([
      at(x - 10, 98, pelvis[2]),
      at(x + 10, 98, pelvis[2]),
      at(x + 7, 115, 8),
      at(x - 7, 115, 8),
    ]);
    patch([
      at(x - 9, 112, 8),
      at(x + 9, 112, 8),
      at(x + 11, 152, 2),
      at(x - 9, 156, 2),
    ]);
    const shoulder = at(side * 36, 0, 309),
      elbow = at(side * 41, 80, geometry.table.height + 12);
    const wrist = [
      screen.keyboard[0] + right[0] * side * 18,
      screen.keyboard[1] + right[1] * side * 18,
      geometry.table.height + 7,
    ];
    const strip = (a, b, w) =>
      patch([
        a.map((v, i) => v + right[i] * w),
        a.map((v, i) => v - right[i] * w),
        b.map((v, i) => v - right[i] * w * 0.65),
        b.map((v, i) => v + right[i] * w * 0.65),
      ]);
    strip(shoulder, elbow, 13);
    strip(elbow, wrist, 10);
    const palm = wrist.map((v, i) => v + forward[i] * 14);
    strip(wrist, palm, 9);
    for (let finger = 0; finger < 4; finger++) {
      const start = palm.map((v, i) => v + right[i] * (finger - 1.5) * 4.3),
        end = start.map(
          (v, i) => v + forward[i] * (14 - Math.abs(finger - 1.5) * 3),
        );
      group.userData.fingers.push(strip(start, end, 1.5));
    }
    suspend(wrist);
  }
  const crown = at(0, 8, 410);
  suspend(crown);
  group.userData.pelvis = pelvis;
  group.userData.eye = at(0, 16, 380);
  group.userData.forward = forward;
  const staticPieces = group.children.filter(
    (o) => o.isMesh && !group.userData.fingers.includes(o),
  );
  const arrays = { position: [], normal: [], uv: [] };
  for (const mesh of staticPieces) {
    const g = mesh.geometry.toNonIndexed();
    for (const name of Object.keys(arrays))
      arrays[name].push(...g.attributes[name].array);
    g.dispose();
    mesh.geometry.dispose();
    group.remove(mesh);
  }
  const batched = new T.BufferGeometry();
  for (const [name, values] of Object.entries(arrays))
    batched.setAttribute(
      name,
      new T.Float32BufferAttribute(values, name === "uv" ? 2 : 3),
    );
  const paper = new T.Mesh(batched, material);
  paper.name = "paper-body";
  paper.castShadow = true;
  group.add(paper);
  const fingers = group.userData.fingers,
    values = [],
    base = [],
    ranges = [];
  for (const finger of fingers) {
    const g = finger.geometry.toNonIndexed(),
      a = g.attributes.position;
    ranges.push([values.length / 3, a.count]);
    values.push(...a.array);
    base.push(...a.array);
    g.dispose();
    finger.geometry.dispose();
    group.remove(finger);
  }
  const fg = new T.BufferGeometry();
  fg.setAttribute("position", new T.Float32BufferAttribute(values, 3));
  fg.computeVertexNormals();
  const fm = new T.Mesh(fg, material);
  fm.name = "paper-fingers";
  fm.castShadow = true;
  group.add(fm);
  group.userData.syncFingers = () => {
    const p = fg.attributes.position;
    fingers.forEach((finger, j) => {
      const [start, count] = ranges[j];
      for (let i = start; i < start + count; i++)
        p.setY(i, base[i * 3 + 1] + finger.position.y);
    });
    p.needsUpdate = true;
  };
  return group;
}
