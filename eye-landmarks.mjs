/** Eyelid contours from MediaPipe FaceLandmarker.FACE_LANDMARKS_*_EYE. */
export const EYE_CONTOURS = [
  [33, 7, 163, 144, 145, 153, 154, 155, 133, 173, 157, 158, 159, 160, 161, 246],
  [
    263, 249, 390, 373, 374, 380, 381, 382, 362, 398, 384, 385, 386, 387, 388,
    466,
  ],
];
/** @typedef {{x:number,y:number,z?:number}} Landmark */
/** @param {Landmark[][]} faces @param {number} limit */
export function eyePolygons(faces, limit = 4) {
  if (!Number.isInteger(limit) || limit < 1 || limit > 4)
    throw Error("Invalid face limit");
  return faces.slice(0, limit).flatMap((face) =>
    EYE_CONTOURS.map((indices) => {
      const points = indices.map((i) => face[i]);
      if (
        points.some(
          (p) =>
            !p ||
            ![p.x, p.y].every(Number.isFinite) ||
            p.x < 0 ||
            p.x > 1 ||
            p.y < 0 ||
            p.y > 1,
        )
      )
        return [];
      const area =
        Math.abs(
          points.reduce((sum, p, i) => {
            const q = points[(i + 1) % points.length];
            return sum + p.x * q.y - q.x * p.y;
          }, 0),
        ) / 2;
      const width = Math.hypot(
        points[0].x - points[8].x,
        points[0].y - points[8].y,
      );
      // Closed lids should stay closed; reject collapsed/implausible detections.
      return width > 0.008 &&
        width < 0.35 &&
        area > width * width * 0.045 &&
        area < width * width * 0.7
        ? points.map((p) => [p.x, p.y])
        : [];
    }).filter((p) => p.length),
  );
}
