import * as T from "./vendor/three/three.module.min.js";
import { homography, cssProjection } from "./laptop-projection.mjs";
import { readerArticleQuad } from "./writer-space.mjs";
// Map the existing article into world space; keep its real text and typography.
export class WriterTopic {
  constructor(scene, host, article, readerProjection) {
    this.host = host;
    this.element = document.createElement("section");
    this.element.className = "pov-topic";
    const copy = article.element.cloneNode(true);
    for (const el of [copy, ...copy.querySelectorAll("[id]")])
      el.removeAttribute("id");
    copy
      .querySelectorAll(".encounter-art,.encounter-thought-slot,button,select")
      .forEach((el) => el.remove());
    this.element.append(copy);
    this.width = article.bounds.width;
    this.height = article.bounds.height;
    this.element.style.width = `${this.width}px`;
    this.element.style.height = `${this.height}px`;
    host.prepend(this.element);
    this.corners = readerArticleQuad(
      article.bounds,
      article.surface,
      article.sourceSize,
      readerProjection,
    ).map((p) => new T.Vector3(...p));
    const geometry = new T.BufferGeometry().setFromPoints(this.corners);
    geometry.setIndex([0, 1, 2, 0, 2, 3]);
    this.aperture = new T.Mesh(
      geometry,
      new T.MeshBasicMaterial({
        color: "#000000",
        transparent: true,
        opacity: 0,
        blending: T.NoBlending,
        side: T.DoubleSide,
      }),
    );
    this.aperture.renderOrder = 1;
    scene.add(this.aperture);
  }
  draw(camera, direction) {
    this.element.hidden = !this.corners.every(
      (p) => p.clone().sub(camera.position).dot(direction) > 0.04,
    );
    if (this.element.hidden) return;
    const w = this.host.clientWidth,
      h = this.host.clientHeight;
    const target = this.corners.map((p) => {
      const v = p.clone().project(camera);
      return [((v.x + 1) * w) / 2, ((1 - v.y) * h) / 2];
    });
    this.element.style.transform = cssProjection(
      homography(
        [
          [0, 0],
          [this.width, 0],
          [this.width, this.height],
          [0, this.height],
        ],
        target,
      ),
    );
  }
  dispose() {
    this.element.remove();
  }
}
