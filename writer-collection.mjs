import * as T from "./vendor/three/three.module.min.js";
import { plane } from "./writer-mesh.mjs";
import { readerWallPoint } from "./writer-space.mjs";
import { WriterPrinter } from "./writer-machinery.mjs";
import {
  receiverFrame,
  unprojectAtDepth,
} from "./vendor/operator-scene/screen-room-lighting.js";

const emptyQuad = () => Array.from({ length: 4 }, () => [0, 0, 0]);
function setQuad(mesh, points) {
  const positions = mesh.geometry.attributes.position;
  points.forEach((p, i) => positions.setXYZ(i, ...p));
  positions.needsUpdate = true;
  mesh.geometry.computeVertexNormals();
}
function segment(scene, color = "#7d7769") {
  const line = new T.Line(
    new T.BufferGeometry().setFromPoints([new T.Vector3(), new T.Vector3()]),
    new T.LineBasicMaterial({ color }),
  );
  line.frustumCulled = false;
  line.userData.glassReflection = true;
  scene.add(line);
  return line;
}
function setLine(line, start, end) {
  const points = line.geometry.attributes.position;
  points.setXYZ(0, ...start);
  points.setXYZ(1, ...end);
  points.needsUpdate = true;
}
// Source rig geometry is authoritative. POV projects it; it does not arrange it again.
export class WriterCollection {
  constructor(scene, geometry, loader, settings) {
    Object.assign(this, { scene, geometry, loader, settings });
    this.items = new Map();
    this.group = new T.Group();
    scene.add(this.group);
    if (settings.machinery.enabled)
      this.printer = new WriterPrinter(
        this.group,
        geometry.table.projection.azimuth,
        {
          ...settings.machinery,
          roomHeight:
            settings.design?.enabled &&
            settings.environment.preset === "workshop"
              ? settings.roomHeight
              : null,
          palette:
            settings.design?.enabled &&
            settings.environment.preset === "workshop"
              ? settings.design.apparatus
              : null,
        },
      );
  }
  sync(records, layout) {
    this.layout = layout;
    const anchors = [];
    for (const { p, wall, placement } of records) {
      const item = this.items.get(p.id);
      if (!item || !placement) continue;
      const at = (point) =>
          readerWallPoint(
            { x: wall.left + point.x, y: wall.top + point.y },
            layout,
            this.geometry.table.projection,
          ),
        image = placement.image.map(at),
        carrier = placement.carrier.map(at),
        contacts = placement.contacts.map(at);
      item.image = image;
      item.carrier = carrier;
      setQuad(item.artwork, image);
      item.rims.forEach((rim, i) => {
        const j = (i + 1) % 4;
        setQuad(rim, [carrier[i], carrier[j], image[j], image[i]]);
      });
      const right = new T.Vector3(...carrier[1])
          .sub(new T.Vector3(...carrier[0]))
          .normalize(),
        up = new T.Vector3(...carrier[0])
          .sub(new T.Vector3(...carrier[3]))
          .normalize(),
        normal = new T.Vector3().crossVectors(right, up).normalize(),
        rotation = new T.Matrix4().makeBasis(right, up, normal);
      item.pegs.forEach((peg, i) => {
        peg.position.set(...contacts[i]);
        peg.quaternion.setFromRotationMatrix(rotation);
      });
      placement.strings.forEach((cord, i) => {
        const start = at(cord.start),
          end = at(cord.end);
        if (this.printer) {
          anchors.push(start);
          setLine(item.cords[i], start, end);
          return;
        }
        // Without machinery, continue the existing direction to the room ceiling.
        const t =
          Math.abs(start[1] - end[1]) < 1e-8
            ? 0
            : (this.settings.roomHeight - end[1]) / (start[1] - end[1]);
        const ceiling = end.map((value, k) => value + (start[k] - value) * t);
        ceiling[1] = this.settings.roomHeight;
        setLine(item.cords[i], ceiling, end);
      });
      item.bridle.forEach((line, i) =>
        setLine(line, at(placement.strings[0].end), contacts[i]),
      );
    }
    this.printer?.sync(anchors);
  }
  async load(records, crack, layout) {
    const pending = records.map(async ({ p, placement }) => {
      const tex = await this.loader.loadAsync(p.src);
      if (this.disposed) {
        tex.dispose();
        return;
      }
      tex.colorSpace = T.SRGBColorSpace;
      const artwork = plane(
        emptyQuad(),
        new T.MeshStandardMaterial({
          map: tex,
          side: T.DoubleSide,
          transparent: true,
          alphaTest: 0.08,
          roughness: 0.95,
        }),
      );
      artwork.frustumCulled = false;
      artwork.userData.glassReflection = true;
      this.group.add(artwork);
      const rims = [];
      if (p.mount === "frame") {
        const material = new T.MeshStandardMaterial({
          color: "#514d41",
          roughness: 0.9,
          side: T.DoubleSide,
        });
        for (let i = 0; i < 4; i++) {
          const rim = plane(emptyQuad(), material);
          rim.frustumCulled = false;
          this.group.add(rim);
          rims.push(rim);
        }
      }
      const pegs = placement.contacts.map((_, i) => {
        const peg = new T.Mesh(
          new T.BoxGeometry(0.023, 0.036, 0.007),
          new T.MeshStandardMaterial({
            color:
              p.rig?.contacts[i]?.hardware === "tape" ? "#b3a078" : "#59564c",
            roughness: 0.9,
          }),
        );
        this.group.add(peg);
        return peg;
      });
      this.items.set(p.id, {
        artwork,
        rims,
        pegs,
        cords: placement.strings.map(() => segment(this.group)),
        bridle:
          p.rig?.suspension === "bridle"
            ? placement.contacts.map(() => segment(this.group, "#a99a75"))
            : [],
      });
    });
    if (crack) pending.push(this.loadCrack(crack));
    await Promise.all(pending);
    if (!this.disposed) this.sync(records, layout);
  }
  async loadCrack(crack) {
    const tex = await this.loader.loadAsync(crack);
    if (this.disposed) {
      tex.dispose();
      return;
    }
    const CrackMaterial =
      this.settings.environment.preset === "workshop"
        ? T.MeshStandardMaterial
        : T.MeshBasicMaterial;
    const camera = this.geometry.table.projection,
      axes = receiverFrame(camera),
      origin = unprojectAtDepth([230, 0], 2100, camera),
      at = (x, y) => [
        origin[0] + axes.right[0] * x + axes.front[0],
        origin[1] + axes.right[1] * x + axes.front[1],
        y,
      ];
    this.group.add(
      plane(
        [at(450, 880), at(590, 880), at(590, 400), at(450, 400)],
        new CrackMaterial({
          map: tex,
          transparent: true,
          depthWrite: false,
          side: T.DoubleSide,
        }),
      ),
    );
  }
  get diagnostics() {
    return {
      layout: this.layout,
      printer: this.printer?.diagnostics || null,
      pieces: [...this.items].map(([id, item]) => ({
        id,
        image: item.image,
        carrier: item.carrier,
        cords: item.cords.map((c) =>
          Array.from({ length: 2 }, (_, i) =>
            new T.Vector3()
              .fromBufferAttribute(c.geometry.attributes.position, i)
              .toArray(),
          ),
        ),
        renderedImage: Array.from({ length: 4 }, (_, i) =>
          new T.Vector3()
            .fromBufferAttribute(item.artwork.geometry.attributes.position, i)
            .toArray(),
        ),
      })),
    };
  }
}
