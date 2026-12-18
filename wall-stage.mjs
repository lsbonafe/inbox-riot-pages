import { ArtworkViewer } from "./artwork-viewer.mjs";
import { artworkInfo } from "./artwork-info.mjs";
import { presentationFor } from "./artwork-presentation.mjs";
import { t } from "./i18n.mjs";
import { StageMotion, validateStage, deriveBody } from "./stage-motion.mjs";
import { PropSuspension } from "./prop-suspension.mjs";
export const WALL_ATTACHMENT_VERSION = 2;
export class WallStage {
  constructor(
    host,
    config,
    { wake, reduced = false, showCollectionMenu = true, mobileMedia } = {},
  ) {
    this.host = host;
    this.mobileMedia = mobileMedia;
    this.config = validateStage(config);
    this.configureHost(config);
    this.wake = wake;
    this.reduced = reduced;
    this.nodes = new Map();
    this.key = "landing";
    this.requested = "landing";
    this.visible = true;
    this.last = null;
    this.pendingAt = null;
    this.switching = false;
    this.replaying = false;
    this.desired = config.sets.landing;
    host.removeAttribute("aria-hidden");
    host.setAttribute("role", "group");
    host.querySelector(".plaster-fissure")?.setAttribute("aria-hidden", "true");
    this.menu = null;
    this.summary = null;
    this.list = null;
    host.tabIndex = -1;
    if (showCollectionMenu) {
      this.menu = document.createElement("details");
      this.menu.id = "stage-source-menu";
      this.summary = document.createElement("summary");
      this.list = document.createElement("ul");
      this.menu.append(this.summary, this.list);
      document.body.append(this.menu);
    }
    this.viewer = new ArtworkViewer({
      host,
      menu: this.menu,
      resolve: (id) => this.config.inventory[id],
      fallbackFocus: () => this.summary || this.host,
      settings: config.interaction,
    });
    this.closeMenu = (event) => {
      if (this.menu && !this.menu.contains(event.target))
        this.menu.open = false;
    };
    this.escapeMenu = (event) => {
      if (event.key === "Escape" && this.menu?.open) {
        this.menu.open = false;
        this.summary.focus({ preventScroll: true });
      }
    };
    if (this.menu) {
      document.addEventListener("click", this.closeMenu);
      document.addEventListener("keydown", this.escapeMenu);
    }
    // The crack belongs to the architecture; all removable decorations become suspended props.
    for (const node of [...host.children])
      if (!node.classList.contains("plaster-fissure")) node.remove();
    this.cords = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    this.cords.classList.add("stage-cords");
    this.cords.setAttribute("aria-hidden", "true");
    host.append(this.cords);
    for (const id of this.desired) this.add(id, true);
    this.renderSources();
    this.paint();
    this.scheduleIdleSway();
  }
  add(id, visible = false) {
    const p = this.config.inventory[id],
      el = document.createElement("button");
    el.type = "button";
    el.className = "stage-prop";
    el.dataset.prop = id;
    el.dataset.material = p.material;
    el.dataset.mount = p.mount || p.material;
    Object.assign(el.dataset, presentationFor(p.presentation));
    if (p.presentation?.ratio)
      el.style.setProperty("--piece-ratio", String(p.presentation.ratio));
    el.style.left = p.x + "%";
    el.style.top = p.y + "%";
    el.style.width = p.width + "%";
    const body = document.createElement("div");
    body.className = "stage-prop-body";
    const img = document.createElement("img");
    img.decoding = "async";
    img.width = p.imageWidth;
    img.height = p.imageHeight;
    img.alt = "";
    img.draggable = false;
    img.addEventListener(
      "load",
      () => {
        this.paint();
        this.wake?.();
      },
      { once: true },
    );
    if (p.mobileSrc && this.mobileMedia) {
      const picture = document.createElement("picture");
      const source = document.createElement("source");
      source.media = this.mobileMedia;
      source.type = "image/webp";
      source.srcset = p.mobileSrc;
      picture.append(source, img);
      body.append(picture);
      img.addEventListener("error", () => source.remove(), { once: true });
    } else body.append(img);
    img.src = p.src;
    const hitArea = document.createElement("span");
    hitArea.className = "stage-hit-area";
    hitArea.setAttribute("aria-hidden", "true");
    el.append(body, hitArea);
    this.configureItem(el, id, p);
    this.host.append(el);
    const bodyPhysics = deriveBody(p, this.config.physics);
    const suspension = new PropSuspension(
      el,
      body,
      img,
      p,
      this.cords,
      bodyPhysics.suspension,
    );
    const motion = new StageMotion(p.material, {
      visible,
      reduced: this.reduced,
      width: p.width / 50,
      height: ((p.width / 50) * p.imageHeight) / p.imageWidth,
      bias: p.tilt / 100 || 0.025,
      settings: this.config.motion,
      body: bodyPhysics,
    });
    motion.setTarget(true);
    this.nodes.set(id, { el, body, motion, suspension, p });
  }
  setEdition(config) {
    this.viewer.reset();
    this.config = validateStage(config);
    this.configureHost(config);
    this.requested = this.key = "landing";
    this.desired = config.sets.landing;
    this.pendingAt = null;
    this.switching = false;
    this.replaying = false;
    for (const [id, n] of this.nodes)
      if (!this.desired.includes(id) || n.p !== this.config.inventory[id]) {
        n.el.remove();
        n.suspension.dispose();
        this.nodes.delete(id);
      }
    for (const id of this.desired) {
      if (!this.nodes.has(id)) this.add(id, true);
      else {
        this.nodes.get(id).motion.setTarget(true);
        this.nodes.get(id).motion.park();
      }
    }
    this.renderSources();
    this.paint();
    this.scheduleIdleSway();
  }
  request(key, now = performance.now()) {
    // No visible text means keep the current scene; never queue intermediate destinations.
    if (key === null) {
      this.requested = this.key;
      this.pendingAt = null;
      return;
    }
    key = this.config.sets[key] ? key : "landing";
    if (key === this.key) {
      this.requested = key;
      this.pendingAt = null;
      return;
    }
    if (key === this.requested) return;
    this.requested = key;
    this.pendingAt = now + this.config.settleDelayMs;
    this.wake?.();
  }
  configureHost(config) {
    this.host.dataset.scope = config.scope || "legacy";
    const wall = config.wall || { width: 1000, height: 680 };
    this.host.style.setProperty(
      "--wall-ratio",
      `${wall.width} / ${wall.height}`,
    );
  }
  setVisible(value) {
    if (this.visible === value) return;
    this.visible = value;
    if (this.menu) this.menu.hidden = !value;
    if (!value) {
      if (this.menu) this.menu.open = false;
      this.viewer.reset();
    }
    this.last = null;
    if (!value) {
      this.requested = this.key;
      this.pendingAt = null;
    }
    this.scheduleIdleSway();
    if (value) this.wake?.();
  }
  setReduced(value) {
    this.reduced = value;
    for (const n of this.nodes.values()) n.motion.setReduced(value);
    this.scheduleIdleSway();
    this.paint();
    this.wake?.();
  }
  scheduleIdleSway(delay = this.config.idleSway?.firstAfterMs) {
    clearTimeout(this.idleSwayTimer);
    const sway = this.config.idleSway;
    if (!sway || !this.visible || this.reduced || document.hidden) return;
    this.idleSwayTimer = setTimeout(() => {
      const item = this.nodes.get(sway.propId);
      if (
        item?.el.dataset.available === "true" &&
        !this.viewer.anchor &&
        !this.viewer.dialog.open
      ) {
        const { top, bottom } = item.el.getBoundingClientRect();
        if (
          top < innerHeight &&
          bottom > 0 &&
          item.motion.nudge(sway.angularSpeed)
        )
          this.wake?.();
      }
      this.scheduleIdleSway(sway.intervalMs);
    }, delay);
  }
  replay() {
    this.viewer.reset();
    this.pendingAt = null;
    this.replaying = this.switching = true;
    for (const n of this.nodes.values()) n.motion.setTarget(false);
    this.paint();
    this.wake?.();
  }
  begin() {
    this.replaying = false;
    this.viewer.hideCard();
    this.key = this.requested;
    this.desired = this.config.sets[this.key];
    this.pendingAt = null;
    this.switching = true;
    for (const [id, n] of this.nodes) {
      if (!this.desired.includes(id) && n.el.contains(document.activeElement))
        (this.summary || this.host).focus({ preventScroll: true });
      n.motion.setTarget(this.desired.includes(id));
    }
    this.renderSources();
  }
  tick(now) {
    if (!this.visible) {
      this.last = null;
      return;
    }
    const dt = this.last === null ? 0 : (now - this.last) / 1000;
    this.last = now;
    if (this.pendingAt !== null && now >= this.pendingAt) this.begin();
    for (const n of this.nodes.values()) n.motion.advance(dt);
    this.paint();
    const clipTop =
      this.host.closest("#mobile-stage")?.getBoundingClientRect().top || 0;
    for (const [id, n] of this.nodes)
      if (
        !n.motion.target &&
        (n.motion.position < 0.012 ||
          n.el.getBoundingClientRect().bottom < clipTop - 12)
      ) {
        n.el.remove();
        n.suspension.dispose();
        this.nodes.delete(id);
      }
    if (
      this.switching &&
      (this.replaying
        ? this.nodes.size === 0
        : ![...this.nodes.keys()].some((id) => !this.desired.includes(id)))
    ) {
      for (const id of this.desired) if (!this.nodes.has(id)) this.add(id);
      this.switching = this.replaying = false;
    }
    this.paint();
    if (!this.needsTick) this.last = null;
  }
  paint() {
    const box = this.host.getBoundingClientRect();
    if (!box.width) return;
    for (const { el, body, motion, suspension, p } of this.nodes.values()) {
      const s = motion.snapshot(),
        width = el.offsetWidth,
        height = el.offsetHeight;
      const x = (box.width * p.x) / 100,
        y = (box.height * p.y) / 100;
      const travel = Math.max(
        box.top + y + height + 100,
        box.height + height + 100,
      );
      const lift = (s.position - 1) * travel,
        angle = s.angle + (motion.body.restAngle ?? (p.tilt * Math.PI) / 180);
      const available =
        this.visible &&
        s.target === 1 &&
        s.position > 0.985 &&
        Math.abs(s.velocity) < 0.08;
      if (!available && el.contains(document.activeElement))
        (this.summary || this.host).focus({ preventScroll: true });
      el.dataset.available = String(available);
      el.tabIndex = available ? 0 : -1;
      el.inert = !available;
      el.setAttribute("aria-disabled", String(!available));

      body.style.transform =
        p.material === "frame"
          ? "none"
          : `perspective(550px) rotateX(${s.flex * 18}deg) skewX(${s.flex * 2}deg)`;
      suspension.paint({
        x,
        y,
        lift,
        angle,
        width,
        height,
        ceiling: -Math.max(100, box.top + 20),
      });
    }
    this.viewer.position();
    this.host.dataset.set = this.key;
    this.host.dataset.transition = this.switching
      ? "lifting"
      : this.needsTick
        ? "settling"
        : "idle";
  }
  configureItem(button, id, prop) {
    button.dataset.artworkId = id;
    button.setAttribute(
      "aria-label",
      `${t(artworkInfo(prop).title)} — ${t("Enlarge artwork")}`,
    );
    button.setAttribute("aria-haspopup", "dialog");
  }
  renderSources() {
    if (this.list?.contains(document.activeElement))
      this.summary.focus({ preventScroll: true });
    this.viewer.refresh();
    this.host.setAttribute("aria-label", t("Artwork collection"));
    if (this.menu) {
      this.summary.textContent = t("On the wall");
      this.list.replaceChildren(
        ...this.desired.map((id) => {
          const item = document.createElement("li"),
            link = document.createElement("button");
          link.type = "button";
          this.configureItem(link, id, this.config.inventory[id]);
          link.textContent = t(artworkInfo(this.config.inventory[id]).title);
          item.append(link);
          return item;
        }),
      );
    }
    for (const [id, n] of this.nodes) this.configureItem(n.el, id, n.p);
  }
  get needsTick() {
    return (
      this.visible &&
      (this.pendingAt !== null ||
        this.switching ||
        [...this.nodes.values()].some((n) => n.motion.moving))
    );
  }
  capturePlacements() {
    const wall = this.host.getBoundingClientRect();
    return [...this.nodes.values()]
      .filter((n) => n.motion.target)
      .map((n) => ({ p: n.p, wall, placement: n.suspension.snapshot() }))
      .filter((n) => n.placement);
  }
  get diagnostics() {
    return {
      set: this.key,
      requested: this.requested,
      phase: this.host.dataset.transition,
      props: [...this.nodes.keys()],
      moving: this.needsTick,
      count: this.nodes.size,
      pendingAt: this.pendingAt,
      bodies: [...this.nodes].map(([id, n]) => ({
        id,
        ...n.motion.body,
        ...n.motion.snapshot(),
      })),
    };
  }
  dispose() {
    clearTimeout(this.idleSwayTimer);
    this.viewer.dispose();
    document.removeEventListener("click", this.closeMenu);
    document.removeEventListener("keydown", this.escapeMenu);
    this.menu?.remove();
    this.nodes.clear();
    this.host.replaceChildren();
    this.visible = false;
  }
}
