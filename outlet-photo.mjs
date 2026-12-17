import { cableDepth, projectCable } from "./cable-geometry.mjs";

export function outletPhotoLayout(geometry) {
  const camera = geometry.table.projection;
  const plate = geometry.cable.outlet;
  const center = projectCable(plate.center, camera);
  const scale = camera.focalLength / cableDepth(plate.center, camera);
  // The reference is 560 × 674 with a 111 × 137 px plate and the socket at 287, 389.
  const x = (plate.width * scale) / 111;
  const y = (plate.height * scale) / 137;
  return {
    left: center[0] - 287 * x,
    top: center[1] - 389 * y,
    width: 560 * x,
    height: 674 * y,
  };
}

export function mountOutletPhoto(canvas, geometry, src) {
  const photo = document.createElement("img");
  photo.className = "outlet-photo";
  photo.alt = "";
  photo.draggable = false;
  photo.decoding = "async";
  for (const [key, value] of Object.entries(outletPhotoLayout(geometry)))
    photo.style[key] = `${(value / 724) * 100}%`;
  photo.src = src;
  canvas.before(photo);
  return photo;
}
