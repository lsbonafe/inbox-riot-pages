import { cameraFeed, cameraErrors } from "./camera-feed.mjs";
import { Lifetime } from "./lifetime.mjs";
import { clampLook, lookAt, sightline } from "./writer-gaze.mjs";

import { t } from "./i18n.mjs";
import {
  compareWriterSettings,
  validateWriterSettings,
} from "./writer-settings.mjs";

export async function mountWriterView(options) {
  const settings = compareWriterSettings(
    validateWriterSettings(options.settings),
    location.href,
  );
  const styles = document.createElement("link");
  styles.rel = "stylesheet";
  styles.href = new URL("./styles/writer-view.css", import.meta.url);
  await new Promise((resolve, reject) => {
    styles.onload = resolve;
    styles.onerror = () => {
      styles.remove();
      reject(Error("Could not load the writer view stylesheet."));
    };
    document.head.append(styles);
  });

  const template = document.querySelector("#writer-view-entry");
  const elements = template.content.cloneNode(true);
  const entry = elements.querySelector(".writer-entrance");
  const hitShape = elements.querySelector("#writer-hit").ownerSVGElement;
  entry.setAttribute("aria-label", t(entry.dataset.i18nAria));
  template.before(elements);
  return new WriterView({ ...options, settings, entry, hitShape, styles });
}

// A coarse alpha silhouette makes the whole paper figure clickable without
// taking pointer events from the transparent space around it.
function actorOutline(image) {
  const side = 96,
    raster = document.createElement("canvas");
  raster.width = raster.height = side;
  const ctx = raster.getContext("2d");
  ctx.drawImage(image, 0, 0, side, side);
  const pixels = ctx.getImageData(0, 0, side, side).data;
  const segments = [];
  for (let row = 0; row < side; row++) {
    let start = -1;
    for (let x = 0; x <= side; x++) {
      const solid = x < side && pixels[(row * side + x) * 4 + 3] > 64;
      if (solid && start < 0) start = x;
      if (!solid && start >= 0) {
        segments.push(`M${start} ${row}h${x - start}v1H${start}Z`);
        start = -1;
      }
    }
  }
  return segments.join("");
}

