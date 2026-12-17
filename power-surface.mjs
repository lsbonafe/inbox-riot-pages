import { drawCable } from "./cable-art.mjs";

/** One bounded foreground canvas; the application still owns the only frame loop. */
export class PowerSurface {
  constructor(geometry, maxPixels) {
    this.geometry = geometry;
    this.maxPixels = maxPixels;
    this.host = document.createElement("div");
    this.host.className = "power-surface";
    this.host.hidden = true;
    this.canvas = document.createElement("canvas");
    this.canvas.setAttribute("aria-hidden", "true");
    this.context = this.canvas.getContext("2d");
    this.host.append(this.canvas);
    document.body.append(this.host);
  }
  setVisible(value) {
    this.host.hidden = !value;
    if (!value) this.key = null;
  }
  paint(connection, rect) {
    if (this.host.hidden || !rect.width) return;
    const width = innerWidth,
      height = innerHeight,
      key = [
        connection.revision,
        connection.connected,
        rect.left,
        rect.top,
        rect.width,
        rect.height,
        width,
        height,
        devicePixelRatio,
      ].join(":");
    if (key === this.key) return;
    this.key = key;
    const scale = Math.min(
        devicePixelRatio || 1,
        Math.sqrt(this.maxPixels / (width * height)),
      ),
      w = Math.max(1, Math.floor(width * scale)),
      h = Math.max(1, Math.floor(height * scale)),
      ctx = this.context;
    if (this.canvas.width !== w || this.canvas.height !== h) {
      this.canvas.width = w;
      this.canvas.height = h;
    }
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, w, h);
    ctx.setTransform(w / width, 0, 0, h / height, 0, 0);
    ctx.translate(rect.left, rect.top);
    ctx.scale(rect.width / 724, rect.height / 724);
    drawCable(ctx, this.geometry, connection.points, connection.connected);
  }
  dispose() {
    this.host.remove();
    this.canvas.width = this.canvas.height = 0;
    this.context = null;
  }
}
