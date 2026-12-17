import { isArchiveArtwork } from "./archive-artwork-path.mjs";
import { validateRoomFinish } from "./room-finish.mjs";
import { validateEnvironment } from "./workshop-layout.mjs";
import { validateCableSettings } from "./cable-motion.mjs";
import { poseFrame, typingPattern } from "./vendor/pose-motion.js";
import { soundProfile } from "./typing-sounds.mjs";

export function validateSettings(config) {
  if (
    config.writerView?.enabled !== undefined &&
    typeof config.writerView.enabled !== "boolean"
  )
    throw Error("Invalid writer view feature flag.");
  validateEnvironment(config.room.environment);
  validateRoomFinish(config.room.finish);
  validateCableSettings(config.powerCable);
  if (
    config?.language !== "en" ||
    JSON.stringify(config.supportedLanguages) !==
      JSON.stringify(["en", "pt-BR"])
  )
    throw Error("Configure English by default with EN and PT-BR translations.");
  for (const key of [
    "selectionDelayMs",
    "characterMs",
    "punctuationMs",
    "handStepMs",
  ]) {
    if (!Number.isFinite(config.timing?.[key]) || config.timing[key] < 0)
      throw Error(`Invalid timing: ${key}`);
  }
  if (config.timing.characterMs < 15)
    throw Error("Character timing is too fast.");
  if (config.timing.handStepMs < 30)
    throw Error("Hand animation timing is too fast.");
  if (
    !Number.isFinite(config.soundVolume) ||
    config.soundVolume < 0 ||
    config.soundVolume > 1
  )
    throw Error("Invalid sound volume.");
  if (typeof config.soundEnabled !== "boolean")
    throw Error("Missing sound preference.");
  if (
    !/^assets\/[a-z0-9-]+(?:\/[a-z0-9-]+)?\/manifest\.json$/.test(
      config.typist?.manifest,
    ) ||
    !/^assets\/[a-z0-9-]+-provenance\.json$/.test(config.typist?.provenance) ||
    !/^[a-z0-9-]+$/.test(config.typist?.readerPose)
  )
    throw Error("Invalid typist configuration.");
  if (
    config.scene?.enabled !== true ||
    !/^assets\/operator(?:\/[a-z0-9-]+)?\/geometry\.json$/.test(
      config.scene.geometry,
    ) ||
    config.scene.bulb !== "assets/operator/bulb.svg" ||
    !/^assets\/[a-z0-9-]+-provenance\.json$/.test(config.scene.provenance)
  )
    throw Error("Invalid scene configuration.");
  if (
    !(
      config.scene.resolutionScale >= 0.2 && config.scene.resolutionScale <= 0.5
    ) ||
    !Number.isInteger(config.scene.maxRenderPixels) ||
    config.scene.maxRenderPixels < 65536 ||
    config.scene.maxRenderPixels > 1048576
  )
    throw Error("Invalid scene render budget.");
  if (
    config.layout?.thoughtPlacement !== "illustrated-stream" ||
    !Number.isInteger(config.layout.responseGapPx) ||
    config.layout.responseGapPx < 12 ||
    config.layout.responseGapPx > 48
  )
    throw Error("Invalid response layout.");
  if (
    !Number.isFinite(config.layout.scrollSettleMs) ||
    config.layout.scrollSettleMs < 60 ||
    config.layout.scrollSettleMs > 250
  )
    throw Error("Invalid scroll settle interval.");
  if (
    typeof config.room?.enabled !== "boolean" ||
    ["bedroom", "moonassi", "collage", "crack", "landscape", "note"].some(
      (key) =>
        !/^assets\/room\/[a-z-]+\.png$/.test(config.room.artworks?.[key]),
    ) ||
    (config.room.chairPaperContact &&
      !/^assets\/room\/[a-z-]+\.png$/.test(config.room.artworks?.chairPaper)) ||
    (config.room.artworks?.powerOutlet !== undefined &&
      !/^assets\/room\/[a-z-]+\.webp$/.test(config.room.artworks.powerOutlet))
  )
    throw Error("Invalid room artwork configuration.");
  if (
    !Number.isInteger(config.layout.recentEditionCount) ||
    config.layout.recentEditionCount < 1 ||
    config.layout.recentEditionCount > 5
  )
    throw Error("Invalid story navigation settings.");
  if (
    !Number.isFinite(config.layout.encounterMinHeightPx) ||
    config.layout.encounterMinHeightPx < 360 ||
    config.layout.encounterMinHeightPx > 1000 ||
    [
      "encounterViewportRatio",
      "selectionFocusRatio",
      "mobileSelectionFocusRatio",
    ].some((key) => !(config.layout[key] >= 0.4 && config.layout[key] <= 0.9))
  )
    throw Error("Invalid encounter layout settings.");
  if (
    config.theatre?.enabled !== true ||
    !/^[a-z][a-z-]*\.json$/.test(config.theatre.stagePath) ||
    typeof config.theatre.collectionMenu !== "boolean"
  )
    throw Error("Invalid theatre settings.");
  for (const [key, min, max] of [
    ["editionCacheSize", 1, 10],
    ["maxTopicsPerEdition", 40, 500],
    ["maxEditionBytes", 65536, 10485760],
    ["maxScenePieces", 1, 8],
    ["maxBuildBytes", 1048576, 536870912],
    ["maxVisionBytes", 1048576, 20971520],
  ]) {
    if (
      !Number.isInteger(config.resources?.[key]) ||
      config.resources[key] < min ||
      config.resources[key] > max
    )
      throw Error("Invalid resource budget: " + key);
  }
  soundProfile(config.typingSound);
  if (
    !Number.isFinite(config.layout?.mobileBreakpoint) ||
    config.layout.mobileBreakpoint <= 0
  )
    throw Error("Invalid layout breakpoint.");
  for (const key of ["artworkFocusRatio", "mobileFocusRatio"]) {
    if (!(config.layout[key] > 0 && config.layout[key] < 1))
      throw Error("Invalid focus position.");
  }
  if (
    !Number.isFinite(config.layout.minReadingHeight) ||
    config.layout.minReadingHeight < 96
  )
    throw Error("Invalid reading area.");
  for (const key of ["topicHeight", "mobileTopicHeight"]) {
    if (!Number.isFinite(config.layout[key]) || config.layout[key] < 44)
      throw Error("Invalid topic spacing.");
  }
  for (const [key, min, max] of [
    ["artworkMaxPx", 340, 724],
    ["sceneColumnMaxPx", 340, 800],
    ["mobileArtworkMaxPx", 160, 340],
    ["thoughtMaxCh", 28, 64],
  ]) {
    if (
      !Number.isInteger(config.layout[key]) ||
      config.layout[key] < min ||
      config.layout[key] > max
    )
      throw Error(`Invalid scene sizing: ${key}`);
  }
  for (const [key, min, max] of [
    ["sceneColumnRatio", 0.3, 0.5],
    ["mobileArtworkHeightRatio", 0.2, 0.4],
  ]) {
    if (
      !Number.isFinite(config.layout[key]) ||
      config.layout[key] < min ||
      config.layout[key] > max
    )
      throw Error(`Invalid scene sizing: ${key}`);
  }
  if (
    !(config.drawingStyle?.strokeWidths?.length > 1) ||
    config.drawingStyle.strokeWidths.some((n) => !Number.isFinite(n) || n <= 0)
  )
    throw Error("Invalid drawing stroke widths.");
  if (
    !config.screenDesktop ||
    ["editorTitle", "browserTitle"].some(
      (key) =>
        typeof config.screenDesktop[key] !== "string" ||
        !config.screenDesktop[key].trim() ||
        config.screenDesktop[key].length > 12,
    ) ||
    !Number.isInteger(config.screenDesktop.transitionMs) ||
    config.screenDesktop.transitionMs < 100 ||
    config.screenDesktop.transitionMs > 500
  )
    throw Error("Invalid laptop desktop settings.");
  return config;
}
export function validateConfig(config) {
  validateSettings(config);
  if (typeof config?.edition?.fictional !== "boolean")
    throw Error("The edition needs an explicit fictional flag.");
  if (!Array.isArray(config.topics) || !config.topics.length)
    throw Error("Missing topics.");
  const ids = new Set();
  for (const topic of config.topics) {
    if (!topic.id || ids.has(topic.id))
      throw Error("Topic IDs must be unique.");
    ids.add(topic.id);
    for (const key of ["sentence", "thought", "sourceId"])
      if (typeof topic[key] !== "string" || !topic[key].trim())
        throw Error(`Missing topic ${key}.`);
    if (topic.drawing?.kind === "fragment") {
      if (
        (!/^assets\/fragments\/[a-z-]+\.jpg$/.test(topic.drawing.src) &&
          !isArchiveArtwork(topic.drawing.src)) ||
        typeof topic.drawing.label !== "string" ||
        !topic.drawing.label.trim() ||
        topic.drawing.origin !== "generated-demo"
      )
        throw Error("Invalid visual fragment.");
    } else if (
      !Array.isArray(topic.drawing?.paths) ||
      !topic.drawing.paths.length ||
      topic.drawing.paths.some(
        (p) => typeof p !== "string" || !p.startsWith("M"),
      )
    )
      throw Error("Missing drawing paths.");
    if (
      topic.drawing.kind === "inkblot" &&
      (!Array.isArray(topic.drawing.opacities) ||
        topic.drawing.opacities.length !== topic.drawing.paths.length ||
        topic.drawing.opacities.some(
          (n) => !Number.isFinite(n) || n <= 0 || n > 1,
        ))
    )
      throw Error("Invalid inkblot opacities.");
  }
  return config;
}

