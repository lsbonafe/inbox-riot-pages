import {
  add3,
  sub3,
  mul3,
  cameraAxes,
  cableDepth,
  resampleCable,
  cableColliders,
  pushOutOfBox,
  plugBasis,
} from "./cable-geometry.mjs";
import { ART_METRES_PER_UNIT, validateRoomFinish } from "./room-finish.mjs";
/** @typedef {import('./cable-geometry.mjs').V3} V3 */
/** @typedef {{enabled:boolean,restPose:string,particles:number,iterations:number,stretchCompliance:number,bendCompliance:number,drag:number,tipMassRatio:number,snapRadiusPx:number,grabSizePx:number}} CableSettings */
/** @param {CableSettings} s */
export function validateCableSettings(s) {
  if (!s || typeof s.enabled !== "boolean" || typeof s.restPose !== "string")
    throw Error("Invalid power cable settings");
  for (const [
    key,
    min,
    max,
  ] of /** @type{Array<[keyof CableSettings,number,number]>} */ ([
    ["particles", 24, 64],
    ["iterations", 4, 16],
    ["stretchCompliance", 0, 0.00001],
    ["bendCompliance", 0, 0.01],
    ["drag", 0.1, 10],
    ["tipMassRatio", 1, 20],
    ["snapRadiusPx", 16, 40],
    ["grabSizePx", 44, 64],
  ])) {
    const value = s[key];
    if (
      typeof value !== "number" ||
      !Number.isFinite(value) ||
      value < min ||
      value > max
    )
      throw Error("Invalid cable setting: " + key);
  }
  if (!Number.isInteger(s.particles) || !Number.isInteger(s.iterations))
    throw Error("Cable counts must be integers");
  return s;
}
/** @typedef {Parameters<typeof cableColliders>[0] & {table:{projection:import('./cable-geometry.mjs').Camera},cable:{worldPoints:V3[],restPoints?:V3[],worldRadius:number,outlet:{center:V3,wallDepth:number,plugDepth:number}}}} Geometry */
export class CableMotion {
  /** @param {Geometry} geometry @param {CableSettings} settings @param {import('./room-finish.mjs').RoomFinish|null} [finish] */
  constructor(geometry, settings, finish = null) {
    this.settings = validateCableSettings(settings);
    this.geometry = geometry;
    this.camera = geometry.table.projection;
    this.unitsPerMeter = geometry.table.height / 0.75;
    this.socket = add3(
      geometry.cable.outlet.center,
      mul3(cameraAxes(this.camera).front, geometry.cable.outlet.plugDepth),
    );
    const source = geometry.cable.worldPoints.map((p) => [...p]);
    source.push(this.socket);
    this.points = resampleCable(source, settings.particles);
    if (finish) validateRoomFinish(finish);
    // One segment of headroom keeps interpolated spans clear of the trim's top corner.
    const span = Math.max(
      ...this.points
        .slice(1)
        .map((p, i) => Math.hypot(...sub3(p, this.points[i]))),
    );
    this.skirting = finish?.enabled
      ? {
          height: finish.skirtingHeight / ART_METRES_PER_UNIT + span,
          depth: finish.skirtingDepth / ART_METRES_PER_UNIT,
        }
      : null;
    for (const p of this.points.slice(1, -1))
      this.clearSkirting(p, geometry.cable.worldRadius);
    this.previous = this.points.map((p) => [...p]);
    this.anchor = [...this.points[0]];
    this.boxes = cableColliders(geometry);
    this.lengths = this.points
      .slice(1)
      .map((p, i) => Math.hypot(...sub3(p, this.points[i])));
    this.bends = this.points
      .slice(2)
      .map((p, i) => Math.hypot(...sub3(p, this.points[i])));
    this.length = this.lengths.reduce((a, b) => a + b, 0);
    this.stretch = new Float64Array(settings.particles - 1);
    this.bend = new Float64Array(settings.particles - 2);
    this.connected = true;
    this.docking = false;
    this.dockSeconds = 0;
    this.asleep = true;
    /** @type{V3|null} */ this.dragTarget = null;
    this.accumulator = 0;
    this.stillFrames = 0;
    this.revision = 0;
    this.reduced = false;
  }
  disconnect() {
    if (!this.connected) return;
    this.connected = false;
    this.wake();
  }
  settleUnplugged() {
    if (!this.connected) return false;
    this.disconnect();
    const rest = this.geometry.cable.restPoints;
    if (rest) {
      const sameParticleCount = rest.length === this.points.length;
      this.points = sameParticleCount
        ? rest.map((p) => [...p])
        : resampleCable(rest, this.settings.particles);
      this.pin();
      this.previous = this.points.map((p) => [...p]);
      this.accumulator = 0;
      if (sameParticleCount) {
        this.asleep = true;
        this.revision++;
        return true;
      }
    }
    this.settle();
    return true;
  }
  connect({ preserveMotion = false } = {}) {
    this.connected = true;
    this.docking = false;
    this.dragTarget = null;
    this.pin();
    // Keyboard reconnection may start far away; pointer insertion keeps rope momentum.
    if (!preserveMotion) this.previous = this.points.map((p) => [...p]);
    this.wake();
  }
  tryConnect() {
    if (
      Math.hypot(...sub3(this.points[this.points.length - 1], this.socket)) >
      this.geometry.cable.outlet.plugDepth
    )
      return false;
    this.connect({ preserveMotion: true });
    return true;
  }
  dock() {
    this.docking = true;
    this.dockSeconds = 0;
    this.dragTarget = [...this.socket];
    this.wake();
  }
  /** @param {V3} p */
  grab(p) {
    this.disconnect();
    this.docking = false;
    this.dragTarget = [...p];
    this.wake();
  }
  /** @param {V3} p */
  move(p) {
    if (!this.dragTarget) return;
    const offset = sub3(p, this.anchor),
      distance = Math.hypot(...offset);
    this.dragTarget =
      distance > this.length * 0.98
        ? add3(this.anchor, mul3(offset, (this.length * 0.98) / distance))
        : [...p];
    this.dragTarget[2] = Math.max(6, this.dragTarget[2]);
    this.wake();
  }
  release() {
    this.docking = false;
    this.dragTarget = null;
    this.wake();
  }
  wake() {
    this.asleep = false;
    this.stillFrames = 0;
  }
  pin() {
    this.points[0] = [...this.anchor];
    this.previous[0] = [...this.anchor];
    if (this.connected) {
      this.points[this.points.length - 1] = [...this.socket];
      this.previous[this.points.length - 1] = [...this.socket];
    }
  }
  /** @param {number} i */
  weight(i) {
    return i === 0 ||
      (i === this.points.length - 1 && (this.connected || this.dragTarget))
      ? 0
      : i === this.points.length - 1
        ? 1 / this.settings.tipMassRatio
        : 1;
  }
  /** @param {number} a @param {number} b @param {number} rest @param {number} alpha @param {Float64Array} lambda @param {number} k */
  constrain(a, b, rest, alpha, lambda, k) {
    const x = this.points[a],
      y = this.points[b],
      d = sub3(y, x),
      length = Math.hypot(...d),
      wa = this.weight(a),
      wb = this.weight(b);
    if (!length || (!wa && !wb)) return;
    const correction =
      (-(length - rest) - alpha * lambda[k]) / (wa + wb + alpha);
    lambda[k] += correction;
    for (let axis = 0; axis < 3; axis++) {
      const v = (d[axis] / length) * correction;
      x[axis] -= wa * v;
      y[axis] += wb * v;
    }
  }
  /** @param {number} i */
  floorHeight(i) {
    if (i !== this.points.length - 1) return this.geometry.cable.worldRadius;
    const basis = plugBasis(this.points, this.camera);
    return Math.max(
      5,
      Math.abs(basis.up[2]) * 6 +
        Math.abs(basis.right[2]) * 5 +
        Math.abs(basis.front[2]) * 3,
    );
  }
  /** @param {V3} p @param {number} radius */
  clearSkirting(p, radius) {
    if (!this.skirting || p[2] > this.skirting.height + radius) return;
    const overlap =
      cableDepth(p, this.camera) -
      (this.geometry.cable.outlet.wallDepth - this.skirting.depth - radius);
    if (overlap > 0)
      p.splice(0, 3, ...add3(p, mul3(cameraAxes(this.camera).front, overlap)));
  }
  /** @param {number} i */
  collide(i) {
    if (!this.weight(i) && !(i === this.points.length - 1 && this.dragTarget))
      return;
    const p = this.points[i],
      radius =
        i === this.points.length - 1 ? 5 : this.geometry.cable.worldRadius;
    p[2] = Math.max(radius, p[2]);
    const depth = cableDepth(p, this.camera),
      wall = this.geometry.cable.outlet.wallDepth,
      front = cameraAxes(this.camera).front;
    if (depth > wall - radius) {
      const fixed = add3(p, mul3(front, depth - wall + radius));
      p.splice(0, 3, ...fixed);
    }
    const d = cableDepth(p, this.camera) - (wall - 40),
      z = p[2] - 40,
      r = Math.hypot(d, z);
    if (d > 0 && z < 0 && r > 40 - radius) {
      const scale = (40 - radius) / r;
      const fixed = add3(p, mul3(front, d * (1 - scale)));
      fixed[2] = 40 + z * scale;
      p.splice(0, 3, ...fixed);
    }
    this.clearSkirting(p, radius);
    for (const box of this.boxes) pushOutOfBox(p, box, radius);
    if (i === this.points.length - 1)
      p[2] = Math.max(p[2], this.floorHeight(i));
  }
  /** @param {number} dt */
  step(dt) {
    const damping = Math.exp(-this.settings.drag * dt),
      n = this.points.length;
    for (let i = 1; i < n; i++)
      if (this.weight(i)) {
        const p = this.points[i],
          old = [...p],
          prev = this.previous[i];
        for (let a = 0; a < 3; a++) p[a] += (p[a] - prev[a]) * damping;
        p[2] -= 9.81 * this.unitsPerMeter * dt * dt;
        this.previous[i] = old;
      }
    if (this.dragTarget) {
      const p = this.points[n - 1],
        delta = sub3(this.dragTarget, p),
        length = Math.hypot(...delta),
        limit = this.unitsPerMeter * 5 * dt;
      this.points[n - 1] = add3(
        p,
        mul3(delta, Math.min(1, limit / (length || 1))),
      );
      this.previous[n - 1] = [...this.points[n - 1]];
    }
    const stretch = this.stretch.fill(0),
      bend = this.bend.fill(0);
    for (let iteration = 0; iteration < this.settings.iterations; iteration++) {
      this.pin();
      for (let i = 0; i < n - 1; i++)
        this.constrain(
          i,
          i + 1,
          this.lengths[i],
          this.settings.stretchCompliance / (dt * dt),
          stretch,
          i,
        );
      for (let i = 0; i < n - 2; i++)
        this.constrain(
          i,
          i + 2,
          this.bends[i],
          this.settings.bendCompliance / (dt * dt),
          bend,
          i,
        );
      for (let i = 1; i < n; i++) this.collide(i);
    }
    this.pin();
    if (this.docking) {
      this.dockSeconds += dt;
      if (
        !this.tryConnect() &&
        this.dockSeconds > this.length / (this.unitsPerMeter * 5) + 1
      )
        this.release();
    }
    let speed = 0;
    for (let i = 1; i < n; i++) {
      const p = this.points[i],
        prev = this.previous[i];
      // The plug rests on its box, not on the much thinner cable radius.
      if (p[2] < this.floorHeight(i) + 1.5) {
        prev[0] = p[0] - (p[0] - prev[0]) * 0.78;
        prev[1] = p[1] - (p[1] - prev[1]) * 0.78;
      }
      speed = Math.max(speed, Math.hypot(...sub3(p, prev)) / dt);
    }
    const reached =
      !this.dragTarget ||
      Math.hypot(...sub3(this.points[n - 1], this.dragTarget)) < 0.5;
    this.stillFrames = speed < 2 && reached ? this.stillFrames + 1 : 0;
    if (this.stillFrames > 90) {
      this.asleep = true;
      this.previous = this.points.map((p) => [...p]);
    }
  }
  /** @param {number} dt */
  advance(dt) {
    if (this.asleep) return;
    this.accumulator += Math.min(0.1, Math.max(0, dt));
    while (this.accumulator >= 1 / 240) {
      this.step(1 / 240);
      this.accumulator -= 1 / 240;
    }
    this.revision++;
  }
  settle() {
    if (!this.docking) this.dragTarget = null;
    for (let i = 0; i < 1200 && !this.asleep; i++) this.step(1 / 240);
    if (this.docking) this.release();
    this.asleep = true;
    this.previous = this.points.map((p) => [...p]);
    this.revision++;
  }
  get snapshot() {
    return {
      connected: this.connected,
      dragging: !!this.dragTarget && !this.docking,
      docking: this.docking,
      points: this.points,
      revision: this.revision,
      moving: !this.asleep,
    };
  }
}
