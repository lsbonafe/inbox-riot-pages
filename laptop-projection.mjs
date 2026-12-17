// Project all four corners, rather than approximating the glass with a shear.
export function homography(from, to) {
  const rows = [];
  from.forEach(([x, y], i) => {
    const [u, v] = to[i];
    rows.push(
      [x, y, 1, 0, 0, 0, -u * x, -u * y, u],
      [0, 0, 0, x, y, 1, -v * x, -v * y, v],
    );
  });
  for (let c = 0; c < 8; c++) {
    let pivot = c;
    for (let r = c + 1; r < 8; r++)
      if (Math.abs(rows[r][c]) > Math.abs(rows[pivot][c])) pivot = r;
    [rows[c], rows[pivot]] = [rows[pivot], rows[c]];
    if (Math.abs(rows[c][c]) < 1e-10) throw Error("Degenerate laptop screen");
    const divisor = rows[c][c];
    rows[c] = rows[c].map((v) => v / divisor);
    for (let r = 0; r < 8; r++)
      if (r !== c) {
        const n = rows[r][c];
        rows[r] = rows[r].map((v, k) => v - n * rows[c][k]);
      }
  }
  return [...rows.map((row) => row[8]), 1];
}
export function projectPoint(matrix, [x, y]) {
  const d = matrix[6] * x + matrix[7] * y + matrix[8];
  return [
    (matrix[0] * x + matrix[1] * y + matrix[2]) / d,
    (matrix[3] * x + matrix[4] * y + matrix[5]) / d,
  ];
}
export function cssProjection(h) {
  return `matrix3d(${[h[0], h[3], 0, h[6], h[1], h[4], 0, h[7], 0, 0, 1, 0, h[2], h[5], 0, h[8]].join(",")})`;
}
export function screenCorners(
  pose,
  width,
  height,
  inset = pose.screen.curved ? 0 : 0.018,
) {
  const quad = pose.screen.quad;
  const map = homography(
    [
      [0, 0],
      [1, 0],
      [1, 1],
      [0, 1],
    ],
    quad,
  );
  return [
    [inset, inset],
    [1 - inset, inset],
    [1 - inset, 1 - inset],
    [inset, 1 - inset],
  ].map((p) => {
    const [x, y] = projectPoint(map, p);
    return [(x * width) / 724, (y * height) / 724];
  });
}

export function projectedAperture(screen, corners) {
  const inverse = homography(screen.quad, corners);
  const points = screen.polygon.map((p) =>
    projectPoint(inverse, p)
      .map((value) => value.toFixed(3) + "px")
      .join(" "),
  );
  return `polygon(${points.join(", ")})`;
}
