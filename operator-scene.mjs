import {
  chairPaper,
  mountChairPaperPhoto,
  projectChairPaper,
} from "./chair-paper.mjs";
import { FloorReflection } from "./floor-reflection.mjs";
import { mountOutletPhoto } from "./outlet-photo.mjs";
import { createSwingRenderer } from "./vendor/operator-scene/swing-room-gpu.js";
import { createBulbMotion } from "./vendor/operator-scene/bulb-motion.js";
import { createBulbRenderer } from "./vendor/operator-scene/night-room-renderer.js";
import { artworkLayout, lightRig, fixtureAt } from "./scene-layout.mjs";

// The application owns the RAF, writer and sound. This component only owns the scene.
export class OperatorScene {
  constructor({
    stage,
    canvas,
    geometry,
    frames,
    settings,
    theme,
    requestFrame,
    onPaint,
    floorPaperContact = null,
    floorPaperPath = null,
    outletPhotoPath = null,
    connection,
    rendererFactory = createSwingRenderer,
  }) {
    Object.assign(this, {
      stage,
      canvas,
      geometry,
      frames,
      settings,
      theme,
      requestFrame,
      onPaint,
      connection,
      rendererFactory,
    });
    this.floorPaper = floorPaperContact
      ? chairPaper(floorPaperContact, geometry.table.projection)
      : null;
    this.paperPhoto =
      this.floorPaper && floorPaperPath
        ? mountChairPaperPhoto(
            canvas,
            projectChairPaper(this.floorPaper, geometry.table.projection),
            floorPaperPath,
          )
        : null;
    this.floorReflection = settings.finish?.enabled
      ? new FloorReflection(canvas, geometry)
      : null;
    this.outletPhoto = outletPhotoPath
      ? mountOutletPhoto(canvas, geometry, outletPhotoPath)
      : null;
    // The optional writer perspective still projects the parked ceiling fixture.
    this.parkedFixture = createBulbMotion({ reduced: true }).snapshot();
    stage.dataset.finish = String(Boolean(settings.finish?.enabled));
    this.darkness = theme === "dark" ? 1 : 0;
    this.visible = false;
    this.dirty = true;
    this.lampOn = true;
    this.status = "loading";
    this.generation = 0;
    this.layoutKey = "";
    this.last = null;
    this.restores = 0;
    this.onLoss = (event) => {
      event.preventDefault();
      this.generation++;
      this.abort?.abort();
      this.renderer?.dispose();
      this.renderer = null;
      this.status = "lost";
      this.last = null;
      this.updateSurfaces();
    };
    this.onRestore = () => {
      this.restores++;
      void this.initialize();
    };
    stage.addEventListener("webglcontextlost", this.onLoss);
    stage.addEventListener("webglcontextrestored", this.onRestore);
    this.updateSurfaces();
  }
  async initialize() {
    const generation = ++this.generation;
    this.abort?.abort();
    this.abort = new AbortController();
    const started = performance.now();
    let pendingRenderer;
    try {
      const renderer = (pendingRenderer = await this.rendererFactory(
        this.stage,
        this.canvas,
        this.geometry,
        {
          signal: this.abort.signal,
          resolutionScale: this.settings.resolutionScale,
          maxPixels: this.settings.maxRenderPixels,
          connection: () => this.connection,
          finish: this.settings.finish,
        },
      ));
      if (this.disposed || generation !== this.generation) {
        renderer.dispose();
        return;
      }
      for (const frame of this.frames) renderer.prepare(frame);
      this.renderer?.dispose();
      this.renderer = renderer;
      this.fallbackArt = null;
      this.status = "ready";
      this.layoutKey = "";
      this.error = null;
      this.readyMs = performance.now() - started;
      this.last = null;
      this.dirty = true;
      this.updateSurfaces();
      this.requestFrame();
    } catch (error) {
      pendingRenderer?.dispose();
      if (
        this.disposed ||
        generation !== this.generation ||
        error.name === "AbortError"
      )
        return;
      this.renderer?.dispose();
      this.renderer = null;
      this.status = "fallback";
      this.error = error.message;
      this.dirty = true;
      this.updateSurfaces();
      this.requestFrame();
    }
  }
  setFrames(frames) {
    this.frames = frames;
    this.renderer?.setFrames(frames);
    this.invalidate();
  }
  setFrame(frame) {
    if (frame !== this.frame) {
      this.frame = frame;
      this.invalidate();
    }
  }
  setConnection(value) {
    if (
      this.connection?.revision === value.revision &&
      this.connection?.connected === value.connected
    )
      return;
    this.connection = value;
    this.invalidate();
  }
  invalidate() {
    this.dirty = true;
    this.requestFrame();
  }
  setVisible(visible) {
    if (visible === this.visible) return;
    this.visible = visible;
    this.last = null;
    this.updateSurfaces();
    if (visible) this.invalidate();
  }
  setTheme(theme) {
    if (theme === this.theme) return;
    this.theme = theme;
    this.darkness = theme === "dark" ? 1 : 0;
    this.invalidate();
  }
  updateSurfaces() {
    const ready = !this.disposed && this.visible && this.status === "ready";
    this.stage.hidden = !ready;
    this.canvas.dataset.scene = this.disposed ? "disposed" : this.status;
    if (this.paperPhoto)
      this.paperPhoto.hidden = !this.visible || this.disposed;
    if (this.outletPhoto)
      this.outletPhoto.hidden = !this.visible || this.disposed;
    document.documentElement.classList.toggle("operator-room", ready);
    if (this.status === "fallback")
      this.canvas.title =
        "Dynamic lighting unavailable; showing the original still artwork.";
    else this.canvas.removeAttribute("title");
  }
  get needsTick() {
    if (
      this.disposed ||
      !this.visible ||
      !["ready", "fallback"].includes(this.status)
    )
      return false;
    return this.dirty;
  }
  measure() {
    if (!this.visible || !this.renderer) return false;
    const layout = artworkLayout(
      this.canvas.getBoundingClientRect(),
      innerWidth,
      innerHeight,
    );
    if (!layout) return false;
    const key = [
      layout.width,
      layout.height,
      layout.left,
      layout.top,
      layout.size,
    ]
      .map((n) => Math.round(n * 100) / 100)
      .join(":");
    if (key === this.layoutKey) return false;
    const started = performance.now();
    this.layout = layout;
    this.rig = lightRig(layout, this.geometry);
    this.fixtureState = fixtureAt(layout, this.rig, this.parkedFixture);
    this.renderer.resize(layout);
    this.layoutKey = key;
    this.dirty = true;
    this.resizeMs = performance.now() - started;
    return true;
  }
  tick(now) {
    if (!this.visible || this.disposed || !this.frame) {
      this.last = null;
      return;
    }
    if (this.status === "fallback") {
      if (!this.dirty) return;
      this.fallbackArt ??= createBulbRenderer(null, this.canvas, this.geometry);
      this.fallbackArt.drawArtwork(this.frame, 0, {
        computerPowered: this.connection?.connected ?? true,
        connection: this.connection,
      });
      this.floorReflection?.paint(this.frame.image);
      this.painted = {
        pose: this.frame.pose,
        index: this.frame.index,
        darkness: this.darkness,
      };
      this.onPaint(this.frame);
      this.dirty = false;
      return;
    }
    if (this.status !== "ready") return;
    try {
      this.measure();
      if (!this.layout) return;
      if (!this.dirty) return;
      this.last = now;
      const start = performance.now();
      this.renderer.draw(this.frame, {
        position: this.fixtureState.light,
        darkness: 0,
        nightFinish: this.theme === "dark",
        on: this.lampOn,
        connection: this.connection,
      });
      this.floorReflection?.paint(this.frame.image);
      this.drawMs = performance.now() - start;
      this.painted = {
        pose: this.frame.pose,
        index: this.frame.index,
        darkness: this.darkness,
      };
      this.onPaint(this.frame);
      this.dirty = false;
    } catch (error) {
      this.renderer?.dispose();
      this.renderer = null;
      this.status = "fallback";
      this.error = error.message;
      this.dirty = true;
      this.updateSurfaces();
      this.requestFrame();
    }
  }
  get diagnostics() {
    return {
      status: this.status,
      error: this.error || null,
      visible: this.visible,
      theme: this.theme,
      darkness: this.darkness,
      fixture: this.fixtureState,
      layout: this.layout,
      lampOn: this.lampOn,
      computerPowered: this.connection?.connected ?? true,
      frame: this.frame
        ? { pose: this.frame.pose, index: this.frame.index }
        : null,
      painted: this.painted,
      gpu: this.renderer?.diagnostics,
      readyMs: this.readyMs,
      resizeMs: this.resizeMs,
      drawMs: this.drawMs,
      restores: this.restores,
      disposed: !!this.disposed,
    };
  }
  sleep() {
    this.last = null;
  }
  pixelAt(x, y) {
    return this.renderer?.pixelAt(x, y);
  }
  getError() {
    return this.renderer?.getError();
  }
  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    this.generation++;
    this.abort?.abort();
    this.renderer?.dispose();
    this.renderer = null;
    this.stage.removeEventListener("webglcontextlost", this.onLoss);
    this.stage.removeEventListener("webglcontextrestored", this.onRestore);
    this.frames = [];
    this.frame = null;
    this.fallbackArt = null;
    this.floorReflection?.dispose();
    this.paperPhoto?.remove();
    this.outletPhoto?.remove();
    this.updateSurfaces();
  }
}
