import {
  sourcePointInBox,
  projectAttachedPoint,
} from "./attachment-geometry.mjs";
import { suspensionOffset } from "./artwork-presentation.mjs";
const svgNode = (name, attrs = {}) => {
  const node = document.createElementNS("http://www.w3.org/2000/svg", name);
  for (const [key, value] of Object.entries(attrs))
    node.setAttribute(key, String(value));
  return node;
};
// Image offsets are measured before the common parent rotation, including contain/padding.
function imageBox(img, parent) {
  let x = 0,
    y = 0,
    node = img;
  while (node && node !== parent) {
    x += node.offsetLeft;
    y += node.offsetTop;
    node = node.offsetParent;
    if (node && node !== parent) {
      x += node.clientLeft;
      y += node.clientTop;
    }
  }
  return {
    x: x + parent.clientLeft,
    y: y + parent.clientTop,
    width: img.clientWidth,
    height: img.clientHeight,
  };
}
export class PropSuspension {
  constructor(el, body, img, p, cords, count) {
    Object.assign(this, { el, body, img, p });
    this.lines = Array.from(
      { length: p.rig?.suspension === "bridle" ? 1 : count },
      () => {
        const line = svgNode("line");
        line.dataset.owner = el.dataset.prop;
        cords.append(line);
        return line;
      },
    );
    if (p.rig) {
      el.dataset.attachment = "source-local";
      this.hardware = svgNode("svg", { "aria-hidden": true });
      this.hardware.classList.add("prop-hardware");
      el.append(this.hardware);
    }
  }
  paint({ x, y, lift, angle, width, height, ceiling }) {
    const { p, el } = this;
    this.placement = { x, y: y + lift, angle, width, height };
    if (!p.rig) {
      el.style.transformOrigin = "50% 0";
      this.pivot = { x: width / 2, y: 0 };
      el.style.transform = `translateY(${lift}px) rotate(${angle}rad)`;
      this.lines.forEach((line, i) => {
        const dx =
          this.lines.length === 2 ? (i ? width * 0.27 : -width * 0.27) : 0;
        const dy = suspensionOffset(p.presentation?.shape, dx, width, height);
        this.cord(
          line,
          { x: x + width / 2 + dx, y: ceiling },
          {
            x: x + width / 2 + Math.cos(angle) * dx - Math.sin(angle) * dy,
            y: y + lift + Math.sin(angle) * dx + Math.cos(angle) * dy,
          },
        );
      });
      return;
    }
    const rig = p.rig,
      box = imageBox(this.img, el);
    const map = (point) =>
      rig.coordinateSpace === "carrier"
        ? { x: point.x * width, y: point.y * height }
        : sourcePointInBox(
            point,
            { width: p.imageWidth, height: p.imageHeight },
            box,
          );
    const pivot = map(rig.pivot),
      contacts = rig.contacts.map(map),
      translation = { x, y: y + lift };
    this.pivot = pivot;
    this.contacts = contacts;
    el.style.transformOrigin = `${pivot.x}px ${pivot.y}px`;
    el.style.transform = `translateY(${lift}px) rotate(${angle}rad)`;
    this.body.style.transformOrigin = `${pivot.x}px ${pivot.y}px`;
    const joins = rig.suspension === "bridle" ? [pivot] : contacts;
    joins.forEach((point, i) => {
      const end = projectAttachedPoint(point, pivot, translation, angle);
      this.cord(this.lines[i], { x: x + point.x, y: ceiling }, end);
    });
    // Hardware shares the exact source-plane transform; never position it from rotated DOM bounds.
    this.hardware.setAttribute("viewBox", `0 0 ${width} ${height}`);
    // Absolute children start at the padding edge; the shared plane uses the outer border box.
    Object.assign(this.hardware.style, {
      inset: "auto",
      left: `${-el.clientLeft}px`,
      top: `${-el.clientTop}px`,
      width: `${width}px`,
      height: `${height}px`,
    });
    const signature = [width, height, box.x, box.y, box.width, box.height].join(
      ",",
    );
    if (this.hardware.dataset.geometry === signature) return;
    this.hardware.dataset.geometry = signature;
    const parts = [];
    if (rig.suspension === "bridle") {
      const left = rig.spreader ? map(rig.spreader.left) : pivot;
      const right = rig.spreader ? map(rig.spreader.right) : pivot;
      if (rig.spreader)
        parts.push(
          svgNode("path", {
            d: `M ${left.x} ${left.y} L ${right.x} ${right.y}`,
            class: "display-spreader",
          }),
        );
      for (const [i, contact] of contacts.entries()) {
        const start = i ? right : left;
        parts.push(
          svgNode("path", {
            d: `M ${start.x} ${start.y} L ${contact.x} ${contact.y}`,
            class: "display-bridle",
          }),
        );
      }
      if (rig.collar) {
        const a = map(rig.collar.left),
          b = map(rig.collar.right);
        parts.push(
          svgNode("path", {
            d: `M ${a.x} ${a.y} Q ${(a.x + b.x) / 2} ${a.y + 3} ${b.x} ${b.y}`,
            class: "display-collar",
          }),
        );
      }
      parts.push(
        svgNode("circle", {
          cx: pivot.x,
          cy: pivot.y,
          r: 1.6,
          class: "hardware-eye",
          "data-join": 0,
        }),
      );
    }
    contacts.forEach((contact, i) => {
      const h = rig.contacts[i],
        size = Math.max(1.7, width * 0.006);
      if (h.hardware === "clip") {
        parts.push(
          svgNode("rect", {
            x: contact.x - size * 1.5,
            y: contact.y,
            width: size * 3,
            height: size * 3,
            rx: 0.5,
            class: "paper-clip",
          }),
        );
        parts.push(
          svgNode("path", {
            d: `M ${contact.x - size * 0.7} ${contact.y + size} Q ${contact.x - size * 1.2} ${contact.y - size * 2} ${contact.x} ${contact.y - size * 2} Q ${contact.x + size * 1.2} ${contact.y - size * 2} ${contact.x + size * 0.7} ${contact.y + size}`,
            class: "clip-handle",
          }),
        );
      } else if (h.hardware === "collar" && !rig.collar) {
        const lower = h.wrap ? map({ x: h.x, y: h.y + h.wrap.height }) : null;
        const span = width * (h.width || 0.15);
        parts.push(
          svgNode("ellipse", {
            cx: contact.x,
            cy: lower ? (contact.y + lower.y) / 2 : contact.y + size,
            rx: h.wrap ? Math.max(0.45, (width * h.wrap.width) / 2) : span / 2,
            ry: lower ? (lower.y - contact.y) / 2 : size * 1.2,
            class: "display-collar",
          }),
        );
      } else if (h.hardware === "ring") {
        const dx = size * (h.returnDirection || 1);
        parts.push(
          svgNode("path", {
            d: `M ${contact.x - dx} ${contact.y - size} Q ${contact.x + dx * 2} ${contact.y - size} ${contact.x + dx} ${contact.y + size * 2}`,
            class: "display-collar",
          }),
        );
      }
      if (rig.suspension !== "bridle")
        parts.push(
          svgNode("circle", {
            cx: contact.x,
            cy: contact.y,
            r:
              h.hardware === "pin"
                ? Math.max(1.2, Math.min(3.2, width * 0.028))
                : h.wrap
                  ? Math.max(0.25, Math.min(1.2, width * 0.006))
                  : 1.2,
            class:
              h.hardware === "pin"
                ? "hardware-eye suspension-pin"
                : "hardware-eye",
            "data-join": i,
          }),
        );
    });
    this.hardware.replaceChildren(...parts);
  }
  snapshot() {
    if (!this.placement) return null;
    const { width, height, angle } = this.placement,
      box = imageBox(this.img, this.el),
      project = (point) =>
        projectAttachedPoint(point, this.pivot, this.placement, angle),
      matrix = new DOMMatrix(this.body.style.transform || "none"),
      origin = (this.body.style.transformOrigin || `${width / 2}px 0px`)
        .split(" ")
        .map(Number.parseFloat),
      bodyOffset = imageBox(this.body, this.el);
    const flex = (point) => {
      const x = origin[0] + bodyOffset.x,
        y = origin[1] + bodyOffset.y,
        transformed = matrix.transformPoint(
          new DOMPoint(point.x - x, point.y - y),
        );
      return {
        x: x + transformed.x / transformed.w,
        y: y + transformed.y / transformed.w,
      };
    };
    const corners = [
      { x: 0, y: 0 },
      { x: 1, y: 0 },
      { x: 1, y: 1 },
      { x: 0, y: 1 },
    ];
    return {
      carrier: corners.map((p) => project({ x: p.x * width, y: p.y * height })),
      image: corners.map((p) =>
        project(
          flex(
            sourcePointInBox(
              p,
              { width: this.p.imageWidth, height: this.p.imageHeight },
              box,
            ),
          ),
        ),
      ),
      contacts:
        this.contacts?.map(project) ||
        this.lines.map((line) => ({
          x: line.x2.baseVal.value,
          y: line.y2.baseVal.value,
        })),
      strings: this.lines.map((line) => ({
        start: { x: line.x1.baseVal.value, y: line.y1.baseVal.value },
        end: { x: line.x2.baseVal.value, y: line.y2.baseVal.value },
      })),
    };
  }
  cord(line, start, end) {
    for (const [key, value] of Object.entries({
      x1: start.x,
      y1: start.y,
      x2: end.x,
      y2: end.y,
    }))
      line.setAttribute(key, value);
  }
  dispose() {
    this.lines.forEach((line) => line.remove());
    this.hardware?.remove();
  }
}
