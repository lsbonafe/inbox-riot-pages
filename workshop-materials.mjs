import { sharedSurface } from "./writer-surface.mjs";
import * as T from "./vendor/three/three.module.min.js";
import { finishMaterial } from "./writer-finish.mjs";

// Local contact shading supplements the shared finish without changing its colour.
function floorOcclusion(plan, settings, contacts) {
  const size = settings.textureSize,
    canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, size, size);
  const sx = size / plan.depth,
    sy = size / plan.width;
  for (const [x, z, r] of contacts) {
    ctx.save();
    ctx.translate((x + plan.depth / 2) * sx, (z + plan.width / 2) * sy);
    ctx.scale(r * sx, r * sy);
    const g = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
    g.addColorStop(0, `rgba(0,0,0,${0.12 + settings.wear * 0.4})`);
    g.addColorStop(1, "#ffffff");
    ctx.fillStyle = g;
    ctx.fillRect(-1, -1, 2, 2);
    ctx.restore();
  }
  const texture = new T.CanvasTexture(canvas);
  texture.channel = 1;
  return texture;
}

export function workshopMaterials(plan, settings, contacts, finish, axes) {
  const floorContacts = [
    ...contacts,
    ...plan.waste.map((p) => [
      p.position[0],
      p.position[2],
      Math.max(p.size[0], p.size[2]) * 0.85,
    ]),
  ];
  const floor = finishMaterial(finish, true, axes);
  floor.aoMap = floorOcclusion(plan, settings, floorContacts);
  return {
    wall: finishMaterial(finish, false, axes),
    floor,
    steel: new T.MeshStandardMaterial({
      color: "#8d918c",
      roughness: 0.72,
      metalness: 0.32,
    }),
    dark: new T.MeshStandardMaterial({
      color: "#242a28",
      roughness: 0.78,
      metalness: 0.25,
    }),
    plinth: sharedSurface(
      new T.MeshStandardMaterial({
        color: finish.trimColor,
        roughness: 0.95,
      }),
      finish,
      3,
      axes,
    ),
    bolt: new T.MeshStandardMaterial({
      color: "#696e69",
      metalness: 0.55,
      roughness: 0.48,
    }),
    light: new T.MeshBasicMaterial({ color: "#fff9e8" }),
  };
}
