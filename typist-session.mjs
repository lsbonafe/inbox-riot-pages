import { HandMotion } from "./controller.mjs";
import { PuppetThreads } from "./typist.mjs";
import { LaptopDesktop } from "./laptop-desktop.mjs";

/** Owns the visible pose/hands/desktop; power never discards the miniature's app state. */
export class TypistSession {
  constructor({
    screenHost,
    threadHost,
    frames,
    manifest,
    browsePose,
    settings,
    handStepMs,
    onFrame,
    restPose,
  }) {
    Object.assign(this, {
      screenHost,
      frames,
      manifest,
      settings,
      handStepMs,
      onFrame,
      restPose,
    });
    this.powered = true;
    const rest = manifest.poses.find((p) => p.id === restPose);
    this.headRest = rest.headRestThreads
      ? { ...rest, threads: rest.headRestThreads }
      : null;
    this.pose = this.preferred = browsePose;
    this.threads = new PuppetThreads(threadHost);
    this.threads.setPose(this.pose);
    this.hands = new HandMotion(this.pose, handStepMs);
    this.screen = new LaptopDesktop(screenHost, this.pose, settings);
  }
  setPose(next) {
    this.preferred = next;
    const effective = this.powered ? next : this.fallenPose;
    if (!effective) throw Error("Power-off pose is missing");
    if (this.pose === effective) return;
    this.pose = effective;
    this.hands = new HandMotion(this.pose, this.handStepMs);
    this.threads.setPose(this.pose);
    this.screen.setPose(this.pose);
    this.paint(0);
  }
  setPowered(value) {
    if (!value && this.powered)
      this.fallenPose =
        this.preferred.animation?.type === "ordered" && this.headRest
          ? this.headRest
          : this.manifest.poses.find((p) => p.id === this.restPose);
    this.powered = value;
    this.screen.setPowered(value);
    this.setPose(this.preferred);
    this.hands.reset(performance.now());
  }
  replaceScreen() {
    this.screen.dispose();
    this.screen = new LaptopDesktop(this.screenHost, this.pose, this.settings);
    this.screen.setPowered(this.powered);
  }
  paint(index) {
    this.onFrame(
      this.frames.get(
        this.pose === this.headRest ? this.pose.id + "-head" : this.pose.id,
      )[index],
    );
  }
  dispose() {
    this.screen.dispose();
  }
}
