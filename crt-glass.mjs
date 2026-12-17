function traceGlass(ctx, aperture) {
  ctx.beginPath();
  aperture.forEach((p, i) => (i ? ctx.lineTo(...p) : ctx.moveTo(...p)));
  ctx.closePath();
}

function paintUnlitGlass(ctx, geometry, image, darkness, size) {
  const aperture = geometry.notebook.aperture;
  const [left, top, right, bottom] = geometry.screenSearch;
  ctx.save();
  traceGlass(ctx, aperture);
  ctx.clip();
  // Keep the original reflections, edge shading, and photo grain under the tint.
  if (darkness > 0) ctx.drawImage(image, 0, 0, size, size);
  ctx.translate(left, top);
  ctx.scale(right - left, bottom - top);
  const tint = ctx.createRadialGradient(0.59, 0.47, 0, 0.51, 0.5, 0.68);
  tint.addColorStop(0, "rgba(103, 124, 120, 0.76)");
  tint.addColorStop(0.66, "rgba(87, 107, 104, 0.73)");
  tint.addColorStop(1, "rgba(50, 64, 64, 0.77)");
  ctx.fillStyle = tint;
  ctx.fillRect(0, 0, 1, 1);
  if (darkness > 0) {
    ctx.fillStyle = `rgba(8, 12, 12, ${darkness * 0.64})`;
    ctx.fillRect(0, 0, 1, 1);
  }
  ctx.restore();
}

function softLight(ctx, x, y, width, height, angle, strength) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.scale(width, height);
  const light = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
  light.addColorStop(0, `rgba(218, 241, 227, ${strength})`);
  light.addColorStop(0.48, `rgba(218, 241, 227, ${strength * 0.46})`);
  light.addColorStop(1, "rgba(218, 241, 227, 0)");
  ctx.fillStyle = light;
  ctx.fillRect(-1, -1, 2, 2);
  ctx.restore();
}

export function paintCrt(ctx, geometry, image, { powered, darkness, size }) {
  if (!powered) return paintUnlitGlass(ctx, geometry, image, darkness, size);

  const [left, top, right, bottom] = geometry.screenSearch;
  const width = right - left;
  const height = bottom - top;
  const [keyX, keyY] = geometry.keyboardContact;
  ctx.save();
  // The photographic cutouts receive light on their existing pixels only.
  ctx.globalCompositeOperation = "source-atop";
  softLight(
    ctx,
    left + 2,
    top + height * 0.62,
    width * 0.76,
    height * 0.63,
    0.12,
    0.14 + darkness * 0.05,
  );
  softLight(
    ctx,
    keyX + width * 0.62,
    keyY - height * 0.18,
    width * 2.44,
    height * 0.54,
    -0.28,
    0.14 + darkness * 0.08,
  );
  ctx.restore();
}