class WriterView {
  constructor({
    entry,
    hitShape,
    styles,
    surface,
    wake,
    laptop,
    reduced,
    settings,
    geometry,
    snapshot,
    article,
    crack,
  }) {
    Object.assign(this, {
      entry,
      hitShape,
      styles,
      surface,
      wake,
      laptop,
      reduced,
      settings,
      geometry,
      snapshot,
      article,
      crack,
    });
    this.outlines = new WeakMap();
    this.life = new Lifetime();
    const listen = this.life.listen.bind(this.life);
    this.dialog = document.createElement("dialog");
    this.dialog.className = "writer-view";
    this.dialog.innerHTML = `<div class="pov-stage"><div class="pov-look"></div><div class="pov-laptop"></div></div><div class="pov-right"><video muted playsinline hidden></video></div><div class="pov-status" role="status"></div><p class="pov-hint"></p><button type="button" class="pov-close">×</button>`;
    document.body.append(this.dialog);
    this.stage = this.dialog.querySelector(".pov-stage");
    this.laptopPane = this.dialog.querySelector(".pov-laptop");
    this.hint = this.dialog.querySelector(".pov-hint");
    this.status = this.dialog.querySelector(".pov-status");
    this.feed = cameraFeed(this.dialog.querySelector(".pov-right > video"));
    this.closeButton = this.dialog.querySelector(".pov-close");
    listen(entry, "click", (event) => {
      this.keyboardEntry = event.detail === 0;
      this.enter();
    });
    listen(document, "keydown", (event) => {
      if (event.key === "Tab") delete this.entry.dataset.returned;
    });
    listen(this.closeButton, "click", () => this.close());
    listen(this.dialog, "cancel", (e) => {
      e.preventDefault();
      this.close();
    });
    listen(this.dialog, "pointerdown", (e) => {
      if (
        e.pointerType === "mouse" ||
        e.target.closest("button, a, .pov-laptop")
      )
        return;
      const reading = !!e.target.closest(".pov-topic");
      this.touch = { id: e.pointerId, x: e.clientX, y: e.clientY, reading };
      if (!reading) this.dialog.setPointerCapture(e.pointerId);
    });
    listen(this.dialog, "pointermove", (e) => {
      if (e.target.closest("button, a, .pov-laptop")) return;
      const w = this.dialog.clientWidth,
        h = this.dialog.clientHeight;
      if (e.pointerType === "mouse") {
        this.aim((e.clientX / w - 0.5) * 2, 1 - (2 * e.clientY) / h);
      } else if (this.touch?.id === e.pointerId) {
        if (this.touch.reading) {
          const dx = e.clientX - this.touch.x,
            dy = e.clientY - this.touch.y;
          // Vertical gestures scroll the article; horizontal gestures turn the head.
          if (Math.abs(dx) < 10 || Math.abs(dx) < Math.abs(dy)) return;
          this.touch.reading = false;
          this.dialog.setPointerCapture(e.pointerId);
        }
        this.aim(
          this.tx + ((e.clientX - this.touch.x) * 3) / w,
          this.ty + ((this.touch.y - e.clientY) * 4) / h,
        );
        this.touch.x = e.clientX;
        this.touch.y = e.clientY;
      }
    });
    listen(this.dialog, "lostpointercapture", (e) => {
      if (e.target === this.dialog) this.touch = null;
    });
    listen(this.dialog, "pointercancel", () => {
      this.touch = null;
    });
    listen(this.dialog, "pointerup", () => {
      this.touch = null;
    });
    listen(this.dialog, "keydown", (e) => {
      const step = {
        ArrowLeft: [-0.3, 0],
        ArrowRight: [0.3, 0],
        ArrowUp: [0, 0.35],
        ArrowDown: [0, -0.35],
      }[e.key];
      if (step) {
        e.preventDefault();
        this.aim(this.tx + step[0], this.ty + step[1]);
      }
    });
    listen(document, "visibilitychange", () => {
      if (document.hidden) this.close();
    });
    listen(window, "pagehide", () => this.close());
    listen(window, "popstate", () => this.close());
  }
  setActor(image) {
    if (this.actor === image) return;
    this.actor = image;
    let outline = this.outlines.get(image);
    if (!outline) {
      outline = actorOutline(image);
      this.outlines.set(image, outline);
    }
    this.hitShape.querySelector("path").setAttribute("d", outline);
  }
  async enter() {
    if (this.dialog.open) return;
    const element = this.article();
    if (!element) return;
    const article = {
      element,
      bounds: element.getBoundingClientRect(),
      surface: this.surface.getBoundingClientRect(),
      sourceSize: this.surface.width,
    };
    this.dialog.setAttribute("aria-label", t("Through the writer’s eyes"));
    this.closeButton.setAttribute("aria-label", t("Return to reading"));
    this.hint.textContent = t(
      matchMedia("(pointer: coarse)").matches
        ? "Swipe to look around"
        : "Look around · move, swipe or use the arrow keys",
    );
    this.hint.hidden = false;
    this.x = this.tx = 0;
    this.y = this.ty = 0;
    this.previous = 0;
    this.atGlass = null;
    this.attempted = false;
    this.touch = null;
    this.home = document.createComment("laptop screen position");
    this.laptop.before(this.home);
    this.laptopPane.append(this.laptop);
    this.dialog.showModal();
    this.effectUnavailable = false;
    this.status.textContent = t("Loading…");
    const generation = (this.generation = (this.generation || 0) + 1);
    try {
      const { WriterRoom } = await import("./writer-room.mjs");
      if (!this.dialog.open || generation !== this.generation) return;
      const room = new WriterRoom(
        this.stage,
        this.laptopPane,
        this.feedVideo(),
        this.geometry,
        this.settings,
        this.wake,
        {
          paper: getComputedStyle(document.documentElement)
            .getPropertyValue("--paper")
            .trim(),
          ink: getComputedStyle(document.documentElement)
            .getPropertyValue("--ink")
            .trim(),
        },
      );
      this.room = room;
      room.addTopic(article);
      await room.load(this.snapshot(), this.actor, this.crack);
      if (!this.dialog.open || generation !== this.generation) {
        room.dispose();
        return;
      }
      this.status.textContent = "";
      this.draw();
      this.wake();
    } catch (error) {
      this.status.textContent = "Room unavailable: " + error.message;
    }
    this.closeButton.focus({ preventScroll: true });
  }
  feedVideo() {
    return this.dialog.querySelector(".pov-right > video");
  }
  aim(x, y) {
    this.tx = clampLook(x);
    this.ty = clampLook(y);
    this.wake();
  }
  draw(now = this.previous) {
    const { yaw, pitch } = lookAt(this.x, this.y, this.settings.neck);
    this.dialog.dataset.facing = sightline(yaw, pitch);
    this.lastReduced = this.reduced();
    this.room?.draw(yaw, pitch, now, this.lastReduced);
  }
  get needsTick() {
    return (
      this.dialog.open &&
      this.room &&
      (this.x !== this.tx ||
        this.y !== this.ty ||
        this.atGlass !== null ||
        (!this.room.lost &&
          (this.room.ceiling?.animate || this.room.observers?.animate)) ||
        this.lastReduced !== this.reduced() ||
        !this.feedVideo().hidden)
    );
  }
  tick(now) {
    if (!this.dialog.open || !this.room) return;
    this.room.update(this.snapshot());
    const dt = this.previous ? Math.min(64, now - this.previous) : 16;
    this.previous = now;
    const mix = this.reduced() ? 1 : 1 - Math.exp(-dt / 65);
    const approach = (v, end) =>
      Math.abs(end - v) < 0.003 ? end : v + (end - v) * mix;
    this.x = approach(this.x, this.tx);
    this.y = approach(this.y, this.ty);
    this.draw(now);
    if (this.room.eyes.status === "unavailable" && !this.effectUnavailable) {
      this.effectUnavailable = true;
      this.hint.textContent = t("Eye effect unavailable on this device.");
      this.hint.hidden = false;
    }
    if (
      this.attempted ||
      Math.abs(this.tx - this.x) > 0.02 ||
      Math.abs(this.ty - this.y) > 0.02 ||
      this.dialog.dataset.facing !== "right"
    ) {
      this.atGlass = null;
      return;
    }
    this.atGlass ??= now;
    if (now - this.atGlass >= this.settings.gazeDwellMs) void this.reveal();
  }
  async reveal() {
    if (!this.dialog.open || document.hidden) return;
    this.atGlass = null;
    this.attempted = true;
    this.hint.hidden = true;
    this.status.textContent = t("Waiting for camera permission…");
    const result = await this.feed.start(
      () => this.dialog.open && !document.hidden,
    );
    if (result === "cancelled") return;
    this.status.replaceChildren();
    if (result === "live") {
      this.wake();
      return;
    }
    const retry = document.createElement("button");
    retry.className = "pov-retry";
    retry.type = "button";
    retry.textContent = t("Enable camera");
    retry.onclick = () => {
      this.aim(90 / this.settings.neck.yaw, 0);
      void this.reveal();
    };
    this.status.append(document.createTextNode(t(cameraErrors[result])), retry);
  }
  close() {
    if (!this.dialog.open) return;
    this.generation = (this.generation || 0) + 1;
    this.feed.stop();
    this.room?.dispose();
    this.room = null;
    this.atGlass = null;
    this.touch = null;
    this.home.replaceWith(this.laptop);
    this.dialog.close();
    this.status.replaceChildren();
    this.entry.dataset.returned = "true";
    if (!document.hidden)
      this.entry.focus({
        preventScroll: true,
        focusVisible: !!this.keyboardEntry,
      });
    this.wake();
  }
  dispose() {
    this.close();

    this.life.dispose();
    this.dialog.remove();
    this.entry.remove();
    this.hitShape.remove();
    this.styles.remove();
  }
}
