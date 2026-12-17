import {
  cross,
  dot,
  projectWorld,
  receiverFrame,
  sub,
  unit,
  unprojectAtHeight,
} from "./vendor/operator-scene/screen-room-lighting.js";

// The edge and ridge of one crumpled sheet, in centimetres relative to its base.
const hem = [
  [-5.3, -2.6, 1.2],
  [-3.8, -4.9, 2.2],
  [-1.2, -5.1, 0],
  [2.8, -4.0, 0.6],
  [5.6, -2.6, 2.8],
  [5.4, 0.6, 1.9],
  [3.7, 3.2, 2.4],
  [-0.8, 3.3, 1.1],
  [-3.6, 2.9, 1.7],
  [-5.6, 0.2, 3.1],
];
const ridges = [
  [-3.7, -1.8, 4.8],
  [-1.7, -3.5, 6.4],
  [-0.9, -2.8, 3.3],
  [2.6, -2.6, 5.5],
  [4.2, -1.1, 4.3],
  [2.7, 0.2, 7.6],
  [2.9, 1.6, 3.8],
  [-0.4, 2.7, 6.0],
  [-1.6, 1.0, 4.0],
  [-3.2, 0.3, 5.9],
];
const fold = [-0.2, -0.7, 4.9];
const light = unit([-0.5, -0.31, 0.8]);
const rgb = [251, 243, 229];

export function chairPaper(contact, camera) {
  if (
    !Array.isArray(contact) ||
    contact.length !== 2 ||
    !contact.every((v) => Number.isFinite(v) && v > 0 && v < 724) ||
    contact[1] <= camera.horizon
  )
    throw Error("Invalid chair paper floor contact");
  const origin = unprojectAtHeight(contact, 0, camera);
  const { right, front } = receiverFrame(camera);
  const at = ([x, y, z]) => [
    origin[0] + 2.5 * (x * right[0] + y * front[0]),
    origin[1] + 2.5 * (x * right[1] + y * front[1]),
    z * 2.5,
  ];
  const triangles = hem
    .flatMap((point, i) => {
      const next = (i + 1) % hem.length;
      return [
        [point, hem[next], ridges[i]],
        [hem[next], ridges[next], ridges[i]],
        [ridges[i], ridges[next], fold],
      ];
    })
    .map((triangle, i) => {
      const local = unit(
        cross(sub(triangle[1], triangle[0]), sub(triangle[2], triangle[0])),
      );
      const direct = Math.max(0, dot(local, light));
      const bounce = [0.01, 0.06, 0.04, 0.12, 0.02][i % 5];
      return {
        points: triangle.map(at),
        color: rgb.map((v) =>
          Math.min(255, Math.round(v * (0.78 + bounce + direct * 0.16))),
        ),
      };
    });
  return { origin, triangles };
}

export function projectChairPaper(paper, camera) {
  const origin = projectWorld(paper.origin, camera);
  const width = 52;
  const scale = width / 272;
  // The visible paper touches the floor here within the transparent photograph.
  return {
    origin,
    width,
    left: origin[0] - 106 * scale,
    top: origin[1] - 137 * scale,
  };
}

export function mountChairPaperPhoto(canvas, layout, src) {
  const photo = document.createElement("img");
  photo.className = "chair-paper-photo";
  photo.alt = "";
  photo.draggable = false;
  photo.decoding = "async";
  for (const key of ["left", "top", "width"])
    photo.style[key] = `${(layout[key] / 724) * 100}%`;
  photo.src = src;
  canvas.after(photo);
  return photo;
}
