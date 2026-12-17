import { pageThreadPath } from "./vendor/page-thread-path.mjs";
const NS = "http://www.w3.org/2000/svg";
const finitePoint = (point) =>
  Array.isArray(point) && point.length === 2 && point.every(Number.isFinite);
export function validateTypistManifest(manifest) {
  if (
    !manifest?.model ||
    manifest.size !== 724 ||
    ![1, 2].includes(manifest.artworkScale ?? 1) ||
    !Array.isArray(manifest.poses) ||
    !manifest.poses.length
  )
    throw Error("Invalid typist manifest.");
  const ids = new Set();
  for (const pose of manifest.poses) {
    if (
      !/^[a-z0-9-]+$/.test(pose.id) ||
      ids.has(pose.id) ||
      !["typing", "rest"].includes(pose.kind) ||
      !pose.label
    )
      throw Error("Invalid typist pose.");
    ids.add(pose.id);
    if (
      !Array.isArray(pose.frames) ||
      !pose.frames.length ||
      pose.frames.some(
        (path) =>
          !/^assets\/(?:typist|operator)\/[a-z0-9/-]+\.(?:png|webp)$/.test(
            path,
          ) || path.includes(".."),
      )
    )
      throw Error("Invalid typist frame path.");
    if (
      pose.kind === "rest" &&
      (pose.still !== true || pose.frames.length !== 1)
    )
      throw Error("The resting pose must be still.");
    if (pose.kind === "typing" && (pose.still || pose.frames.length < 2))
      throw Error("A typing pose needs motion frames.");
    if (
      !Array.isArray(pose.screen?.polygon) ||
      pose.screen.polygon.length < 4 ||
      !pose.screen.polygon.every(finitePoint) ||
      (pose.screen.curved !== undefined &&
        typeof pose.screen.curved !== "boolean") ||
      pose.screen.bounds?.length !== 4 ||
      !pose.screen.bounds.every(Number.isFinite)
    )
      throw Error("Invalid screen aperture.");
    const [left, top, right, bottom] = pose.screen.bounds;
    if (
      left >= right ||
      top >= bottom ||
      left < 0 ||
      top < 0 ||
      right > manifest.size ||
      bottom > manifest.size
    )
      throw Error("Invalid screen bounds.");
    if (
      pose.screen.quad?.length !== 4 ||
      !pose.screen.quad.every(finitePoint) ||
      pose.screen.search?.length !== 4 ||
      !pose.screen.search.every(Number.isFinite)
    )
      throw Error("Invalid screen quadrilateral.");
    const safeAsset = (path) =>
      typeof path === "string" &&
      /^assets\/[a-z0-9-]+\/(?:[a-z0-9-]+\/)*[a-z0-9-]+\.(?:png|webp)$/.test(
        path,
      );
    if (
      pose.powerFrames &&
      (pose.powerFrames.length !== pose.frames.length ||
        !pose.powerFrames.every(safeAsset))
    )
      throw Error("Invalid cable-free frame variants.");
    if (
      !pose.frames.every(safeAsset) ||
      pose.actorMasks?.length !== pose.frames.length ||
      !pose.actorMasks.every(safeAsset)
    )
      throw Error("Invalid frame or actor mask paths.");
    const animation = pose.animation;
    if (
      animation &&
      (!Array.isArray(animation.pattern) ||
        !animation.pattern.length ||
        animation.pattern.some(
          (frame) =>
            !Number.isInteger(frame) ||
            frame < 0 ||
            frame >= pose.frames.length,
        ))
    )
      throw Error("Invalid frame sequence.");
    if (
      ["ordered", "shuffle"].includes(animation?.type) &&
      (pose.frames.length !== 4 ||
        animation.pattern.length !== 4 ||
        new Set(animation.pattern).size !== 4 ||
        (animation.type === "ordered" &&
          (animation.pattern.some((frame, index) => frame !== index) ||
            !Number.isInteger(animation.stepMs) ||
            animation.stepMs < 75 ||
            animation.stepMs > 250 ||
            animation.contact !== 2)))
    )
      throw Error("Invalid photographed pose sequence.");
    if (
      animation?.gifDelaysCs &&
      (animation.gifDelaysCs.length !== pose.frames.length ||
        animation.gifDelaysCs.some(
          (delay) => !Number.isFinite(delay) || delay < 3 || delay > 100,
        ))
    )
      throw Error("Invalid frame timing.");
    if (
      pose.threads &&
      (pose.threads.length !== pose.frames.length ||
        pose.threads.some(
          (paths) =>
            !Array.isArray(paths) ||
            paths.some(
              (path) =>
                !path.d?.startsWith("M") ||
                !(path.width > 0) ||
                path.opacity < 0 ||
                path.opacity > 1,
            ),
        ))
    )
      throw Error("Invalid puppet threads.");
  }
  if (!manifest.poses.some((pose) => pose.kind === "typing"))
    throw Error("No typing poses available.");
  return manifest;
}
export function poseForView(manifest, browsePose, readerPoseId, view) {
  const id = view === "reader" ? readerPoseId : browsePose.id;
  const pose = manifest.poses.find((pose) => pose.id === id);
  if (!pose || pose.kind !== (view === "reader" ? "rest" : "typing"))
    throw Error("Pose does not match the view.");
  return pose;
}
export class PuppetThreads {
  constructor(svg) {
    this.svg = svg;
    this.paths = [];
  }
  setPose(pose) {
    this.pose = pose;
    this.svg.replaceChildren();
    this.paths = (pose.threads?.[0] || []).map(() => {
      const path = document.createElementNS(NS, "path");
      this.svg.append(path);
      return path;
    });
  }
  paint(frame) {
    const paths = this.pose.threads?.[frame] || [];
    this.svg.dataset.slack = String(
      paths.length > 0 && paths.every((path) => path.slack),
    );
    const box = this.svg.getBoundingClientRect();
    if (!box.width) return;
    this.paths.forEach((path, i) => {
      const data = paths[i];
      path.setAttribute(
        "d",
        pageThreadPath(data, { top: box.top, scale: box.width / 724 }),
      );
      path.setAttribute("stroke-width", data.width);
      path.setAttribute("opacity", data.opacity);
    });
  }
}
