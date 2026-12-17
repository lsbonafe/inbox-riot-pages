import * as T from "./vendor/three/three.module.min.js";
import { MachineMesh } from "./machine-mesh.mjs";

export function controlMachine(plan, palette) {
  const m = new MachineMesh(palette),
    { width: w, depth: d, height: h } = plan;
  m.box("dark", [0, h - 0.025, 0], [w + 0.16, 0.05, d + 0.12]);
  for (const side of [-1, 1])
    for (const end of [-1, 1]) {
      m.cylinder(
        "metal",
        [side * w * 0.38, h * 0.72, end * d * 0.37],
        0.035,
        h * 0.55,
      );
      m.cylinder(
        "brass",
        [side * w * 0.38, h - 0.065, end * d * 0.37],
        0.065,
        0.025,
      );
      m.box(
        "black",
        [side * w * 0.38, h - 0.08, end * d * 0.37],
        [0.075, 0.012, 0.012],
      );
    }
  const shell = m.housing(w, h * 0.56, d);
  shell.position.set(0, 0.08, -d / 2);
  m.box("dark", [0, 0.072, 0], [w * 0.87, 0.035, d * 0.9]);
  // A large winding drum and paired end bearings read as a winch from below.
  m.cylinder("black", [0, 0.035, 0], 0.1, w * 0.72, [0, 0, Math.PI / 2]);
  for (let i = 0; i < 13; i++)
    m.ring("brass", [(i - 6) * w * 0.045, 0.035, 0], 0.104, [
      0,
      Math.PI / 2,
      0,
    ]);
  for (const side of [-1, 1]) {
    m.box("metal", [side * w * 0.4, 0.04, 0], [0.065, 0.22, 0.26]);
    for (let i = 0; i < 7; i++)
      m.box(
        "black",
        [side * w * 0.34, h * 0.39, (i - 3) * d * 0.08],
        [w * 0.12, 0.016, d * 0.035],
      );
  }
  const guides = [];
  for (const outlet of plan.outlets) {
    const x = outlet[0] - plan.center[0],
      z = outlet[2] - plan.center[2];
    m.cylinder("metal", [x, 0.047, z], 0.055, 0.085);
    guides.push(m.ring("brass", [x, 0.006, z], 0.034));
    m.cylinder("black", [x, 0.01, z], 0.025, 0.015);
  }
  m.box("glow", [w * 0.32, 0.054, -d * 0.34], [0.1, 0.012, 0.035]);
  const group = m.finish();
  group.name = "puppet-winch";
  group.userData.guides = guides;
  return group;
}

export function printerMachine(plan, settings) {
  const m = new MachineMesh(settings.palette),
    w = plan.width,
    h = settings.printerHeight,
    d = settings.printerDepth;
  const shell = m.housing(w, h, d - 0.12);
  shell.position.set(0, 0.1, 0.06);
  // Dark inset mouth, a lower lip and two exposed feed rollers.
  m.box("black", [0, 0.12, d - 0.032], [w - 0.22, 0.2, 0.075]);
  m.box("shell", [0, 0.015, d - 0.09], [w - 0.12, 0.045, 0.13]);
  m.box("dark", [0, 0.085, d * 0.5], [w - 0.25, 0.035, d * 0.62]);
  for (const z of [d * 0.3, d * 0.65])
    m.cylinder("metal", [0, 0.045, z], 0.022, w - 0.25, [0, 0, Math.PI / 2]);
  m.box("shell", [-w * 0.16, 0.02, d * 0.48], [0.28, 0.13, d * 0.52]);
  m.box("black", [-w * 0.16, -0.048, d * 0.48], [0.23, 0.012, d * 0.3]);
  m.box("glow", [-w * 0.16, -0.057, d * 0.48], [0.18, 0.008, 0.016]);
  for (const y of [0.06, 0.185])
    m.cylinder("metal", [0, y, d - 0.001], 0.038, w - 0.3, [0, 0, Math.PI / 2]);
  const rollers = Math.max(1, Math.floor((w - 0.36) / 0.14));
  for (let i = 0; i < rollers; i++)
    m.ring("black", [(i - (rollers - 1) / 2) * 0.14, 0.185, d - 0.001], 0.04, [
      0,
      Math.PI / 2,
      0,
    ]);
  m.box("metal", [0, 0.055, 0.02], [w - 0.12, 0.05, 0.09]);
  // Suspensions leave the rear underside through actual guide holes.
  const guides = [];
  for (const [x, y, z] of plan.outlets) {
    m.box("dark", [x, y + 0.065, z + 0.016], [0.1, 0.12, 0.12]);
    guides.push(m.ring("brass", [x, y + 0.004, z], 0.023));
    m.cylinder("black", [x, y + 0.007, z], 0.019, 0.012);
  }
  for (const sign of [-1, 1]) {
    const x = sign * (w / 2 - 0.065);
    // End caps sit outside the shell, avoiding coincident side faces on oblique views.
    m.box("dark", [x, h * 0.5 + 0.1, d * 0.52], [0.15, h * 0.78, d * 0.8]);
    for (let j = 0; j < 7; j++)
      m.box(
        "metal",
        [x, h * 0.5 + 0.1, d * 0.22 + j * d * 0.08],
        [0.162, 0.025, 0.018],
      );
    // Small glowing levitation coils, recessed into the end pods.
    m.cylinder("dark", [x, 0.018, d * 0.67], 0.1, 0.12);
    m.ring("glow", [x, -0.044, d * 0.67], 0.065);
    m.cylinder("metal", [x, -0.045, d * 0.67], 0.034, 0.008);
    for (const z of [0.11, d - 0.12])
      m.cylinder("metal", [sign * (w / 2 - 0.14), h + 0.105, z], 0.019, 0.012);
  }
  m.box("dark", [w / 2 - 0.35, h * 0.72, d - 0.048], [0.22, 0.105, 0.015]);
  for (let i = 0; i < 4; i++)
    m.box(
      "glow",
      [w / 2 - 0.42 + i * 0.045, h * 0.72, d - 0.057],
      [0.018, 0.032, 0.02],
    );
  if (settings.roomHeight) {
    const y = settings.roomHeight - plan.center[1],
      x = -w / 2 + 0.11,
      z = d * 0.22;
    const curve = new T.CatmullRomCurve3([
      new T.Vector3(x, h + 0.12, z),
      new T.Vector3(x - 0.16, (y + h) / 2, z + 0.13),
      new T.Vector3(x, y - 0.04, z),
    ]);
    const cable = new T.Mesh(
      new T.TubeGeometry(curve, 32, 0.014, 6, false),
      m.materials.black,
    );
    cable.name = "printer-umbilical";
    m.group.add(cable);
    m.cylinder("metal", [x, y - 0.025, z], 0.08, 0.05);
  }
  const group = m.finish();
  group.name = "floating-art-printer";
  group.userData.guides = guides;
  return group;
}
