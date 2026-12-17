import { CableMotion } from "./cable-motion.mjs";
import {
  projectCable,
  cableDragTarget,
  cableDepth,
  outletPlateBounds,
  overOutletPlate,
} from "./cable-geometry.mjs";
import { Lifetime } from "./lifetime.mjs";
import { PowerSurface } from "./power-surface.mjs";
import { t } from "./i18n.mjs";
const DRAG_THRESHOLD_PX = 5;

/** Pointer/keyboard adapter. The parent application owns the only animation loop. */
export class PowerConnection {
  constructor({
    host,
    canvas,
    geometry,
    settings,
    finish,
    reduced,
    wake,
    onPower,
    onFrame,
    maxRenderPixels,
    startUnplugged = false,
  }) {
    Object.assign(this, {
      host,
      canvas,
      geometry,
      settings,
      reduced,
      wake,
      onPower,
      onFrame,
    });
    this.body = new CableMotion(geometry, settings, finish);
    if (startUnplugged) this.body.settleUnplugged();
    this.surface = new PowerSurface(geometry, maxRenderPixels);
    this.life = new Lifetime();
    this.last = null;
    this.visible = false;
    this.outlet = document.createElement("button");
    this.plug = document.createElement("button");
    this.outlet.className = "power-outlet";
    this.plug.className = "power-grip";
    this.status = document.createElement("span");
    this.status.className = "visually-hidden";
    this.status.setAttribute("role", "status");
    for (const button of [this.outlet, this.plug]) {
      button.type = "button";
      this.surface.host.append(button);
      this.life.listen(button, "pointerdown", (e) => this.down(e));
      this.life.listen(button, "pointermove", (e) => this.move(e));
      this.life.listen(button, "pointerup", (e) => this.up(e));
      this.life.listen(button, "pointercancel", () => {
        if (this.gesture) this.cancel();
      });
      this.life.listen(button, "lostpointercapture", () => {
        if (this.gesture) this.cancel();
      });
      this.life.listen(button, "keydown", (e) => {
        if (e.key === "Escape") this.cancel();
      });
      this.life.listen(button, "click", (e) => {
        if (e.detail === 0) this.toggle();
      });
    }
    this.surface.host.append(this.status);
    this.observer = new ResizeObserver(() => {
      this.position();
      this.wake();
    });
    this.observer.observe(canvas);
    this.life.listen(window, "resize", () => this.position());
    this.life.listen(window, "blur", () => this.cancel());
    this.life.listen(
      window,
      "keydown",
      () => this.surface.host.setAttribute("data-keyboard-focus", ""),
      { capture: true },
    );
    this.life.listen(
      window,
      "pointerdown",
      () => this.surface.host.removeAttribute("data-keyboard-focus"),
      { capture: true },
    );
    this.refresh();
  }
  get powered() {
    return this.body.connected;
  }
  get snapshot() {
    return this.body.snapshot;
  }
  get needsTick() {
    return this.visible && !this.body.asleep;
  }
  refresh() {
    this.outlet.setAttribute(
      "aria-label",
      t(this.powered ? "Unplug computer" : "Reconnect computer"),
    );
    this.plug.setAttribute("aria-label", t("Drag the plug back to the socket"));
    this.outlet.hidden = !this.visible;
    this.plug.hidden = !this.visible || this.powered;
    this.host.dataset.computerPowered = String(this.powered);
    this.position();
  }
  change() {
    if (
      !this.body.asleep &&
      this.reduced() &&
      (!this.body.dragTarget || this.body.docking)
    )
      this.body.settle();
    this.status.textContent = t(this.powered ? "Computer on" : "Computer off");
    this.onPower(this.powered);
    this.onFrame(this.snapshot);
    this.refresh();
    this.last = null;
    this.wake();
  }
  toggle() {
    if (this.powered) this.body.disconnect();
    else this.body.connect();
    this.change();
  }
  unplugForRest() {
    if (this.body.settleUnplugged()) this.change();
  }
  setVisible(value) {
    if (value === this.visible) return;
    if (!value) this.cancel();
    this.visible = value;
    this.surface.setVisible(value);
    this.last = null;
    this.refresh();
    if (value) this.wake();
  }
  point(event) {
    const r = this.canvas.getBoundingClientRect();
    return [
      ((event.clientX - r.left) * 724) / r.width,
      ((event.clientY - r.top) * 724) / r.width,
    ];
  }
  down(event) {
    if (event.button !== 0 || this.gesture) return;
    event.preventDefault();
    event.stopPropagation();
    if (this.body.docking) this.body.release();
    event.currentTarget.focus({ preventScroll: true });
    event.currentTarget.setPointerCapture(event.pointerId);
    const pointer = this.point(event),
      tip = projectCable(this.body.points.at(-1), this.body.camera),
      socket = projectCable(this.body.socket, this.body.camera);
    this.gesture = {
      id: event.pointerId,
      target: event.currentTarget,
      x: event.clientX,
      y: event.clientY,
      offset: [pointer[0] - tip[0], pointer[1] - tip[1]],
      depth: cableDepth(this.body.points.at(-1), this.body.camera),
      farthest:
        (Math.hypot(tip[0] - socket[0], tip[1] - socket[1]) *
          this.canvas.getBoundingClientRect().width) /
        724,
      dragging: false,
    };
  }
  move(event) {
    const g = this.gesture;
    if (!g || g.id !== event.pointerId) return;
    if (!(event.buttons & 1)) {
      this.cancel();
      return;
    }
    if (!this.powered && g.target === this.outlet && !g.dragging) return;
    if (
      !g.dragging &&
      Math.hypot(event.clientX - g.x, event.clientY - g.y) > DRAG_THRESHOLD_PX
    ) {
      g.dragging = true;
      const wasPowered = this.powered;
      this.body.grab(this.body.points.at(-1));
      if (wasPowered) this.change();
    }
    if (!g.dragging) return;
    event.preventDefault();
    const pointer = this.point(event).map((v, i) => v - g.offset[i]),
      socket = projectCable(this.body.socket, this.body.camera),
      scale = this.canvas.getBoundingClientRect().width / 724,
      distance =
        Math.hypot(pointer[0] - socket[0], pointer[1] - socket[1]) * scale;
    g.farthest = Math.max(g.farthest, distance);
    this.body.move(
      cableDragTarget(
        pointer,
        g.depth,
        this.body.socket,
        this.body.camera,
        scale,
        this.settings.snapRadiusPx,
        // A pickup moving away from the socket must remain a free drag.
        Math.min(1, (g.farthest - distance) / DRAG_THRESHOLD_PX),
      ),
    );
    this.plug.dataset.dragging = "true";
    this.wake();
  }
  up(event) {
    const g = this.gesture;
    if (!g || g.id !== event.pointerId) return;
    this.gesture = null;
    if (g.dragging) {
      const r = this.canvas.getBoundingClientRect(),
        socket = projectCable(this.body.socket, this.body.camera),
        pointer = this.point(event),
        point = pointer.map((v, i) => v - g.offset[i]),
        end = projectCable(this.body.points.at(-1), this.body.camera),
        plate = outletPlateBounds(this.geometry),
        scale = r.width / 724;
      const onPlate =
        overOutletPlate(point, plate) || overOutletPlate(pointer, plate);
      const close =
        onPlate ||
        Math.hypot(point[0] - socket[0], point[1] - socket[1]) * scale <=
          this.settings.snapRadiusPx;
      const near =
        onPlate ||
        Math.hypot(end[0] - socket[0], end[1] - socket[1]) * scale <=
          this.settings.snapRadiusPx * 2;
      if (close && near) this.body.dock();
      else this.body.release();
      this.change();
    } else if (this.powered) this.toggle();
    this.plug.dataset.dragging = "false";
    if (g.target.hasPointerCapture(g.id)) g.target.releasePointerCapture(g.id);
  }
  cancel() {
    const g = this.gesture;
    if (!g) {
      if (this.body.docking) {
        this.body.release();
        this.onFrame(this.snapshot);
        this.wake();
      }
      return;
    }
    this.gesture = null;
    if (g.dragging) {
      this.body.release();
      if (this.reduced()) this.body.settle();
      this.onFrame(this.snapshot);
    }
    this.plug.dataset.dragging = "false";
    if (g.target.hasPointerCapture(g.id)) g.target.releasePointerCapture(g.id);
    this.wake();
  }
  position() {
    if (!this.visible) return;
    const r = this.canvas.getBoundingClientRect(),
      size = this.settings.grabSizePx;
    if (!r.width) return;
    const place = (button, world) => {
      const p = projectCable(world, this.body.camera),
        x = r.left + (p[0] * r.width) / 724,
        y = r.top + (p[1] * r.height) / 724,
        left = x - size / 2,
        top = y - size / 2;
      Object.assign(button.style, {
        left: left + "px",
        top: top + "px",
        width: size + "px",
        height: size + "px",
      });
      if (button === this.outlet) {
        const [socketX, socketY] = projectCable(
          this.geometry.cable.outlet.center,
          this.body.camera,
        );
        button.style.setProperty(
          "--socket-center-x",
          r.left + (socketX * r.width) / 724 - left + "px",
        );
        button.style.setProperty(
          "--socket-center-y",
          r.top + (socketY * r.height) / 724 - top + "px",
        );
      }
    };
    place(this.outlet, this.body.socket);
    place(this.plug, this.body.points.at(-1));
    this.surface.paint(this.snapshot, r);
  }
  tick(now) {
    if (!this.visible) {
      this.last = null;
      return;
    }
    const dt =
      this.last === null ? 1 / 60 : Math.min(0.1, (now - this.last) / 1000);
    this.last = now;
    const wasPowered = this.powered;
    this.body.advance(dt);
    if (wasPowered !== this.powered) {
      this.change();
      return;
    }
    this.onFrame(this.snapshot);
    this.position();
  }
  dispose() {
    this.cancel();
    this.life.dispose();
    this.observer.disconnect();
    this.outlet.remove();
    this.plug.remove();
    this.status.remove();
    this.surface.dispose();
  }
}
