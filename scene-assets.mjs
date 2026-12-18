import { TypingBitmaps } from "./typing-bitmaps.mjs";
import { choosePose } from "./controller.mjs";

function loadImage(src) {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(Error(`Could not load artwork: ${src}`));
    image.src = src;
  });
}

export async function loadSceneAssets(config, manifest, fetchJSON, browsePose) {
  const frames = new Map();
  const pending = new Map();
  const rest = manifest.poses.find(
    (pose) => pose.id === config.powerCable.restPose,
  );
  function loadPose(pose) {
    if (frames.has(pose.id)) return Promise.resolve(frames.get(pose.id));
    if (!pending.has(pose.id)) {
      const paths = config.powerCable.enabled ? pose.powerFrames : pose.frames;
      const images = Promise.all(
        paths.map(async (path, index) => ({
          image: await loadImage(path),
          actor: await loadImage(pose.actorMasks[index]),
          threads: pose.threads[index],
          pose: pose.id,
          index,
        })),
      );
      pending.set(
        pose.id,
        images.finally(() => pending.delete(pose.id)),
      );
    }
    return pending.get(pose.id);
  }
  const [geometry, initial, still] = await Promise.all([
    fetchJSON(config.scene.geometry),
    loadPose(browsePose),
    loadPose(rest),
  ]);
  const headStill = rest.headRestThreads
    ? [{ ...still[0], threads: rest.headRestThreads[0] }]
    : null;
  function useBrowsePose(pose, loaded) {
    frames.clear();
    frames.set(pose.id, loaded);
    frames.set(rest.id, still);
    if (headStill) frames.set(rest.id + "-head", headStill);
    return [...frames.values()].flat();
  }
  useBrowsePose(browsePose, initial);
  geometry.cable.dynamic = config.powerCable.enabled;
  return { frames, geometry, loadPose, useBrowsePose };
}

export async function createBrowsePoses(
  config,
  manifest,
  fetchJSON,
  requested,
  onChange,
) {
  const alias = { original: "closed-eyes", "close-screen": "looking-down" };
  const restId = config.powerCable.enabled ? config.powerCable.restPose : null;
  const pinned = manifest.poses.find(
    (pose) =>
      (pose.kind === "typing" || pose.id === restId) &&
      (pose.id === requested || pose.id === alias[requested]),
  );
  let picked = pinned || choosePose(manifest, Math.random, undefined, restId);
  const startUnplugged = picked.kind === "rest";
  let current = startUnplugged ? choosePose(manifest) : picked;
  const assets = await loadSceneAssets(config, manifest, fetchJSON, current);
  const bitmaps = new TypingBitmaps();
  let disposed = false;
  const prepareFrames = (loaded) => {
    const phone = matchMedia(
      `(max-width: ${config.layout.mobileBreakpoint}px)`,
    ).matches;
    bitmaps.prepare(
      loaded,
      manifest.size * (phone ? 1 : (manifest.artworkScale ?? 1)),
    );
  };
  prepareFrames(assets.frames.get(current.id));
  return {
    ...assets,
    dispose() {
      disposed = true;
      bitmaps.clear();
    },
    startUnplugged,
    get current() {
      return current;
    },
    async prepare(repick) {
      const nextPick =
        repick && !pinned
          ? choosePose(manifest, Math.random, picked.id, restId)
          : picked;
      const next = nextPick.kind === "rest" ? current : nextPick;
      const loaded = await assets.loadPose(next);
      return () => {
        const unplug = nextPick !== picked && nextPick.kind === "rest";
        picked = nextPick;
        if (!disposed && current !== next) {
          current = next;
          onChange(assets.useBrowsePose(next, loaded));
          prepareFrames(loaded);
        }
        return { pose: next, unplug };
      };
    },
    resume(isBrowsing, setPose) {
      if (!isBrowsing()) return;
      void this.prepare(true)
        .then((activate) => {
          if (!disposed && isBrowsing()) {
            const { pose, unplug } = activate();
            setPose(pose, unplug);
          }
        })
        .catch(console.error);
    },
  };
}
