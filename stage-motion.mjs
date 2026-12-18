import { isArchiveArtwork } from "./archive-artwork-path.mjs";
import { attachmentBody, validateRig } from "./attachment-body.mjs";
import { sourceDestination } from "./art-sources.mjs";
import {
  validatePresentation,
  MOUNT_DENSITIES,
  MOUNT_TYPES,
} from "./artwork-presentation.mjs";
// A motorized fly line plus a damped hanging body. SI-like units; fixed simulation step.
// Frames have two attachment points; paper adds a flexible lower edge, not frame wobble.
import { MATERIALS } from "./stage-materials.mjs";
export { MATERIALS } from "./stage-materials.mjs";
export const MOTION_DEFAULTS = Object.freeze({
  speedScale: 1,
  swayScale: 1,
  flexScale: 0.8,
});
export const BODY_DEFAULTS = Object.freeze({
  wallWidthM: 2.4,
  frameBorderM: 0.025,
  doubleLineStiffness: 24,
});
// These are dimensions of the displayed reproduction/prop, not the original museum object.
export function deriveBody(prop, settings = BODY_DEFAULTS) {
  const profile = MATERIALS[prop.material],
    options = { ...BODY_DEFAULTS, ...settings },
    explicit = prop.physics || {};
  const border = prop.material === "frame" ? options.frameBorderM : 0;
  const width = explicit.widthM ?? (options.wallWidthM * prop.width) / 100;
  const height =
    explicit.heightM ??
    (prop.presentation?.ratio
      ? width / prop.presentation.ratio
      : (Math.max(0.01, width - 2 * border) * prop.imageHeight) /
          prop.imageWidth +
        2 * border);
  const ellipse = ["oval", "circle"].includes(prop.presentation?.shape);
  const area =
    width * height * (prop.rig?.surfaceFraction ?? (ellipse ? Math.PI / 4 : 1));
  const a = width / 2,
    b = height / 2;
  const perimeter = ellipse
    ? Math.PI * (3 * (a + b) - Math.sqrt((3 * a + b) * (a + 3 * b)))
    : 2 * (width + height);
  const density =
    prop.material === "frame"
      ? MOUNT_DENSITIES[prop.presentation?.finish] || profile
      : profile;
  const mass =
    explicit.massKg ??
    Math.max(
      0.004,
      (density.surfaceDensity +
        (prop.presentation?.glazing === "glass" ? 2.5 : 0)) *
        area +
        density.edgeDensity * perimeter,
    );
  const attached = prop.rig ? attachmentBody(prop.rig, width, height) : null;
  const suspension =
    attached?.suspension ?? explicit.suspensionPoints ?? profile.suspension;
  const pivotToCenter = attached?.pivotToCenter ?? height / 2,
    span = suspension === 2 ? (attached?.span ?? width * 0.54) : 0;
  const bodyWidth = attached?.occupiedWidth ?? width,
    bodyHeight = attached?.occupiedHeight ?? height;
  const inertia =
    (mass *
      (bodyWidth * bodyWidth +
        bodyHeight * bodyHeight +
        (attached?.depth || 0) ** 2)) /
      (ellipse ? 16 : 12) +
    mass * pivotToCenter * pivotToCenter;
  const restoring =
    mass * 9.81 * pivotToCenter + options.doubleLineStiffness * span * span;
  return {
    width,
    height,
    ...(attached ? { restAngle: attached.restAngle } : {}),
    mass,
    suspension,
    pivotToCenter,
    span,
    inertia,
    restoring,
    area,
    flexibility:
      prop.mount === "object" || (prop.rig && prop.rig.profile !== "sheet")
        ? 0
        : profile.flexibility,
  };
}
export class StageMotion {
  constructor(
    material = "frame",
    {
      visible = false,
      reduced = false,
      width = 0.8,
      height = 0.65,
      bias = 0.035,
      settings = MOTION_DEFAULTS,
      body,
    } = {},
  ) {
    if (!MATERIALS[material]) throw Error("Unknown stage material");
    this.settings = { ...MOTION_DEFAULTS, ...settings };
    this.p = MATERIALS[material];
    this.body =
      body ||
      deriveBody({
        material,
        width: (width / BODY_DEFAULTS.wallWidthM) * 100,
        imageWidth: width,
        imageHeight: height,
        physics: { widthM: width, heightM: height },
      });
    this.width = this.body.width;
    this.height = this.body.height;
    this.bias = bias;
    this.reduced = reduced;
    this.position = visible ? 1 : 0;
    this.target = this.position;
    this.velocity = 0;
    this.angle = 0;
    this.omega = 0;
    this.flex = 0;
    this.flexVelocity = 0;
    this.accumulator = 0;
  }
  setTarget(visible) {
    this.target = visible ? 1 : 0;
    if (this.reduced) this.park();
  }
  setReduced(value) {
    this.reduced = value;
    if (value) this.park();
  }
  nudge(angularSpeed) {
    if (this.reduced || this.target !== 1 || this.moving) return false;
    this.omega = angularSpeed;
    return true;
  }
  park() {
    this.position = this.target;
    this.velocity =
      this.angle =
      this.omega =
      this.flex =
      this.flexVelocity =
      this.accumulator =
        0;
  }
  get moving() {
    return (
      Math.abs(this.position - this.target) > 0.0003 ||
      Math.abs(this.velocity) > 0.002 ||
      Math.abs(this.angle) > 0.0005 ||
      Math.abs(this.omega) > 0.002 ||
      Math.abs(this.flex) > 0.001 ||
      Math.abs(this.flexVelocity) > 0.003
    );
  }
  advance(dt) {
    if (this.reduced || !this.moving) return this.snapshot();
    const h = 1 / 240,
      p = this.p,
      b = this.body;
    this.accumulator += Math.max(0, Math.min(0.1, dt));
    while (this.accumulator >= h) {
      const requested =
        b.mass *
        (p.frequency * p.frequency * (this.target - this.position) -
          2 * p.liftDamping * p.frequency * this.velocity);
      const acceleration =
        Math.max(-p.forceLimit, Math.min(p.forceLimit, requested)) / b.mass;
      const oldVelocity = this.velocity,
        maxSpeed = p.maxSpeed * this.settings.speedScale;
      this.velocity = Math.max(
        -maxSpeed,
        Math.min(maxSpeed, this.velocity + acceleration * h),
      );
      this.position += this.velocity * h;
      // Fixed cable/air loading does not grow with mass: a heavier identical body swings less.
      const actualAcceleration = (this.velocity - oldVelocity) / h;
      const direction = Math.sign(this.bias) || 1;
      const drive =
        actualAcceleration *
        (p.coupling * b.area + p.lineTug * Math.min(1, b.width / 0.3)) *
        b.pivotToCenter *
        direction *
        this.settings.swayScale;
      const damping = 2 * p.angularDamping * Math.sqrt(b.restoring * b.inertia);
      this.omega +=
        ((-b.restoring * Math.sin(this.angle) + drive - damping * this.omega) /
          b.inertia) *
        h;
      this.angle += this.omega * h;
      this.flexVelocity +=
        (b.flexibility * this.settings.flexScale * this.velocity * 8 -
          30 * this.flex -
          5 * this.flexVelocity) *
        h;
      this.flex += this.flexVelocity * h;
      this.accumulator -= h;
    }
    if (!this.moving) this.park();
    return this.snapshot();
  }
  snapshot() {
    return {
      position: this.position,
      velocity: this.velocity,
      angle: this.angle,
      omega: this.omega,
      flex: this.flex,
      target: this.target,
      moving: this.moving,
    };
  }
}
export function validateStage(config) {
  for (const key of ["hoverDelayMs", "hideDelayMs"])
    if (
      !Number.isFinite(config.interaction?.[key]) ||
      config.interaction[key] < 0 ||
      config.interaction[key] > 1000
    )
      throw Error("Invalid artwork interaction timing");
  for (const prop of Object.values(config.inventory || {}))
    if (
      prop.displayTitle !== undefined &&
      (typeof prop.displayTitle !== "string" || !prop.displayTitle.trim())
    )
      throw Error("Invalid artwork display title");

  if (
    !config ||
    !Number.isFinite(config.settleDelayMs) ||
    config.settleDelayMs < 0 ||
    config.settleDelayMs > 3000 ||
    !config.inventory ||
    !config.sets?.landing
  )
    throw Error("Invalid wall stage");
  if (
    config.selection?.metric !== "visible-text-area" ||
    Object.keys(config.selection).some((key) => key !== "metric") ||
    config.settleDelayMs !== 0
  )
    throw Error("Wall selection follows visible text without a dwell timer");
  const sway = config.idleSway;
  if (
    sway !== undefined &&
    (!sway ||
      !config.sets.landing.includes(sway.propId) ||
      ![sway.firstAfterMs, sway.intervalMs, sway.angularSpeed].every(
        (value) => Number.isFinite(value) && value > 0,
      ))
  )
    throw Error("Invalid idle artwork sway");
  for (const [key, value] of Object.entries(config.motion || {}))
    if (
      !(key in MOTION_DEFAULTS) ||
      !Number.isFinite(value) ||
      value < 0 ||
      value > 2
    )
      throw Error("Invalid stage motion");
  if (config.motion?.speedScale === 0)
    throw Error("Stage movement must be able to finish");
  for (const [key, value] of Object.entries(config.physics || {}))
    if (!(key in BODY_DEFAULTS) || !Number.isFinite(value) || value <= 0)
      throw Error("Invalid stage dimensions");
  for (const [id, p] of Object.entries(config.inventory)) {
    sourceDestination(id, p);
    validateRig(p.rig);
    if (config.scope === "about" && !p.rig)
      throw Error("About artwork requires a source-local attachment rig");
    if (
      p.viewerSrc !== undefined &&
      (((!/^assets\/[a-z/-]+\.(jpg|png)$/.test(p.viewerSrc) ||
        p.viewerSrc !== p.originalSrc) &&
        !isArchiveArtwork(p.viewerSrc)) ||
        ![p.viewerWidth, p.viewerHeight].every(
          (n) => Number.isInteger(n) && n > 0,
        ))
    )
      throw Error("Invalid local original viewer source");
    validatePresentation(p.presentation);
    for (const [key, value] of Object.entries(p.physics || {}))
      if (
        !["widthM", "heightM", "massKg", "suspensionPoints"].includes(key) ||
        !Number.isFinite(value) ||
        value <= 0 ||
        (key === "suspensionPoints" && ![1, 2].includes(value))
      )
        throw Error("Invalid body measurement: " + id);
    if (
      p.physics?.widthM &&
      p.physics.heightM &&
      Math.abs(
        p.physics.widthM / p.physics.heightM / (p.imageWidth / p.imageHeight) -
          1,
      ) > 0.15
    )
      throw Error("Physical dimensions disagree with image aspect ratio");
    if (
      (p.physics?.widthM && !p.physics.heightM) ||
      (p.physics?.heightM && !p.physics.widthM)
    )
      throw Error("Body dimensions must be supplied as a pair");
    if (p.mount && !MOUNT_TYPES.includes(p.mount))
      throw Error("Invalid stage mount");
    if (
      !/^[a-z0-9-]+$/.test(id) ||
      !MATERIALS[p.material] ||
      (!/^assets\/[a-z/-]+\.(png|jpg|svg)$/.test(p.src) &&
        !isArchiveArtwork(p.src)) ||
      (p.mobileSrc !== undefined &&
        (!isArchiveArtwork(p.src) ||
          !isArchiveArtwork(p.mobileSrc) ||
          !p.mobileSrc.endsWith(".webp"))) ||
      !p.credit ||
      !p.relation ||
      !Number.isInteger(p.imageWidth) ||
      p.imageWidth < 1 ||
      !Number.isInteger(p.imageHeight) ||
      p.imageHeight < 1 ||
      ![p.x, p.y, p.width, p.tilt].every(Number.isFinite) ||
      p.width < (p.mount === "object" ? 2 : 5) ||
      p.width > 70 ||
      p.x < 0 ||
      p.x + p.width > 100 ||
      p.y < 0 ||
      p.y > 90
    )
      throw Error("Invalid stage prop: " + id);
  }
  for (const [key, ids] of Object.entries(config.sets))
    if (
      !Array.isArray(ids) ||
      (!ids.length && !(config.scope === "topics" && key === "landing")) ||
      ids.length > 8 ||
      new Set(ids).size !== ids.length ||
      ids.some((id) => !config.inventory[id])
    )
      throw Error("Invalid stage set");
  return config;
}
