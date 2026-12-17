import { WriterObservers } from "./writer-observers.mjs";
import { roomConstruction } from "./room-construction.mjs";
import { ObservationWall } from "./observation-wall.mjs";
import { roomDesignPlan } from "./room-design.mjs";
import { designFittings } from "./room-structure.mjs";
import { roomService } from "./room-service.mjs";
import { serviceLayout } from "./service-layout.mjs";
import { cameraOrigin } from "./vendor/operator-scene/screen-room-lighting.js";
import { vector } from "./writer-mesh.mjs";
import { mapRoomFinish } from "./writer-finish.mjs";
import * as T from "./vendor/three/three.module.min.js";
import { receiverFrame } from "./vendor/operator-scene/screen-room-lighting.js";
import { WriterCeiling } from "./writer-ceiling.mjs";
import { workshopLayout } from "./workshop-layout.mjs";
import { workshopMaterials } from "./workshop-materials.mjs";
import { mountChairPaper, workshopDressing } from "./workshop-dressing.mjs";

function batches(parent, parts, materials) {
  const geometry = new T.BoxGeometry(1, 1, 1),
    transform = new T.Object3D();
  for (const kind of new Set(parts.map((p) => p.material))) {
    const list = parts.filter((p) => p.material === kind),
      mesh = new T.InstancedMesh(geometry, materials[kind], list.length);
    mesh.name = "room-joints-" + kind;
    for (const [i, p] of list.entries()) {
      transform.position.set(...p.position);
      transform.scale.set(...p.size);
      transform.updateMatrix();
      mesh.setMatrixAt(i, transform.matrix);
    }
    mesh.computeBoundingSphere();
    parent.add(mesh);
  }
}
function floorContacts(scene, frame) {
  const contacts = new Map();
  frame.updateMatrixWorld(true);
  for (const child of scene.children) {
    if (!["desk", "chair"].includes(child.name)) continue;
    const p = child.geometry?.attributes.position;
    for (let i = 0; p && i < p.count; i++) {
      if (p.getY(i) > 0.04) continue;
      const v = frame.worldToLocal(new T.Vector3(p.getX(i), 0, p.getZ(i)));
      const key = Math.round(v.x * 8) + ":" + Math.round(v.z * 8);
      contacts.set(key, [v.x, v.z, 0.12]);
    }
  }
  return [...contacts.values()];
}
export function buildRoomEnvelope(scene, geometry, settings, palette, control) {
  const { roomWidth: w, roomDepth: d, roomHeight: h, environment } = settings;
  const frame = receiverFrame(geometry.table.projection);
  const wallAxis = new T.Vector3(frame.right[0], 0, -frame.right[1]),
    wallNormal = new T.Vector3(frame.front[0], 0, -frame.front[1]);
  const group = new T.Group();
  group.name = "room-envelope";
  group.position.copy(wallNormal.clone().multiplyScalar(-1.2 + w / 2));
  group.rotation.y = Math.atan2(-wallAxis.z, wallAxis.x);
  scene.add(group);
  const workshop = environment.preset === "workshop";
  group.updateWorldMatrix(true, false);
  const readerZ = group.worldToLocal(
    vector(cameraOrigin(geometry.table.projection)),
  ).z;
  const design = roomDesignPlan(w, d, h, readerZ, {
    ...settings.design,
    enabled: workshop && settings.design.enabled,
  });
  const plan = workshop
    ? workshopLayout(
        w,
        d,
        h,
        environment,
        settings.finish,
        designFittings(design, settings.design),
      )
    : null;
  const materials = workshop
    ? workshopMaterials(
        plan,
        environment,
        floorContacts(scene, group),
        settings.finish,
        frame,
      )
    : null;
  const slab = (name, size, pos, color, material) => {
    const mesh = new T.Mesh(
      new T.BoxGeometry(...size),
      material ||
        new T.MeshStandardMaterial({
          color,
          roughness: 1,
          emissive: color,
          emissiveIntensity: 0.65,
        }),
    );
    mesh.name = name;
    mesh.position.set(...pos);
    mesh.receiveShadow = true;
    group.add(mesh);
    return mesh;
  };
  // Surface coordinates stay identical to the source room and its art plane.
  const floor = slab(
    "floor",
    [d, 0.06, w],
    [0, -0.03, 0],
    palette.paper,
    materials?.floor,
  );
  const observers = settings.observers.enabled
    ? new WriterObservers(group, settings, readerZ)
    : null;
  let ceiling = null;
  if (settings.ceiling.enabled)
    ceiling = new WriterCeiling(
      group,
      settings,
      [
        control?.exclusion(group),
        ...(observers?.hardware.reservations || []),
      ].filter(Boolean),
    );
  else
    slab(
      "ceiling",
      [d, 0.06, w],
      [0, h + 0.03, 0],
      palette.paper,
      materials?.wall,
    );
  const walls = [
    slab(
      "backdrop",
      [d, h, 0.06],
      [0, h / 2, -w / 2 - 0.03],
      palette.paper,
      materials?.wall,
    ),
    slab(
      "end-wall",
      [0.06, h, w],
      [-d / 2 - 0.03, h / 2, 0],
      palette.paper,
      materials?.wall,
    ),
    slab(
      "end-wall",
      [0.06, h, w],
      [d / 2 + 0.03, h / 2, 0],
      palette.paper,
      materials?.wall,
    ),
  ];
  const observation = new ObservationWall(group, design, settings.design.glass);
  const glass = observation.image;
  const construction = roomConstruction(
    group,
    design,
    settings.design,
    control,
  );
  let dressing = null,
    service = null;
  const chairPaper =
    workshop && settings.floorPaper
      ? mountChairPaper(scene, settings.floorPaper)
      : null;
  if (workshop) {
    for (const mesh of [floor, ...walls])
      mapRoomFinish(mesh, frame, settings.finish);
    batches(group, plan.structure, materials);
    dressing = workshopDressing(group, plan, environment.seed);

    service = roomService(
      group,
      serviceLayout(w, d, readerZ, environment.service),
      settings.finish,
    );
  }
  return {
    envelope: group,
    observers,
    glass,
    observation,
    design,
    ceiling,
    wallAxis,
    wallNormal,
    environmentDiagnostics: {
      design,
      construction: construction.parts,
      preset: environment.preset,
      finish: workshop ? settings.finish : null,
      dimensions: [d, h, w],
      structure: plan?.structure || [],
      waste: dressing?.contacts || [],
      chairPaper,
      service: service?.plan || null,
      surfaces: [floor, ...walls].map((m) => ({
        name: m.name,
        emission:
          m.material.emissive.getHex() === 0 ? 0 : m.material.emissiveIntensity,
        mapSize: m.material.map?.image.width || 0,
      })),
      wallPlane: -1.2,
      screenPlane: w / 2,
      floorY: 0,
    },
  };
}
