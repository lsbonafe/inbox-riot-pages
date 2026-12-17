import { RoomMaterials } from "./room-materials.mjs";
import * as T from "./vendor/three/three.module.min.js";
import {
  makeScreenLight,
  stationTriangles,
} from "./vendor/operator-scene/screen-room-lighting.js";
import { plane, vector, meshTriangles, release } from "./writer-mesh.mjs";
import { headDirection, validateSpace } from "./writer-space.mjs";
import { homography, cssProjection } from "./laptop-projection.mjs";
import { paperBody } from "./writer-paper.mjs";
import { WriterTopic } from "./writer-topic.mjs";
import { WriterCollection } from "./writer-collection.mjs";
import { buildRoomEnvelope } from "./writer-envelope.mjs";
import { buildRoomLight } from "./writer-lighting.mjs";
import { WriterControl } from "./writer-machinery.mjs";
import { ObservationEyes } from "./observation-eyes.mjs";
import { observationVideoUV } from "./room-design.mjs";

export class WriterRoom {
  constructor(host, pane, video, geometry, settings, wake, palette) {
    Object.assign(this, {
      host,
      pane,
      video,
      geometry,
      settings: validateSpace(settings),
      wake,
      palette,
    });
    this.scene = new T.Scene();
    this.scene.background = new T.Color(palette.paper);
    this.renderer = new T.WebGLRenderer({ antialias: true, alpha: true });
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = T.PCFSoftShadowMap;
    this.renderer.shadowMap.autoUpdate = false;
    this.renderer.shadowMap.needsUpdate = true;
    this.renderer.setClearAlpha(0);
    this.renderer.domElement.className = "pov-canvas";
    host.append(this.renderer.domElement);
    this.camera = new T.PerspectiveCamera(settings.fov, 1, 0.02, 70);
    this.loader = new T.TextureLoader();
    this.loader.setCrossOrigin("anonymous");
    this.screen = makeScreenLight(geometry);
    this.body = paperBody(geometry, this.screen, settings.roomHeight);
    this.eye = vector(this.body.userData.eye);
    const target = vector(this.screen.position).sub(this.eye);
    target.y = 0;
    target.normalize();
    this.forward = target.toArray();
    this.camera.position.copy(this.eye);
    this.buildStation();
    if (settings.machinery.enabled)
      this.control = new WriterControl(this.scene, this.body, settings);
    this.buildEnvelope();
    this.buildLight();
    this.materials = new RoomMaterials(
      this.renderer,
      settings.design.materials,
    );
    this.observation.prepareReflection(
      this.envelope,
      this.eye,
      settings.maxPixels,
    );
    this.renderer.info.autoReset = false;
    this.peakDraws = 0;
    this.collection = new WriterCollection(
      this.scene,
      geometry,
      this.loader,
      settings,
    );
    this.eyes = new ObservationEyes(settings.eyes, wake);
    this.videoTexture = new T.CanvasTexture(this.eyes.canvas);
    this.videoTexture.colorSpace = T.SRGBColorSpace;
    this.videoTexture.wrapS = T.RepeatWrapping;
    this.videoTexture.repeat.x = settings.design.glass.mirrorVisitor ? -1 : 1;
    this.videoTexture.offset.x = settings.design.glass.mirrorVisitor ? 1 : 0;
    this.videoApplied = false;
    this.onVideo = () => wake();
    video.addEventListener("loadeddata", this.onVideo);
    this.observer = new ResizeObserver(() => {
      this.resize();
      wake();
    });
    this.observer.observe(host);
    this.onLoss = (e) => {
      e.preventDefault();
      this.lost = true;
      host.dataset.graphics = "lost";
    };
    this.onRestore = () => {
      this.lost = false;
      this.renderer.shadowMap.needsUpdate = true;
      if (this.observation.reflection) this.observation.reflection.dirty = true;
      delete host.dataset.graphics;
      wake();
    };
    this.renderer.domElement.addEventListener("webglcontextlost", this.onLoss);
    this.renderer.domElement.addEventListener(
      "webglcontextrestored",
      this.onRestore,
    );
  }
  addTopic(article) {
    this.topic = new WriterTopic(
      this.scene,
      this.host,
      article,
      this.geometry.table.projection,
    );
  }
  buildStation() {
    const triangles = stationTriangles(
      { ...this.geometry, cable: { ...this.geometry.cable, dynamic: true } },
      this.screen,
    );
    for (const id of new Set(triangles.map((t) => t.id))) {
      const material = new T.MeshStandardMaterial({
        color:
          id === "desk"
            ? this.palette.paper
            : id === "power-outlet"
              ? this.palette.paper
              : "#171815",
        roughness: 0.94,
        side: T.DoubleSide,
      });
      const mesh = meshTriangles(
        triangles.filter((t) => t.id === id),
        material,
      );
      mesh.name = id;
      this.scene.add(mesh);
    }
    // The live DOM is under a depth-tested aperture: geometry can cover it.
    const aperture = plane(
      this.screen.worldPolygon,
      new T.MeshBasicMaterial({
        color: "#000000",
        transparent: true,
        opacity: 0,
        blending: T.NoBlending,
        side: T.DoubleSide,
      }),
    );
    aperture.position.add(vector(this.screen.normal.map((v) => v * 0.8)));
    aperture.renderOrder = 1;
    this.scene.add(aperture);
    this.body.traverse((o) => {
      o.receiveShadow = false;
    });
    this.scene.add(this.body);
  }
  setActor(image) {
    this.actor = image;
  }
  buildEnvelope() {
    const built = buildRoomEnvelope(
      this.scene,
      this.geometry,
      this.settings,
      this.palette,
      this.control,
    );
    Object.assign(this, built);
  }
  buildLight() {
    buildRoomLight(this);
  }
  async load(snapshot, actor, crack) {
    this.setActor(actor);
    await this.collection.load(
      snapshot.collection,
      crack,
      snapshot.readerLayout,
    );
    if (this.disposed) return;
    this.update(snapshot);
    await this.materials.prepare(this.scene, this.envelope);
    if (this.disposed) return;
    this.renderer.shadowMap.needsUpdate = true;
    this.host.dataset.ready = "true";
    this.host.dataset.pieces = String(snapshot.collection.length);
    this.resize();
  }
  update(snapshot) {
    this.lamp.intensity = snapshot.lampOn ? 2.5 : 0;
    const frame = snapshot.frame?.index || 0;
    for (const [i, finger] of this.body.userData.fingers.entries())
      finger.position.y = frame % 4 === i % 4 ? 0.006 : 0;
    this.body.userData.syncFingers();
    const signature = JSON.stringify([
      frame,
      snapshot.lampOn,
      snapshot.fixture?.hidden,
      snapshot.connection?.revision,
      snapshot.fixture?.light,
      snapshot.collection.map((r) => [r.p.id, r.placement?.image]),
    ]);
    if (signature !== this.reflectionSignature) {
      this.renderer.shadowMap.needsUpdate = true;
      this.reflectionSignature = signature;
      if (this.observation.reflection) this.observation.reflection.dirty = true;
    }
    this.collection.sync(snapshot.collection, snapshot.readerLayout);
    const f = snapshot.fixture;
    if (f?.light) this.lamp.position.copy(vector(f.light));
    this.lamp.visible = !f?.hidden;
    this.lampCord.visible = !f?.hidden;
    if (!this.lampCord.geometry.attributes.position)
      this.lampCord.geometry.setFromPoints([new T.Vector3(), new T.Vector3()]);
    const cord = this.lampCord.geometry.attributes.position;
    cord.setXYZ(
      0,
      this.lamp.position.x,
      this.settings.roomHeight,
      this.lamp.position.z,
    );
    cord.setXYZ(
      1,
      this.lamp.position.x,
      this.lamp.position.y + 0.1,
      this.lamp.position.z,
    );
    cord.needsUpdate = true;
    if (this.cable && this.revision === snapshot.connection?.revision) return;
    this.revision = snapshot.connection?.revision;
    const points =
      snapshot.connection?.points || this.geometry.cable.worldPoints;
    if (this.cable) {
      this.scene.remove(this.cable);
      release(this.cable);
    }
    this.cable = new T.Mesh(
      new T.TubeGeometry(
        // Zero tangent tension follows collision-safe spans without overshooting corners.
        new T.CatmullRomCurve3(points.map(vector), false, "catmullrom", 0),
        Math.max(48, points.length),
        0.0042,
        5,
        false,
      ),
      new T.MeshStandardMaterial({ color: "#272820", roughness: 1 }),
    );
    this.cable.castShadow = true;
    this.scene.add(this.cable);
    if (this.plug) {
      this.scene.remove(this.plug);
      release(this.plug);
    }
    this.plug = new T.Mesh(
      new T.BoxGeometry(0.04, 0.048, 0.03),
      new T.MeshStandardMaterial({ color: "#292c25" }),
    );
    this.plug.position.copy(vector(points.at(-1)));
    this.scene.add(this.plug);
  }
  sampleSurfaces(points) {
    if (
      !Array.isArray(points) ||
      points.length > 32 ||
      points.some((p) => p.length !== 3 || !p.every(Number.isFinite))
    )
      throw Error("Invalid room pixel probe");
    this.renderer.render(this.scene, this.camera);
    const gl = this.renderer.getContext(),
      w = gl.drawingBufferWidth,
      h = gl.drawingBufferHeight;
    return points.map((p) => {
      const v = vector(p).project(this.camera);
      if (Math.abs(v.x) > 0.98 || Math.abs(v.y) > 0.98 || v.z < -1 || v.z > 1)
        return null;
      const x = Math.round(((v.x + 1) * w) / 2),
        y = Math.round(((v.y + 1) * h) / 2),
        bytes = new Uint8Array(36);
      gl.readPixels(x - 1, y - 1, 3, 3, gl.RGBA, gl.UNSIGNED_BYTE, bytes);
      return {
        x: (x / w) * this.host.clientWidth,
        y: (1 - y / h) * this.host.clientHeight,
        rgb: [0, 1, 2].map(
          (c) =>
            Array.from({ length: 9 }, (_, i) => bytes[i * 4 + c]).reduce(
              (a, b) => a + b,
              0,
            ) / 9,
        ),
      };
    });
  }
  resize() {
    const w = this.host.clientWidth,
      h = this.host.clientHeight;
    if (!w || !h) return;
    const scale = Math.min(
      devicePixelRatio || 1,
      Math.sqrt(
        (this.settings.maxPixels - (this.observation.reflection?.pixels || 0)) /
          (w * h),
      ),
    );
    this.renderer.setPixelRatio(scale);
    this.renderer.setSize(w, h);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }
  draw(yaw, pitch, now = 0, reduced = true) {
    if (this.lost) return;
    const dir = new T.Vector3(...headDirection(yaw, pitch, this.forward));
    this.camera.lookAt(this.eye.clone().add(dir));
    this.camera.updateMatrixWorld();
    if (
      this.observers?.update(now, this.camera, reduced) &&
      this.observation.reflection
    )
      this.observation.reflection.dirty = true;
    // Indicators use the application's frame owner, and sleep outside the view.
    this.ceiling?.update(now, pitch + this.settings.fov / 2 > 40, reduced);
    this.host.dataset.pitch = pitch.toFixed(2);
    this.topic?.draw(this.camera, dir);
    const pts = this.screen.worldPolygon.map((p) =>
      vector(p).add(vector(this.screen.normal.map((v) => v * 0.85))),
    );
    const visible = pts.every((p) => p.clone().sub(this.eye).dot(dir) > 0.03);
    this.pane.hidden = !visible;
    if (visible) {
      const w = this.host.clientWidth,
        h = this.host.clientHeight;
      const projected = pts.map((p) => {
        p.project(this.camera);
        return [((p.x + 1) * w) / 2, ((1 - p.y) * h) / 2];
      });
      this.pane.style.transform = cssProjection(
        homography(
          [
            [0, 0],
            [360, 0],
            [360, 320],
            [0, 320],
          ],
          projected,
        ),
      );
    }
    if (!this.video.hidden && this.video.readyState >= 2) {
      const towardGlass =
        dir.dot(
          new T.Vector3(0, 0, 1).transformDirection(this.envelope.matrixWorld),
        ) > 0.15;
      if (towardGlass && this.eyes.tick(this.video, now))
        this.videoTexture.needsUpdate = true;
      if (!this.videoApplied) {
        const [width, height] = this.observation.imageSize || [
          this.observation.plan.glass.width,
          this.observation.plan.glass.height,
        ];
        const uv = observationVideoUV(
          width,
          height,
          this.video.videoWidth,
          this.video.videoHeight,
          this.eye.y,
          this.settings.design.glass.mirrorVisitor,
        );
        this.videoTexture.repeat.set(...uv.repeat);
        this.videoTexture.offset.set(...uv.offset);
        this.observation.setVideo(this.videoTexture);
        this.videoApplied = true;
        if (this.screenFill) this.screenFill.intensity = 0.16;
        if (this.observation.reflection)
          this.observation.reflection.dirty = true;
        this.host.dataset.cameraWall = "live";
      }
    }
    this.renderer.setClearColor(this.palette.paper, 1);
    this.renderer.info.reset();
    const facingGlass =
      dir.dot(
        new T.Vector3(0, 0, 1).transformDirection(this.envelope.matrixWorld),
      ) > 0.35;
    if (facingGlass && !this.renderer.shadowMap.needsUpdate)
      this.observation.updateReflection(
        this.renderer,
        this.scene,
        this.camera,
        now,
      );
    this.renderer.render(this.scene, this.camera);
    this.peakDraws = Math.max(this.peakDraws, this.renderer.info.render.calls);
  }
  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    delete this.host.dataset.ready;
    delete this.host.dataset.cameraWall;
    this.collection.disposed = true;
    this.video.removeEventListener("loadeddata", this.onVideo);
    this.observer.disconnect();
    this.renderer.domElement.removeEventListener(
      "webglcontextlost",
      this.onLoss,
    );
    this.renderer.domElement.removeEventListener(
      "webglcontextrestored",
      this.onRestore,
    );
    this.topic?.dispose();
    this.observers?.dispose();
    this.observation.dispose();
    this.materials.dispose();
    this.eyes.dispose();
    release(this.scene);
    this.videoTexture.dispose();
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }
}
