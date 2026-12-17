import * as T from "./vendor/three/three.module.min.js";
import { elbowJoint } from "./observer-score.mjs";
const ink = () =>
  new T.MeshStandardMaterial({
    color: "#141513",
    roughness: 1,
    side: T.DoubleSide,
  });
function cut(parent, points, material, z = 0) {
  const shape = new T.Shape(points.map((p) => new T.Vector2(...p))),
    mesh = new T.Mesh(new T.ShapeGeometry(shape), material);
  mesh.position.z = z;
  parent.add(mesh);
  return mesh;
}
function strip(parent, material, width) {
  return cut(
    parent,
    [
      [-width / 2, 0],
      [width / 2, 0],
      [width * 0.38, 1],
      [-width * 0.4, 1],
    ],
    material,
  );
}
function bone(mesh, a, b) {
  const delta = new T.Vector3(...b).sub(new T.Vector3(...a));
  mesh.position.set(...a);
  mesh.quaternion.setFromUnitVectors(
    new T.Vector3(0, 1, 0),
    delta.clone().normalize(),
  );
  mesh.scale.y = delta.length();
}
export function paperObserver(plan) {
  const root = new T.Group(),
    material = ink(),
    body = new T.Group(),
    head = new T.Group();
  root.position.set(plan.x, 0, plan.z);
  root.rotation.y = plan.yaw;
  root.scale.setScalar(plan.scale);
  root.add(body);
  body.position.set(0, 0.57, 0);
  // Rounded lowered head, projecting shoulder and tapering jacket from the owner's reference.
  cut(
    body,
    [
      [-0.23, 0],
      [-0.3, 0.24],
      [-0.34, 0.57],
      [-0.25, 0.61],
      [-0.3, 0.66],
      [-0.09, 0.64],
      [-0.04, 0.74],
      [0.13, 0.7],
      [0.24, 0.51],
      [0.19, 0.34],
      [0.26, 0.12],
      [0.07, 0.03],
    ],
    material,
  );
  head.position.set(0.035, 0.71, 0.12);
  body.add(head);
  cut(
    head,
    [
      [-0.125, 0.04],
      [-0.155, 0.16],
      [-0.14, 0.29],
      [-0.085, 0.36],
      [0.015, 0.385],
      [0.12, 0.36],
      [0.17, 0.28],
      [0.165, 0.17],
      [0.195, 0.13],
      [0.15, 0.105],
      [0.125, 0.02],
      [0.05, -0.025],
      [-0.03, -0.03],
    ],
    material,
  );
  const eye = cut(
    head,
    [
      [0.095, 0.17],
      [0.142, 0.165],
      [0.133, 0.149],
      [0.105, 0.15],
    ],
    new T.MeshBasicMaterial({ color: "#eeeee6", side: T.DoubleSide }),
    0.004,
  );
  eye.name = "paper-white-eye";
  const backEye = eye.clone();
  backEye.position.z = -0.004;
  head.add(backEye);
  const arms = [];
  for (const side of [-1, 1]) {
    const upper = strip(body, material, 0.095),
      lower = strip(body, material, 0.052),
      hand = new T.Group();
    body.add(hand);
    cut(
      hand,
      [
        [-0.035, -0.03],
        [0.025, -0.04],
        [0.04, 0.045],
        [0.075, 0.115],
        [0.055, 0.13],
        [0.015, 0.075],
        [-0.035, 0.065],
      ],
      material,
    );
    for (let j = 0; j < 3; j++)
      cut(
        hand,
        [
          [-0.021 + j * 0.016, 0.045],
          [-0.012 + j * 0.016, 0.05],
          [0.014 + j * 0.016, 0.1 - j * 0.012],
          [0.006 + j * 0.016, 0.104 - j * 0.012],
        ],
        material,
        0.001,
      );
    arms.push({ side, upper, lower, hand });
    const thigh = strip(root, material, 0.13),
      shin = strip(root, material, 0.08);
    bone(thigh, [side * 0.12, 0.59, 0.02], [side * 0.17, 0.43, 0.38]);
    bone(shin, [side * 0.17, 0.43, 0.38], [side * 0.2, 0.07, 0.5]);
    const foot = cut(
      root,
      [
        [0, 0],
        [0.23, 0],
        [0.24, 0.025],
        [0.08, 0.07],
        [0.025, 0.065],
      ],
      material,
    );
    foot.rotation.y = -Math.PI / 2;
    foot.position.set(side * 0.2, 0.012, 0.48);
  }
  const notebook = new T.Mesh(
    new T.BoxGeometry(0.25, 0.012, 0.2),
    new T.MeshStandardMaterial({ color: "#d6d2be", roughness: 1 }),
  );
  notebook.position.set(0, 0.61, 0.32);
  notebook.rotation.x = 0.1;
  notebook.name = "observer-notebook";
  root.add(notebook);
  const pencil = strip(
    arms[1].hand,
    new T.MeshBasicMaterial({ color: "#b7ad8e", side: T.DoubleSide }),
    0.009,
  );
  pencil.name = "observer-pencil";
  pencil.scale.y = 0.08;
  pencil.position.set(0.025, 0.089, 0.006);
  pencil.rotation.z = Math.PI + 0.25;
  const anchors = [new T.Object3D(), new T.Object3D(), new T.Object3D()];
  head.add(anchors[0]);
  anchors[0].position.set(0, 0.38, 0);
  arms.forEach((a, i) => {
    a.hand.add(anchors[i + 1]);
    anchors[i + 1].position.set(0, 0, 0);
  });
  const animate = (pose) => {
    body.rotation.x = 0.06 + pose.lean + pose.breath;
    body.rotation.z = -pose.turn * 0.035;
    head.rotation.set(0.16 + pose.nod, pose.turn + pose.shake, 0);
    for (const a of arms) {
      const side = a.side,
        shoulder = [side * 0.22, 0.53, 0.04];
      let target =
        side === 1
          ? [0.05 + pose.stroke * pose.writing, 0.07, 0.35]
          : [-0.16, 0.06, 0.37];
      if (side === 1) {
        target = target.map(
          (v, i) => v + ([0.29, 0.8, 0.5][i] - v) * pose.point,
        );
        target = target.map(
          (v, i) => v + ([0.35, 0.55, 0.23][i] - v) * pose.palm,
        );
      }
      const joints = elbowJoint(shoulder, target, 0.31, 0.29, side);
      bone(a.upper, shoulder, joints.elbow);
      bone(a.lower, joints.elbow, joints.wrist);
      a.hand.position.set(...joints.wrist);
      a.hand.rotation.set(
        pose.point * 1.1 - pose.writing * 0.7,
        0,
        -side * 0.3 + pose.palm * 0.5,
      );
    }
  };
  return { root, body, head, anchors, animate, plan };
}
