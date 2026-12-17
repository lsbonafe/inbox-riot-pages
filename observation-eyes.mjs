import { eyePolygons } from "./eye-landmarks.mjs";
import { validateEyes } from "./eye-settings.mjs";

// Only the observation wall owns this filter. No camera acquisition, frame loop or storage.
export class ObservationEyes {
  constructor(settings, wake) {
    this.settings = validateEyes(settings);
    this.wake = wake;
    this.canvas = document.createElement("canvas");
    this.context = this.canvas.getContext("2d", { alpha: false });
    this.status = "idle";
    this.polygons = [];
    this.count = 0;
    this.received = -Infinity;
    this.last = -Infinity;
    this.frames = 0;
  }
  start() {
    if (
      this.worker ||
      this.disposed ||
      this.status === "unavailable" ||
      !this.settings.enabled
    )
      return;
    this.status = "loading";
    try {
      this.worker = new Worker(
        new URL("./observation-eyes-worker.js", import.meta.url),
      );
      this.worker.onmessage = ({ data }) => {
        if (this.disposed) {
          data.bitmap?.close();
          return;
        }
        if (data.type === "ready") this.status = "ready";
        else if (data.type === "landmarks") {
          this.busy = false;
          this.paintResult(data);
        } else if (data.type === "failure") this.fail();
        this.wake();
      };
      this.worker.onerror = () => this.fail();
      this.worker.postMessage({
        type: "init",
        maxFaces: this.settings.maxFaces,
      });
    } catch {
      this.fail();
    }
  }
  fail() {
    if (this.disposed) return;
    this.worker?.terminate();
    this.worker = null;
    this.busy = false;
    this.polygons = [];
    this.count = 0;
    this.status = "unavailable";
    this.wake();
  }
  tick(video, now) {
    if (this.disposed || video.readyState < 2 || !video.videoWidth)
      return false;
    if (this.status === "idle") this.started = now;
    this.start();
    if (
      (this.status === "loading" && now - this.started > 20000) ||
      (this.busy && now - this.last > 2000)
    )
      this.fail();
    if (now - (this.painted || -Infinity) < 1000 / 30) return false;
    this.painted = now;
    const scale = Math.min(
        1,
        this.settings.maxWidth / Math.max(video.videoWidth, video.videoHeight),
      ),
      width = Math.round(video.videoWidth * scale),
      height = Math.round(video.videoHeight * scale);
    if (this.canvas.width !== width || this.canvas.height !== height) {
      this.canvas.width = width;
      this.canvas.height = height;
    }
    if (
      this.status === "ready" &&
      !this.busy &&
      now - this.last >= 1000 / this.settings.fps
    ) {
      this.busy = true;
      this.last = now;
      createImageBitmap(video, { resizeWidth: width, resizeHeight: height })
        .then((bitmap) => {
          if (this.disposed || !this.worker) {
            bitmap.close();
            return;
          }
          this.worker.postMessage({ type: "frame", bitmap, time: now }, [
            bitmap,
          ]);
        })
        .catch(() => this.fail());
    }
    // A result is composited only onto the exact analyzed frame, never newer video.
    if (
      now - this.received > this.settings.staleMs ||
      this.status !== "ready"
    ) {
      this.polygons = [];
      this.count = 0;
      this.context.drawImage(video, 0, 0, width, height);
      this.dirty = true;
    }
    const dirty = !!this.dirty;
    this.dirty = false;
    return dirty;
  }
  paintResult(data) {
    const bitmap = data.bitmap;
    if (!bitmap) return;
    try {
      if (performance.now() - data.time > this.settings.staleMs) return;
      const width = this.canvas.width,
        height = this.canvas.height;
      this.polygons = eyePolygons(data.faces, this.settings.maxFaces);
      this.count = data.faces.length;
      this.received = data.time;
      this.frames++;
      this.context.drawImage(bitmap, 0, 0, width, height);
      this.context.fillStyle = "#f3f6ed";
      for (const polygon of this.polygons) {
        this.context.beginPath();
        polygon.forEach(([x, y], i) =>
          this.context[i ? "lineTo" : "moveTo"](x * width, y * height),
        );
        this.context.closePath();
        this.context.fill();
      }
      this.dirty = true;
    } finally {
      bitmap.close();
    }
  }

  get diagnostics() {
    return {
      status: this.status,
      faces: this.count,
      eyes: this.polygons.length,
      inFlight: !!this.busy,
      frames: this.frames,
      maxFaces: this.settings.maxFaces,
      pixels: this.canvas.width * this.canvas.height,
    };
  }
  dispose() {
    this.disposed = true;
    this.worker?.terminate();
    this.worker = null;
    this.polygons = [];
    this.count = 0;
    this.status = "stopped";
    this.canvas.width = this.canvas.height = 1;
  }
}
