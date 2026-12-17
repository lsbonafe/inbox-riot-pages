// A single local board texture carries fine traces; raised parts stay real geometry.
export function ceilingTexture(size, width, depth, modules) {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const c = canvas.getContext("2d"),
    sx = size / width,
    sz = size / depth;
  c.fillStyle = "#090d0e";
  c.fillRect(0, 0, size, size);
  // Traces belong to the module feeds, not an unrelated graph-paper grid.
  c.strokeStyle = "#243331";
  c.lineWidth = 3;
  for (const fraction of [0.25, 0.75]) {
    c.beginPath();
    c.moveTo(size * fraction, 0);
    c.lineTo(size * fraction, size);
    c.stroke();
    c.beginPath();
    c.moveTo(0, size * fraction);
    c.lineTo(size, size * fraction);
    c.stroke();
  }
  for (const [i, m] of modules.entries()) {
    const x = (m.x + width / 2) * sx,
      y = (m.z + depth / 2) * sz;
    const w = m.width * sx,
      h = m.depth * sz;
    c.strokeStyle = "#4b5146";
    c.lineWidth = 1.1;
    for (let k = 0; k < 9; k++)
      for (const sign of [-1, 1]) {
        const offset = ((k - 4) * w) / 18;
        c.beginPath();
        c.moveTo(x + offset, y);
        c.lineTo(x + offset, y + sign * h * 0.45);
        c.lineTo(x + offset + w * 0.12, y + sign * h * 0.58);
        c.lineTo(x + offset + w * 0.12, y + sign * h * 0.6);
        c.stroke();
        c.fillStyle = "#7a7655";
        c.fillRect(x + offset + w * 0.12 - 1, y + sign * h * 0.6 - 1, 2, 2);
      }
    c.fillStyle = "#78837b";
    c.font = `${Math.max(7, size / 180)}px monospace`;
    c.fillText(
      m.hero
        ? "PROCESSING / 00"
        : `${["COMPUTE", "MEMORY", "POWER"][m.kind]} / ${String(i + 1).padStart(2, "0")}`,
      x - w * 0.46,
      y - h * 0.53,
    );
    c.fillStyle = "#374645";
    for (let k = 0; k < 7; k++)
      c.fillRect(x - w * 0.46 + k * 3, y + h * 0.55, 1.5, 5 + (k % 3) * 2);
  }
  c.strokeStyle = "#727568";
  c.lineWidth = 2;
  c.strokeRect(12, 12, size - 24, size - 24);
  return canvas;
}