export function choosePose(manifest, random = Math.random, previous, restId) {
  const poses = manifest.poses.filter(
    (pose) =>
      pose.kind === "typing" || (pose.kind === "rest" && pose.id === restId),
  );
  const eligible =
    poses.length > 1 ? poses.filter((pose) => pose.id !== previous) : poses;
  if (!eligible.length) throw Error("No typing poses available.");
  return eligible[
    Math.min(
      eligible.length - 1,
      Math.max(0, Math.floor(random() * eligible.length)),
    )
  ];
}

export function nearestTopic(centers, focusY) {
  if (!centers.length) return -1;
  return centers.reduce(
    (best, y, index) =>
      Math.abs(y - focusY) < Math.abs(centers[best] - focusY) ? index : best,
    0,
  );
}

export class HandMotion {
  constructor(pose, stepMs, random = Math.random) {
    this.pose = pose;
    this.stepMs = pose.animation?.stepMs ?? stepMs;
    this.random = random;
    this.pattern = pose.animation?.pattern;
    this.sequenceMode = pose.animation?.type;
    this.reset(0);
  }
  reset(now) {
    this.phase = 0;
    this.frame = 0;
    this.nextAt = now + this.stepMs;
    this.sequence = [];
  }
  nextExposure() {
    if (this.sequenceMode === "ordered") {
      this.phase = (this.phase + 1) % this.pattern.length;
      return this.pattern[this.phase];
    }
    if (!this.sequence.length) {
      const remaining = this.pattern.filter((frame) => frame !== this.frame);
      const first = remaining.splice(
        Math.floor(this.random() * remaining.length),
        1,
      )[0];
      remaining.push(this.frame);
      this.sequence = [first];
      while (remaining.length)
        this.sequence.push(
          remaining.splice(Math.floor(this.random() * remaining.length), 1)[0],
        );
    }
    return this.sequence.shift();
  }
  tick(now, writing) {
    if (!writing || this.pose.still) {
      if (this.sequenceMode === "ordered" || this.sequenceMode === "shuffle")
        this.reset(now);
      else this.frame = 0;
      return false;
    }
    if (now < this.nextAt) return false;
    if (this.sequenceMode === "ordered" || this.sequenceMode === "shuffle") {
      this.frame = this.nextExposure();
      this.nextAt = now + this.stepMs;
      if (this.sequenceMode === "ordered")
        return this.frame === this.pose.animation.contact;
      this.phase = (this.phase + 1) % this.pattern.length;
      return this.phase % 2 === 1;
    }
    // The hand clock is independent of the number of characters being revealed.
    this.phase = (this.phase + 1) % 8;
    this.frame = poseFrame(this.pose, this.phase);
    this.nextAt = now + this.stepMs;
    return typingPattern[this.phase] !== 0;
  }
}

