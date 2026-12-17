import * as T from "./vendor/three/three.module.min.js";
import { unprojectAtDepth } from "./vendor/operator-scene/screen-room-lighting.js";
import { vector } from "./writer-mesh.mjs";
export function buildRoomLight(room) {
  const { scene, geometry, settings } = room;
  const workshop = settings.environment.preset === "workshop";
  scene.add(
    new T.HemisphereLight(
      "#ffffff",
      workshop ? "#eeeeee" : "#ffffff",
      workshop ? settings.environment.ambient : 2.3,
    ),
  );
  const daylight = new T.DirectionalLight(
    "#ffffff",
    workshop ? settings.environment.keyLight : 0.6,
  );
  if (workshop) {
    daylight.position.copy(
      room.envelope.localToWorld(
        new T.Vector3(
          -settings.roomDepth / 2 + 0.36,
          settings.roomHeight - 0.38,
          0,
        ),
      ),
    );
    daylight.target.position.copy(room.envelope.position);
    scene.add(daylight.target);
  } else daylight.position.set(1, 5, 4);
  daylight.castShadow = true;
  daylight.shadow.mapSize.set(1024, 1024);
  const span = workshop
    ? Math.hypot(settings.roomWidth, settings.roomDepth) / 2
    : 4;
  Object.assign(daylight.shadow.camera, {
    left: -span,
    right: span,
    top: span,
    bottom: -span,
    near: 0.1,
    far: workshop ? 45 : 20,
  });
  daylight.shadow.bias = -0.0003;
  daylight.shadow.normalBias = 0.012;
  scene.add(daylight);
  if (workshop) {
    const fill = new T.DirectionalLight("#ffffff", 0.08);
    fill.position.copy(
      room.envelope.localToWorld(
        new T.Vector3(
          settings.roomDepth / 2 - 0.36,
          settings.roomHeight - 0.38,
          0,
        ),
      ),
    );
    fill.target.position.copy(room.envelope.position);
    scene.add(fill, fill.target);
    room.screenFill = new T.DirectionalLight("#c6d5d3", 0);
    room.screenFill.position.copy(
      room.envelope.localToWorld(
        new T.Vector3(0, 1.2, settings.roomWidth / 2 - 0.4),
      ),
    );
    room.screenFill.target.position.copy(room.envelope.position);
    scene.add(room.screenFill, room.screenFill.target);
  }
  room.shadowSpan = span;
  room.lamp = new T.PointLight("#fff4d9", 2.5, 9, 2);
  room.lamp.position.copy(
    vector(unprojectAtDepth([468, 148], 1900, geometry.table.projection)),
  );
  room.lamp.castShadow = true;
  room.lamp.shadow.mapSize.set(512, 512);
  room.lamp.shadow.camera.near = 0.05;
  room.lamp.shadow.camera.far = 9;
  room.lamp.shadow.normalBias = 0.012;
  scene.add(room.lamp);
  const b = new T.Mesh(
    new T.SphereGeometry(0.045, 16, 12),
    new T.MeshStandardMaterial({
      color: "#ede6c7",
      emissive: "#ffe7aa",
      emissiveIntensity: 0.6,
      roughness: 0.25,
    }),
  );
  b.scale.y = 1.35;
  room.lamp.add(b);
  const socket = new T.Mesh(
    new T.CylinderGeometry(0.022, 0.025, 0.06, 12),
    new T.MeshStandardMaterial({
      color: "#676454",
      metalness: 0.5,
      roughness: 0.65,
    }),
  );
  socket.position.y = 0.08;
  room.lamp.add(socket);
  room.lampCord = new T.Line(
    new T.BufferGeometry(),
    new T.LineBasicMaterial({ color: "#6c685c" }),
  );
  scene.add(room.lampCord);
}
