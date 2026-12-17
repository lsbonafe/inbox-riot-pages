import {
  unprojectAtDepth,
  projectWorld,
  receiverFrame,
  add,
  mul,
} from "./vendor/operator-scene/screen-room-lighting.js";

export function artworkLayout(rect, width, height) {
  if (
    !(rect.width > 0) ||
    !Number.isFinite(rect.top) ||
    width <= 0 ||
    height <= 0
  )
    return null;
  const scale = rect.width / 724;
  return {
    width,
    height,
    left: rect.left,
    top: rect.top,
    size: rect.width,
    scale,
    bottom: height - rect.bottom,
    lamp: { x: rect.left + 468 * scale, y: rect.top + 148 * scale },
  };
}
export function lightRig(layout, geometry) {
  const camera = geometry.table.projection,
    axes = receiverFrame(camera),
    unitsPerMeter = geometry.table.height / 0.75;
  const pivot = unprojectAtDepth(
    [468, (-120 - layout.top) / layout.scale],
    1900,
    camera,
  );
  const destination = unprojectAtDepth([468, 148], 1900, camera);
  const length = (pivot[2] - destination[2]) / unitsPerMeter;
  if (!(length > 0.32))
    throw Error("The hanging light needs space below its offscreen anchor.");
  return {
    camera,
    axes,
    unitsPerMeter,
    pivot,
    length,
    metersToCss: ((unitsPerMeter * camera.focalLength) / 1900) * layout.scale,
  };
}
export function fixtureAt(layout, rig, state) {
  const light = add(
    rig.pivot,
    add(mul(rig.axes.right, state.x * rig.unitsPerMeter), [
      0,
      0,
      -state.y * rig.unitsPerMeter,
    ]),
  );
  const point = projectWorld(light, rig.camera),
    x = layout.left + point[0] * layout.scale,
    y = layout.top + point[1] * layout.scale;
  const tip = {
    x: x - 63 * layout.scale * Math.sin(state.angle),
    y: y - 63 * layout.scale * Math.cos(state.angle),
  };
  const anchor = { x: layout.lamp.x, y: -120 },
    dx = tip.x - anchor.x,
    dy = tip.y - anchor.y;
  const slack =
    state.tension < 0.1
      ? Math.min(
          8,
          Math.max(0, state.reel - Math.hypot(state.x, state.y)) *
            rig.metersToCss *
            1.5,
        )
      : 0;
  const path =
    slack > 0
      ? `M ${anchor.x} ${anchor.y} C ${anchor.x + dx * 0.6} ${anchor.y + dy * 0.6} ${tip.x - dx * 0.12 + slack} ${tip.y - dy * 0.12} ${tip.x} ${tip.y}`
      : `M ${anchor.x} ${anchor.y} L ${tip.x} ${tip.y}`;
  return {
    light,
    x,
    y,
    tip,
    anchor,
    path,
    hidden: state.phase === "retracted",
  };
}
export function themeMix(darkness, theme, progress, dt, reduced = false) {
  if (reduced) return theme === "dark" ? 1 : 0;
  const t = (progress - 0.05) / 0.8,
    fade = progress <= 0.05 ? 0 : progress >= 0.85 ? 1 : t * t * (3 - 2 * t);
  const desired = theme === "dark" ? 1 : fade;
  const next =
    darkness +
    (desired - darkness) *
      (1 - Math.exp(-Math.max(0, Math.min(dt, 0.1)) / 0.15));
  return Math.abs(desired - next) < 0.0001 ? desired : next;
}