export class ThoughtWriter {
  constructor(
    config,
    {
      reduced = false,
      onStart = () => {},
      onCharacter = () => {},
      onComplete = () => {},
    } = {},
  ) {
    this.config = config;
    this.reduced = reduced;
    this.onStart = onStart;
    this.onCharacter = onCharacter;
    this.onComplete = onComplete;
    this.selected = null;
    this.active = null;
    this.index = 0;
    this.writing = false;
    this.pending = false;
    this.hidden = false;
    this.nextAt = 0;
  }
  select(id, now, story) {
    if (id === this.selected && story === this.selectedStory) return;
    if (!this.config.topics.some((t) => t.id === id))
      throw Error("Unknown topic.");
    this.selected = id;
    this.selectedStory = story;
    this.selectedAt = this.hidden ? this.hiddenAt : now;
    this.pending = this.active?.id !== id || this.activeStory !== story;
  }
  get text() {
    return this.characters?.slice(0, this.index).join("") || "";
  }
  get progress() {
    return this.characters?.length ? this.index / this.characters.length : 0;
  }
  get needsTick() {
    return !this.hidden && (this.pending || this.writing);
  }
  setHidden(hidden, now) {
    if (hidden === this.hidden) return;
    if (hidden) this.hiddenAt = now;
    else {
      const elapsed = now - this.hiddenAt;
      this.selectedAt += elapsed;
      this.nextAt += elapsed;
    }
    this.hidden = hidden;
  }
  setReduced(reduced) {
    this.reduced = reduced;
    if (reduced && this.writing) {
      this.index = this.characters.length;
      this.writing = false;
      this.onComplete(this.active);
    }
  }
  tick(now) {
    if (this.hidden) return;
    if (
      this.pending &&
      now - this.selectedAt >= this.config.timing.selectionDelayMs
    ) {
      this.active = this.config.topics.find((t) => t.id === this.selected);
      this.activeStory = this.selectedStory;
      this.characters = Array.from(
        this.activeStory?.summary ?? this.active.thought,
      );
      this.index = this.reduced ? this.characters.length : 0;
      this.pending = false;
      this.writing = !this.reduced;
      this.nextAt = now;
      this.onStart(this.active);
      if (this.reduced) this.onComplete(this.active);
    }
    if (!this.writing || now < this.nextAt) return;
    // Never replay a backlog of keystrokes after a delayed frame.
    const character = this.characters[this.index++];
    this.onCharacter(character, this.index);
    this.nextAt =
      now +
      this.config.timing.characterMs *
        [1, 0.85, 1.15, 1, 0.92][this.index % 5] +
      (/[.,!?;:]/.test(character) ? this.config.timing.punctuationMs : 0);
    if (this.index >= this.characters.length) {
      this.writing = false;
      this.onComplete(this.active);
    }
  }
}
