import { cameraFeed, cameraErrors } from "./camera-feed.mjs";
import { EXPAND_ICON_PATH } from "./ui-icons.mjs";
import { t } from "./i18n.mjs";
import {
  homography,
  projectPoint,
  cssProjection,
  screenCorners,
  projectedAperture,
} from "./laptop-projection.mjs";
const W = 360,
  H = 320,
  CORNERS = [
    [0, 0],
    [W, 0],
    [W, H],
    [0, H],
  ];
const icons = {
  editor: "M6 3h9l4 4v14H6z M14 3v5h5 M9 12h7 M9 16h5",
  browser:
    "M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0 M3 12h18 M12 3c5 5 5 13 0 18-5-5-5-13 0-18",
  paint: "M14 4l6 6 M9 15l10-12 3 3-12 10 M9 15c-5-2-2 6-7 6 6 2 11-1 7-6",
  camera: "M3 7h5l2-3h5l2 3h4v14H3z M16 13a4 4 0 1 1-8 0 4 4 0 0 1 8 0",
  computer: "M4 4h16v12H4z M8 20h8 M12 16v4",
  expand: EXPAND_ICON_PATH,
  close: "M5 5l14 14 M19 5L5 19",
  prev: "M15 5l-7 7 7 7",
  next: "M9 5l7 7-7 7",
  erase: "M4 15l10-11 7 7-10 11H9z M9 10l7 7 M11 22h11",
};
// Filled silhouettes survive projection better than thin SVG outlines.
const solidIcons = {
  editor: "M5 2H15L21 8V22H5Z M15 3V9H20V8Z M8 11V13H18V11Z M8 16V18H16V16Z",
  browser:
    "M22 12A10 10 0 1 1 2 12A10 10 0 1 1 22 12Z M10 5A7 7 0 0 0 5 10H10Z M14 5V10H19A7 7 0 0 0 14 5Z M5 14A7 7 0 0 0 10 19V14Z M14 14V19A7 7 0 0 0 19 14Z",
  paint:
    "M12 17L8 13L18 2Q20 0 22 3L23 5Z M7 14C1 14 6 20 1 22C10 25 13 18 7 14Z",
  camera: "M2 7H7L9 3H16L18 7H22V22H2Z M17 14A5 5 0 1 0 7 14A5 5 0 1 0 17 14Z",
  expand:
    "M2 10V2H10V5H5V10Z M14 2H22V10H19V5H14Z M22 14V22H14V19H19V14Z M10 22H2V14H5V19H10Z",
  computer: "M3 3H21V17H3Z M6 6V14H18V6Z M8 20H16V22H8Z",
  close: "M4 2L12 10L20 2L22 4L14 12L22 20L20 22L12 14L4 22L2 20L10 12L2 4Z",
  prev: "M15 2L19 6L12 12L19 18L15 22L4 12Z",
  next: "M9 2L5 6L12 12L5 18L9 22L20 12Z",
  erase: "M2 15L14 2L23 10L12 22H8Z M5 15L9 19H11L14 16L9 11Z",
};
const el = (tag, className, text) => {
  const n = document.createElement(tag);
  if (className) n.className = className;
  if (text !== undefined) n.textContent = text;
  return n;
};
function icon(name) {
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("viewBox", "0 0 24 24");
  svg.setAttribute("aria-hidden", "true");
  const path = document.createElementNS(svg.namespaceURI, "path");
  path.setAttribute("d", icons[name]);
  path.setAttribute("class", "computer-icon-outline");
  const solid = document.createElementNS(svg.namespaceURI, "path");
  solid.setAttribute("d", solidIcons[name]);
  solid.setAttribute("class", "computer-icon-solid");
  solid.setAttribute("fill-rule", "evenodd");
  svg.append(path, solid);
  return svg;
}
function button(label, name, action) {
  const b = el("button", "computer-button");
  b.type = "button";
  b.setAttribute("aria-label", label);
  b.title = label;
  b.append(icon(name));
  b.addEventListener("click", action);
  return b;
}
export function editorLines(value, columns = 25, rows = 7) {
  const lines = [""];
  for (const c of Array.from(value)) {
    if (c === "\n") {
      lines.push("");
      continue;
    }
    if (Array.from(lines.at(-1)).length >= columns) lines.push("");
    lines[lines.length - 1] += c;
  }
  return lines.slice(-rows);
}
export class LaptopDesktop {
  constructor(host, pose, settings = {}, entryHost = null) {
    this.host = host;
    this.pose = pose;
    this.settings = settings;
    this.animations = [];
    this.topics = [];
    this.expanded = false;
    this.desktop = el("div", "computer-desktop");
    this.desktop.inert = true;
    this.desktop.setAttribute("aria-hidden", "true");
    this.desktop.dataset.desktop = "true";
    this.desktop.setAttribute("role", "group");
    this.desktop.setAttribute("aria-label", t("Interactive laptop"));
    this.bar = el("header", "computer-titlebar");
    this.title = el("span", null, t("Editor"));
    this.bar.append(this.title);
    this.content = el("div", "computer-content");
    this.panels = {};
    for (const id of ["editor", "browser", "paint", "camera"]) {
      const panel = el("section", "computer-app");
      panel.dataset.appWindow = id;
      panel.setAttribute(
        "aria-label",
        t(
          {
            editor: "Text editor",
            browser: "Image browser",
            paint: "Paint",
            camera: "Camera viewer",
          }[id],
        ),
      );
      this.panels[id] = panel;
      this.content.append(panel);
    }
    this.buildEditor();
    this.buildBrowser();
    this.buildPaint();
    this.buildCamera();
    this.dock = el("nav", "computer-dock");
    this.dock.setAttribute("aria-label", t("Computer apps"));
    this.buttons = {};
    const labels = {
      editor: t("Text editor"),
      browser: t("Image browser"),
      paint: t("Paint"),
      camera: t("Camera viewer"),
    };
    for (const id of Object.keys(labels)) {
      const b = button(labels[id], id, () =>
        this.openApp(id, { gesture: true }),
      );
      b.dataset.appButton = id;
      this.buttons[id] = b;
      this.dock.append(b);
    }
    this.desktop.append(this.bar, this.content, this.dock);
    this.host.replaceChildren(this.desktop);
    this.fitGlass();
    this.resize = new ResizeObserver(() => this.position());
    this.resize.observe(host);
    this.viewportResize = () => this.position();
    window.addEventListener("resize", this.viewportResize);
    if (entryHost) this.mountControls(entryHost);
    this.position();
    this.openApp("editor");
  }
  mountControls(entryHost) {
    this.entry = button(t("Open computer"), "computer", () =>
      this.toggleExpanded(true),
    );
    this.entry.className = "computer-entry";
    this.entry.setAttribute("aria-haspopup", "dialog");
    entryHost.append(this.entry);
    this.maximize = button(t("Enlarge computer"), "expand", () =>
      this.toggleExpanded(),
    );
    this.bar.append(this.maximize);
    this.dialog = el("dialog", "computer-dialog");
    this.dialog.setAttribute("aria-label", t("Computer"));
    document.body.append(this.dialog);
    this.dialog.addEventListener("cancel", (event) => {
      event.preventDefault();
      this.toggleExpanded(false);
    });
    this.dialog.addEventListener("click", (event) => {
      if (event.target === this.dialog) this.toggleExpanded(false);
    });
    this.visibility = () => {
      if (document.hidden) this.stopCamera();
    };
    this.hide = () => this.stopCamera();
    document.addEventListener("visibilitychange", this.visibility);
    window.addEventListener("pagehide", this.hide);
  }
  position() {
    const { clientWidth, clientHeight } = this.host;
    if (!clientWidth || !clientHeight) return;
    this.quad = screenCorners(this.pose, clientWidth, clientHeight);
    this.inverse = homography(this.quad, CORNERS);
    if (this.expanded) {
      const scale = Math.min(
        1.4,
        (innerWidth - 36) / W,
        (innerHeight - 70) / H,
      );
      this.dialog.style.width = W * scale + "px";
      this.dialog.style.height = H * scale + "px";
      this.desktop.style.transform = `scale(${scale})`;
    } else
      this.desktop.style.transform = cssProjection(
        homography(CORNERS, this.quad),
      );
  }
  fitGlass() {
    const screen = this.pose.screen;
    this.desktop.toggleAttribute("data-curved-glass", Boolean(screen.curved));
    if (screen.curved)
      this.desktop.style.setProperty(
        "--glass-aperture",
        projectedAperture(screen, CORNERS),
      );
  }
  setPose(pose) {
    this.pose = pose;
    this.fitGlass();
    this.position();
  }
  setPowered(powered) {
    this.powered = powered;
    if (!powered) {
      if (this.expanded) this.toggleExpanded(false);
      this.stopCamera();
      if (this.app === "camera") this.openApp("editor");
    }
    this.host.dataset.powered = String(powered);
    this.host.inert = !powered;
    if (this.entry) this.entry.disabled = !powered;
  }
  toggleExpanded(force) {
    if (!this.dialog || (this.powered === false && force !== false)) return;
    const next = force ?? !this.expanded;
    if (next === this.expanded) return;
    this.expanded = next;
    this.desktop.inert = !next;
    this.desktop.toggleAttribute("aria-hidden", !next);
    if (next) {
      this.dialog.append(this.desktop);
      this.position();
      this.dialog.showModal();
    } else {
      this.stopCamera();
      this.host.prepend(this.desktop);
      this.dialog.close();
    }
    this.maximize.setAttribute(
      "aria-label",
      next ? t("Return to laptop") : t("Enlarge computer"),
    );
    this.maximize.title = next ? t("Return to laptop") : t("Enlarge computer");
    this.maximize.replaceChildren(icon(next ? "close" : "expand"));
    this.position();
    this.editorBody.scrollTop = this.editorBody.scrollHeight;
    (next ? this.maximize : this.entry).focus({ preventScroll: true });
  }
  buildEditor() {
    const p = this.panels.editor;
    p.append(el("div", "computer-file", t("thought.txt")));
    this.lines = el("pre", "computer-text");
    this.lines.dataset.editorText = "true";
    this.caret = el("span", "computer-caret");
    this.caret.setAttribute("aria-hidden", "true");
    this.editorBody = el("div", "computer-editor-body");
    this.editorBody.append(this.lines, this.caret);
    p.append(this.editorBody);
    this.status = el("div", "computer-status", t("Ready"));
    p.append(this.status);
  }
  buildBrowser() {
    const p = this.panels.browser;
    const toolbar = el("div", "computer-browser-tools");
    this.previous = button(t("Previous image"), "prev", () =>
      this.stepImage(-1),
    );
    this.next = button(t("Next image"), "next", () => this.stepImage(1));
    this.counter = el("span", "computer-count");
    toolbar.append(this.previous, this.counter, this.next);
    p.append(toolbar);
    this.image = el("img", "computer-image");
    this.image.draggable = false;
    this.image.addEventListener("error", () => {
      this.image.hidden = true;
      this.caption.textContent = t("Image unavailable");
    });
    this.caption = el("p", "computer-caption");
    this.excerpt = el("p", "computer-excerpt");
    p.append(this.image, this.excerpt, this.caption);
  }
  buildPaint() {
    const p = this.panels.paint;
    const tools = el("div", "computer-paint-tools");
    this.ink = "#343e43";
    for (const [color, name] of [
      ["#343e43", "Graphite"],
      ["#a94737", "Rust"],
      ["#345e70", "Blue"],
      ["#c5a348", "Ochre"],
    ]) {
      const b = el("button", "computer-swatch");
      b.type = "button";
      b.style.background = color;
      b.setAttribute("aria-label", t(name + " paint"));
      b.setAttribute("aria-pressed", String(color === this.ink));
      b.addEventListener("click", () => {
        this.ink = color;
        tools
          .querySelectorAll(".computer-swatch")
          .forEach((s) => s.setAttribute("aria-pressed", String(s === b)));
      });
      tools.append(b);
    }
    tools.append(
      button(t("Clear drawing"), "erase", () =>
        this.context.clearRect(0, 0, this.canvas.width, this.canvas.height),
      ),
    );
    p.append(tools);
    this.canvas = el("canvas", "computer-paint-canvas");
    this.canvas.width = 660;
    this.canvas.height = 350;
    this.canvas.setAttribute(
      "aria-label",
      t("Drawing pad. Hold and drag to draw."),
    );
    this.context = this.canvas.getContext("2d");
    p.append(this.canvas);
    p.append(el("p", "computer-hint", t("Hold & draw")));
    this.canvas.addEventListener("pointerdown", (e) => {
      if (e.button !== 0 || this.stroke) return;
      e.preventDefault();
      this.stroke = e.pointerId;
      this.canvas.setPointerCapture(e.pointerId);
      const point = this.paintPoint(e);
      this.context.beginPath();
      this.context.moveTo(...point);
      this.draw(e);
    });
    this.canvas.addEventListener("pointermove", (e) => {
      if (this.stroke === e.pointerId) this.draw(e);
    });
    const end = () => {
      this.stroke = null;
    };
    this.canvas.addEventListener("pointerup", end);
    this.canvas.addEventListener("pointercancel", end);
    this.canvas.addEventListener("lostpointercapture", end);
  }
  paintPoint(event) {
    let local;
    if (this.expanded) {
      const rect = this.desktop.getBoundingClientRect();
      local = [
        ((event.clientX - rect.left) * W) / rect.width,
        ((event.clientY - rect.top) * H) / rect.height,
      ];
    } else {
      const r = this.host.getBoundingClientRect();
      local = projectPoint(this.inverse, [
        event.clientX - r.left,
        event.clientY - r.top,
      ]);
    }
    let x = 0,
      y = 0;
    for (let n = this.canvas; n && n !== this.desktop; n = n.offsetParent) {
      x += n.offsetLeft;
      y += n.offsetTop;
    }
    return [
      ((local[0] - x) * this.canvas.width) / this.canvas.clientWidth,
      ((local[1] - y) * this.canvas.height) / this.canvas.clientHeight,
    ];
  }
  draw(event) {
    const [x, y] = this.paintPoint(event);
    const c = this.context;
    c.strokeStyle = this.ink;
    c.lineWidth = 5;
    c.lineCap = "round";
    c.lineJoin = "round";
    c.lineTo(x, y);
    c.stroke();
  }
  buildCamera() {
    const p = this.panels.camera;
    this.video = el("video", "computer-camera");
    this.camera = cameraFeed(this.video);
    this.video.autoplay = true;
    this.video.muted = true;
    this.video.playsInline = true;
    this.video.hidden = true;
    this.cameraMessage = el(
      "p",
      "computer-camera-message",
      t("Your camera, on this screen."),
    );
    this.cameraMessage.setAttribute("role", "status");
    this.retry = el("button", "computer-camera-retry", t("Enable camera"));
    this.retry.type = "button";
    this.retry.addEventListener("click", () => this.startCamera());
    p.append(
      this.video,
      this.cameraMessage,
      this.retry,
      el("p", "computer-hint", t("Live only · nothing recorded or uploaded")),
    );
  }
  stopCamera() {
    this.camera.stop();
    this.retry.hidden = false;
    this.cameraMessage.textContent = t("Camera off");
    this.cameraMessage.hidden = false;
  }
  async startCamera() {
    if (!this.expanded) return;
    this.cameraMessage.hidden = false;
    this.cameraMessage.textContent = t("Waiting for camera permission…");
    this.retry.hidden = true;
    const result = await this.camera.start(
      () => this.powered !== false && this.app === "camera" && !document.hidden,
    );
    if (result === "cancelled") return;
    this.cameraMessage.hidden = result === "live";
    if (result !== "live") {
      this.cameraMessage.textContent = t(cameraErrors[result]);
      this.retry.hidden = false;
    }
  }
  setTopics(topics) {
    this.topics = topics;
  }
  setTopic(topic) {
    if (this.topic?.id === topic.id) return;
    this.topic = topic;
    this.written = null;
    this.index = Math.max(
      0,
      this.topics.findIndex((t) => t.id === topic.id),
    );
    this.openApp("editor");
    this.progress(0, "");
  }
  openApp(id, { gesture = false } = {}) {
    if (!this.panels[id]) return;
    if (gesture && (!this.expanded || this.powered === false)) return;
    if (this.app === "camera" && id !== "camera") this.stopCamera();
    this.stroke = null;
    this.app = id;
    this.desktop.dataset.app = id;
    for (const [key, panel] of Object.entries(this.panels)) {
      panel.hidden = key !== id;
      this.buttons[key]?.setAttribute("aria-pressed", String(key === id));
    }
    this.title.textContent = {
      editor: t(this.settings.editorTitle || "Notes"),
      browser: t(this.settings.browserTitle || "Browser"),
      paint: t("Paint"),
      camera: t("Camera"),
    }[id];
    if (id === "browser") {
      this.index = Math.max(
        0,
        this.topics.findIndex((t) => t.id === this.topic?.id),
      );
      this.renderImage();
    }
    if (id === "camera" && gesture) void this.startCamera();
    if (gesture) this.transition();
  }
  renderImage() {
    const topic = this.topics[this.index] || this.topic;
    if (!topic) return;
    this.counter.textContent = `${this.index + 1} / ${this.topics.length || 1}`;
    this.previous.disabled = this.index === 0;
    this.next.disabled = this.index >= this.topics.length - 1;
    this.caption.textContent = topic.sentence;
    this.image.hidden = topic.drawing.kind !== "fragment";
    this.excerpt.hidden = !this.image.hidden;
    if (!this.image.hidden) {
      this.image.dataset.topicImage = topic.id;
      this.image.alt = topic.drawing.label;
      this.image.src = topic.drawing.src;
    } else {
      this.image.removeAttribute("src");
      delete this.image.dataset.topicImage;
      this.excerpt.textContent = topic.thought;
    }
  }
  stepImage(direction) {
    this.index = Math.max(
      0,
      Math.min(this.topics.length - 1, this.index + direction),
    );
    this.renderImage();
  }
  progress(progress, value) {
    if (!this.topic) return;
    const written =
      value ??
      Array.from(this.topic.thought)
        .slice(0, Math.round(this.topic.thought.length * progress))
        .join("");
    this.status.textContent = progress >= 1 ? t("Saved") : t("Writing…");
    this.caret.hidden = progress >= 1;
    if (written === this.written) return;
    this.written = written;
    this.lines.textContent = written;
    this.editorBody.scrollTop = this.editorBody.scrollHeight;
  }
  transition(animate = true) {
    if (!animate || matchMedia("(prefers-reduced-motion: reduce)").matches)
      return;
    const a = this.content.animate(
      [
        { opacity: 0.3, transform: "translateY(5px)" },
        { opacity: 1, transform: "none" },
      ],
      { duration: this.settings.transitionMs || 280, easing: "ease-out" },
    );
    this.animations.push(a);
    a.finished.then(
      () => {
        this.animations = this.animations.filter((x) => x !== a);
      },
      () => {},
    );
  }
  clear() {
    this.stopCamera();
    this.stroke = null;
    this.topic = null;
    this.written = null;
    this.lines.textContent = "";
    this.openApp("editor");
    for (const a of this.animations) a.cancel();
    this.animations = [];
    if (this.expanded) this.toggleExpanded(false);
  }
  dispose() {
    this.clear();
    this.resize.disconnect();
    window.removeEventListener("resize", this.viewportResize);
    if (this.dialog) {
      document.removeEventListener("visibilitychange", this.visibility);
      window.removeEventListener("pagehide", this.hide);
      this.dialog.remove();
      this.entry.remove();
    }
  }
}
