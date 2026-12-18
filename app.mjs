import { TranslationStore } from "./edition-locale.mjs";
import { selectEnvironment } from "./workshop-layout.mjs";
import { FrameLoop } from "./frame-loop.mjs";
import {
  applyPageSettings,
  initializeLanguage,
  changeLanguage,
  watchRoomTheme,
} from "./page-settings.mjs";
import { createReadingView } from "./reading-view.mjs";
import { createNavigation } from "./navigation-controller.mjs";
import { SceneryStore } from "./edition-scenery.mjs";
import { Lifetime } from "./lifetime.mjs";
import { BoundedMap } from "./bounded-map.mjs";
import { createSoundControls } from "./sound-controls.mjs";
import { createBrowsePoses } from "./scene-assets.mjs";
import { measureWallSet } from "./text-selection.mjs";
import { WallStage } from "./wall-stage.mjs";
import { t, currentLanguage } from "./i18n.mjs";
import { ThoughtWriter, validateSettings } from "./controller.mjs";
import { KeyboardAudio } from "./keyboard.mjs";
import { validateTypistManifest } from "./typist.mjs";
import { TypistSession } from "./typist-session.mjs";
import { PowerConnection } from "./power-connection.mjs";
import { OperatorScene } from "./operator-scene.mjs";
import { soundProfile } from "./typing-sounds.mjs";
import { EditionStore, routeFromURL, routeHref } from "./content.mjs";

const $ = (selector) => document.querySelector(selector);
async function json(path) {
  const response = await fetch(path);
  if (!response.ok) throw Error(`Could not load ${path}.`);
  return response.json();
}

async function main() {
  const lifetime = new Lifetime();
  const listen = lifetime.listen.bind(lifetime);
  const config = validateSettings(await json("config.json"));
  const stageConfig = await json(config.theatre.stagePath);
  const sceneryStore = new SceneryStore(
    stageConfig,
    json,
    config.resources.editionCacheSize,
  );
  document.body.dataset.experience = config.theatre.enabled
    ? "theatre"
    : "stream";
  const translations = new TranslationStore(
    json,
    config.resources.editionCacheSize,
  );
  await initializeLanguage(translations, config.language);
  applyPageSettings(config);
  const manifest = validateTypistManifest(await json(config.typist.manifest));
  const canvas = $("#typist");
  canvas.width = canvas.height = manifest.size * (manifest.artworkScale ?? 1);
  let scene,
    painted = -1;
  const poses = await createBrowsePoses(
    config,
    manifest,
    json,
    new URL(location.href).searchParams.get("pose"),
    (frames) => scene.setFrames(frames),
  );
  const { frames, geometry } = poses;
  const presentation = new TypistSession({
    screenHost: $("#screen"),
    threadHost: $("#puppet-threads"),
    frames,
    manifest,
    browsePose: poses.current,
    settings: config.screenDesktop,
    handStepMs: config.timing.handStepMs,
    restPose: config.powerCable.restPose,
    onFrame: (frame) => scene?.setFrame(frame),
  });
  const paint = (frame) => presentation.paint(frame);
  const setPose = (next, unplug) => {
    presentation.setPose(next);
    if (unplug) power?.unplugForRest();
  };
  const soundStorageKey = "inbox-riot.quiet-thoughts.typing-sound";
  let typingSound = config.typingSound;
  try {
    const saved = localStorage.getItem(soundStorageKey);
    if (saved) typingSound = soundProfile(saved).id;
  } catch {
    /* Use the seed default if storage is blocked or stale. */
  }
  const audio = new KeyboardAudio({
    enabled: config.soundEnabled,
    volume: config.soundVolume,
    profile: typingSound,
  });
  const motionPreference = matchMedia("(prefers-reduced-motion: reduce)");
  const mobile = matchMedia(`(max-width: ${config.layout.mobileBreakpoint}px)`);
  document.title = `${config.publication} — Quiet Thoughts`;
  const store = new EditionStore(
    await json(config.cataloguePath),
    config,
    json,
  );
  if (!store.entries.some((entry) => entry.id === config.defaultEdition))
    throw Error("Default edition is missing.");
  history.scrollRestoration = "manual";
  const browseStates = new BoundedMap(config.resources.editionCacheSize),
    viewScroll = new BoundedMap(config.resources.editionCacheSize * 3);
  const state = {
    route: { edition: config.defaultEdition, view: "loading" },
    edition: null,
    writer: null,
    topics: [],
    restoring: false,
    navigating: false,
    rendered: "",
    selectionScroll: scrollY,
  };

  // Wait for the selected edition before mounting any topic artwork.
  const startupStage =
    stageConfig?.scope === "topics"
      ? { ...stageConfig, inventory: {}, sets: { landing: [] } }
      : stageConfig;
  const wallStage = config.theatre.enabled
    ? new WallStage($(".wall-collection"), startupStage, {
        wake,
        reduced: motionPreference.matches,
        mobileMedia: mobile.media,
        showCollectionMenu: config.theatre.collectionMenu,
      })
    : null;
  const environment = selectEnvironment(
    config.room.environment,
    config.room.finish.enabled
      ? new URLSearchParams(location.search).get("room")
      : "original",
  );
  const roomFinish = {
    ...config.room.finish,
    night: { value: document.documentElement.dataset.theme === "dark" },
    enabled: config.room.finish.enabled && environment.preset === "workshop",
  };
  const power = config.powerCable.enabled
    ? new PowerConnection({
        host: $(".artwork"),
        canvas,
        geometry,
        settings: config.powerCable,
        finish: roomFinish,
        startUnplugged: poses.startUnplugged,
        maxRenderPixels: config.scene.maxRenderPixels,
        reduced: () => motionPreference.matches,
        wake,
        onPower: (value) => {
          presentation.setPowered(value);
          syncWriterVisibility();
          render();
        },
        onFrame: (value) => scene?.setConnection(value),
      })
    : null;
  presentation.setPowered(power?.powered ?? true);
  let writerView = null;
  const themeObserver = watchRoomTheme(roomFinish, (theme) => {
    scene?.setTheme(theme);
    if (writerView?.dialog.open) writerView.draw();
  });
  scene = new OperatorScene({
    stage: $("#room-light"),
    canvas,
    geometry,
    frames: [...frames.values()].flat(),
    settings: { ...config.scene, finish: roomFinish },
    floorPaperContact: roomFinish.enabled
      ? config.room.chairPaperContact
      : null,
    floorPaperPath: config.room.artworks.chairPaper,
    outletPhotoPath: config.room.artworks.powerOutlet,
    theme: document.documentElement.dataset.theme,
    requestFrame: wake,
    connection: power?.snapshot,
    onPaint(frame) {
      canvas.setAttribute("aria-label", t("A paper typist at a computer"));
      if (writerView) writerView.setActor(frames.get(frame.pose)[0].actor);
      presentation.threads.paint(frame.index);
      painted = frame.index;
    },
  });
  function syncScene() {
    const art = canvas.getBoundingClientRect();
    const inFlow =
      mobile.matches ||
      innerHeight < 481 ||
      document.documentElement.classList.contains("reading-flow");
    const onScreen =
      !inFlow ||
      (art.bottom > $(".masthead").getBoundingClientRect().bottom &&
        art.top < innerHeight);
    const screenVisible =
      !document.hidden &&
      onScreen &&
      (state.route.view === "browse" ||
        (state.route.view === "reader" && !mobile.matches));
    scene.setVisible(screenVisible);
    power?.setVisible(screenVisible);
    wallStage?.setVisible(
      !document.hidden &&
        ["browse", "reader", "about"].includes(state.route.view),
    );
  }
  const readerTarget = $("#reading-view"),
    topicSection = $(".topics"),
    response = $(".thought-space");
  const readingView = createReadingView({
    state,
    mobile,
    scene,
    wallStage,
    response,
    jumpTopic,
    syncScene,
    selection,
    isPowered: () => power?.powered ?? true,
  });
  const {
    clipTopics,
    parkResponse,
    mountResponse,
    responseVisible,
    syncWriterVisibility,
    drawTopics,
  } = readingView;
  const measureLayout = () => {
    layoutFrame = 0;
    readingView.measureLayout();
  };

  function makeWriter(data, instant = false) {
    return new ThoughtWriter(
      { ...config, ...data },
      {
        reduced: instant || motionPreference.matches,
        onStart(topic) {
          presentation.screen.setTopic(topic, state.route.view);
          $("#thought-accessible").textContent = "";
          presentation.hands.reset(performance.now());
        },
        onComplete(topic) {
          if (state.writer?.selected === topic.id)
            $("#thought-accessible").textContent = state.writer.text;
        },
      },
    );
  }
  function jumpTopic(
    id,
    { record = true, focus = true, bookmark = false, anchor } = {},
  ) {
    const index = state.edition.topics.findIndex((topic) => topic.id === id);
    if (index < 0) return;
    if (record) stash();
    const entry = readingView.storyForJump(index, anchor);
    const target = entry?.article ?? state.topics[index];
    state.route = { ...state.route, view: "browse", topic: id };
    clipTopics();
    const clearance = parseFloat(
      getComputedStyle(document.documentElement).getPropertyValue(
        "--article-clearance",
      ),
    );
    scrollTo({
      top: scrollY + target.getBoundingClientRect().top - clearance,
      behavior: "instant",
    });
    if (record || bookmark) markTopicStart(id, record, entry?.article.id);
    mountResponse(index, entry);
    readingView.rememberPosition();
    presentation.screen.setTopic(state.edition.topics[index]);
    state.writer.setHidden(
      !presentation.powered || document.hidden,
      performance.now(),
    );
    state.writer.select(id, performance.now(), entry?.story);
    if (entry) wallStage?.request(id);
    else selectWall();
    state.selectionScroll = scrollY;
    if (focus)
      target.querySelector(".encounter-title").focus({ preventScroll: true });
    syncScene();
    render();
    wake();
  }

  function render() {
    const belongs =
      state.route.view === "reader" ||
      (state.writer?.active?.id === state.writer?.selected &&
        state.writer?.activeStory === state.writer?.selectedStory);
    const text = belongs ? state.writer?.text || "" : "";
    document.body.dataset.writing = String(
      belongs && !!state.writer?.writing && !state.writer.hidden,
    );
    document.body.dataset.topic = state.writer?.active?.id || "";
    presentation.screen.progress(state.writer?.progress || 0, text);
    readingView.paintWriting(text);
    if (!state.writer?.writing || state.writer.hidden) paint(0);
  }
  const playback = new FrameLoop({
    step(now) {
      power?.tick(now);
      state.writer?.tick(now);
      const contact = presentation.hands.tick(
        now,
        !!state.writer?.writing && !state.writer.hidden,
      );
      paint(presentation.hands.frame);
      if (contact)
        audio.tap({
          strength: 0.36,
          hand: presentation.hands.phase % 2,
          finger: presentation.hands.phase % 3,
        });
      render();
      scene.tick(now);
      wallStage?.tick(now);
      if (writerView?.dialog.open) writerView.tick(now);
    },
    needsFrame: () =>
      !!(
        writerView?.needsTick ||
        state.writer?.needsTick ||
        scene?.needsTick ||
        wallStage?.needsTick ||
        power?.needsTick
      ),
    hidden: () => document.hidden,
    onIdle: () => scene.sleep(),
  });
  function wake() {
    playback.wake();
  }
  function selectWall() {
    if (!wallStage || state.route.view !== "browse") return;
    const next = measureWallSet(state.topics, wallStage.key, mobile.matches);
    wallStage.request(next);
    wake();
    return next;
  }
  function selection(fromScroll = false) {
    if (
      state.route.view !== "browse" ||
      state.restoring ||
      !state.writer ||
      !state.topics.length
    )
      return;
    clipTopics();
    const wallChoice = selectWall();
    const story = readingView.visibleStory();
    if (wallStage && (wallChoice === "landing" || (!story && scrollY < 20))) {
      state.writer.setHidden(true, performance.now());
      render();
      wake();
      return;
    }
    const current = state.edition.topics.findIndex(
      (topic) => topic.id === state.writer.selected,
    );
    const focused = document.activeElement?.closest(
      "#topic-list a[data-topic]",
    );
    state.selectionScroll = scrollY;
    if (fromScroll && focused) {
      syncWriterVisibility();
      return;
    }
    const dominantIndex = wallChoice
      ? state.edition.topics.findIndex((topic) => topic.id === wallChoice)
      : -1;
    const index =
      story?.index ??
      (!fromScroll && current >= 0
        ? current
        : dominantIndex >= 0
          ? dominantIndex
          : Math.max(0, current));
    // A thought starts only where its full text and companion can be seen together.
    if (!story && !wallStage && !responseVisible(index)) {
      syncWriterVisibility();
      render();
      wake();
      return;
    }
    const selected = state.edition.topics[index];
    if (current !== index) {
      state.rendered = "";
      $("#thought-text").textContent = "";
      presentation.screen.setTopic(selected);
    }
    mountResponse(index, story);
    state.writer.setHidden(
      !presentation.powered || document.hidden,
      performance.now(),
    );
    state.writer.select(selected.id, performance.now(), story?.story);
    syncWriterVisibility();
    syncScene();
    if (state.writer.pending) $("#thought-accessible").textContent = "";
    render();
    wake();
  }
  let selectionFrame = 0,
    selectionTimer = 0;
  function scheduleSelection() {
    if (selectionFrame) return;
    selectionFrame = requestAnimationFrame(() => {
      selectionFrame = 0;
      clipTopics();
      syncScene();
      scene.invalidate();
      clearTimeout(selectionTimer);
      if (
        state.route.view === "browse" &&
        !state.restoring &&
        Math.abs(scrollY - state.selectionScroll) > 0.1
      ) {
        selection(true);
      }
    });
  }
  listen(window, "scroll", scheduleSelection, { passive: true });
  let layoutFrame = 0;
  listen($("#topic-list"), "focusin", (event) => {
    const link = event.target.closest("a[data-topic]");
    if (
      !link ||
      state.restoring ||
      state.route.view !== "browse" ||
      !state.writer
    )
      return;
    const index = state.edition.topics.findIndex(
      (topic) => topic.id === link.dataset.topic,
    );
    mountResponse(index);
    presentation.screen.setTopic(state.edition.topics[index]);
    state.writer.setHidden(
      !presentation.powered || document.hidden,
      performance.now(),
    );
    state.writer.select(state.edition.topics[index].id, performance.now());
    selectWall();
    clipTopics();
    const bounds = link.getBoundingClientRect();
    const top = parseFloat(
      getComputedStyle(document.documentElement).getPropertyValue(
        "--list-clearance",
      ),
    );
    if (bounds.top < top)
      scrollBy({ top: bounds.top - top, behavior: "instant" });
    else if (bounds.bottom > innerHeight - 16)
      scrollBy({ top: bounds.bottom - innerHeight + 16, behavior: "instant" });
    state.selectionScroll = scrollY;
    syncWriterVisibility();
    syncScene();
    render();
    wake();
  });
  // Wheel/touch navigation takes ownership back from a previously focused topic.
  const releaseTopicFocus = (event) => {
    if (event.target.closest?.("#screen")) return;
    if (document.activeElement?.matches("#topic-list a"))
      document.activeElement.blur();
  };
  listen(window, "wheel", releaseTopicFocus, { passive: true });
  listen(window, "touchstart", releaseTopicFocus, { passive: true });
  function scheduleLayout() {
    if (!layoutFrame) layoutFrame = requestAnimationFrame(measureLayout);
  }
  listen(window, "resize", scheduleLayout, { passive: true });
  if (window.visualViewport)
    listen(window.visualViewport, "resize", scheduleLayout, { passive: true });
  document.fonts?.ready.then(scheduleLayout);
  const geometryObserver = new ResizeObserver(scheduleLayout);
  geometryObserver.observe($(".thought-space"));
  geometryObserver.observe($(".masthead"));
  geometryObserver.observe($(".artwork"));
  listen(mobile, "change", () => {
    syncScene();
    scheduleLayout();
  });
  const soundControls = createSoundControls({
    audio,
    isWriting: () => !!state.writer?.writing,
    storageKey: soundStorageKey,
  });
  listen($("#edition-archive"), "toggle", scheduleLayout, { capture: true });
  const unlock = (event) => {
    if (event.target.closest?.("#sound, #keyboard-profile")) return;
    void audio.unlock();
  };
  listen(window, "pointerdown", unlock);
  listen(window, "keydown", unlock);
  listen(document, "visibilitychange", () => {
    syncWriterVisibility();
    audio.setHidden(document.hidden);
    syncScene();
    if (document.hidden) {
      playback.cancel();
      paint(0);
    } else {
      selectWall();
      presentation.hands.reset(performance.now());
      wake();
    }
  });
  listen(motionPreference, "change", () => {
    state.writer?.setReduced(
      state.route.view === "reader" || motionPreference.matches,
    );
    wallStage?.setReduced(motionPreference.matches);
    render();
    wake();
  });
  const navigation = createNavigation({
    state,
    config,
    store,
    sceneryStore,
    translations,
    browseStates,
    viewScroll,
    json,
    graphics: {
      scene,
      wallStage,
      setPose,
      prepareBrowsePose: poses.prepare,
      manifest,
      paint,
      getScreen: () => presentation.screen,
    },
    reading: {
      restoreStoryAnchor: readingView.restoreStoryAnchor,
      leaveEdition: readingView.leaveEdition,
      restoreArchiveFocus: readingView.restoreArchiveFocus,
      parkResponse,
      drawTopics,
      makeWriter,
      mountResponse,
      measureLayout,
      jumpTopic,
      selection,
      render,
      wake,
      syncScene,
      syncWriterVisibility,
      cancelPlayback: () => {
        playback.cancel();
        clearTimeout(selectionTimer);
      },
    },
    view: { readerTarget, topicSection, response, motionPreference },
  });
  const { stash, navigate, showRoute, markTopicStart } = navigation;
  listen(document, "click", (event) => {
    const storyLink = event.target.closest?.(".story-contents a");
    if (
      wallStage &&
      storyLink &&
      event.button === 0 &&
      !event.metaKey &&
      !event.ctrlKey &&
      !event.shiftKey &&
      !event.altKey
    ) {
      const section = document.getElementById(storyLink.hash.slice(1));
      if (section) {
        event.preventDefault();
        stash();
        const id = section.closest(".topic").dataset.id;
        jumpTopic(id, { record: false, focus: false });
        section.scrollIntoView({ block: "start", behavior: "instant" });
        section.tabIndex = -1;
        section.focus({ preventScroll: true });
        history.pushState(
          { quiet: true, scrollY },
          "",
          routeHref({
            edition: state.route.edition,
            view: "reader",
            topic: id,
          }) + storyLink.hash,
        );
        state.selectionScroll = scrollY;
      }
      return;
    }
    const a = event.target.closest?.("a[data-navigate]");
    if (
      !a ||
      event.button !== 0 ||
      event.metaKey ||
      event.ctrlKey ||
      event.shiftKey ||
      event.altKey
    )
      return;
    event.preventDefault();
    const next = routeFromURL(a.href, config.defaultEdition);
    if (
      state.route.view === "reader" &&
      a.classList.contains("back-link") &&
      history.state?.fromBrowse === next.edition
    ) {
      stash();
      history.back();
    } else navigate(a.href, { source: a });
  });
  listen(window, "popstate", () => {
    stash(false);
    void showRoute({ pop: true });
  });
  listen($("#language"), "change", async (event) => {
    if (
      !(await changeLanguage(
        event.target,
        translations,
        store.entries.find((entry) => entry.id === state.route.edition),
      ))
    )
      return;
    const selectedRow = state.writer?.selectedStory
      ? document.getElementById(
          "story-" +
            state.writer.selected +
            "-" +
            state.writer.selectedStory.id,
        )
      : state.topics.find((row) => row.dataset.id === state.writer?.selected);
    const position = {
      anchor: state.writer?.selectedStory ? selectedRow?.id : null,
      selected: state.writer?.selected,
      scrollY,
      articleOffset:
        state.route.view === "browse" && scrollY >= 20 && selectedRow
          ? -selectedRow.getBoundingClientRect().top / selectedRow.offsetHeight
          : null,
    };
    stash();
    browseStates.clear();
    soundControls.refresh();
    wallStage?.renderSources();
    presentation.replaceScreen();
    power?.refresh();
    await showRoute({ languageChange: position });
  });
  soundControls.refresh();
  if (document.hidden) audio.setHidden(true);
  else void audio.unlock();
  history.replaceState({ ...history.state, quiet: true }, "", location.href);
  writerView = config.writerView?.enabled
    ? await (
        await import("./writer-view.mjs")
      ).mountWriterView({
        surface: canvas,
        wake,
        laptop: $("#screen"),
        reduced: () => motionPreference.matches,
        settings: {
          ...config.writerView,
          environment,
          finish: roomFinish,
          floorPaper: scene.floorPaper,
        },
        geometry,
        crack: config.room.artworks.crack,
        article: () =>
          state.topics
            .find((row) => row.dataset.id === state.writer?.selected)
            ?.querySelector(".encounter-body") ||
          state.topics[0]?.querySelector(".encounter-body"),
        snapshot: () => ({
          lampOn: scene?.lampOn ?? true,
          fixture: scene?.fixtureState,
          frame: scene?.frame,
          connection: power?.snapshot,
          readerLayout: {
            surface: canvas.getBoundingClientRect(),
            sourceSize: canvas.width,
          },
          collection: wallStage?.capturePlacements() || [],
        }),
      })
    : null;
  await scene.initialize();
  paint(0);
  await showRoute({ initial: true });
  function dispose() {
    lifetime.dispose();
    writerView?.dispose();
    soundControls.dispose();
    navigation.dispose();
    readingView.leaveEdition();
    playback.cancel();
    cancelAnimationFrame(selectionFrame);
    cancelAnimationFrame(layoutFrame);
    clearTimeout(selectionTimer);
    playback.dispose();
    state.writer?.setHidden(true, performance.now());
    presentation.dispose();
    audio.setHidden(true);
    wallStage?.dispose();
    power?.dispose();
    scene.dispose();
    poses.dispose();
    themeObserver.disconnect();
    geometryObserver.disconnect();
    store.dispose();
    sceneryStore.dispose();
    translations.dispose();
    browseStates.clear();
    viewScroll.clear();
  }
  listen(window, "pagehide", (event) => {
    playback.cancel();
    cancelAnimationFrame(selectionFrame);
    cancelAnimationFrame(layoutFrame);
    if (!event.persisted) dispose();
    else scene.setVisible(false);
  });
  listen(window, "pageshow", (event) => {
    if (event.persisted) {
      poses.resume(
        () => state.route.view === "browse" && !state.navigating,
        setPose,
      );
      syncScene();
      scheduleLayout();
      wake();
    }
  });
  Object.defineProperty(window, "quietThoughts", {
    value: Object.freeze({
      get scene() {
        return scene.diagnostics;
      },
      get power() {
        return power
          ? {
              ...power.snapshot,
              points: power.snapshot.points.map((p) => [...p]),
            }
          : null;
      },
      get stage() {
        return wallStage?.diagnostics;
      },
      get pov() {
        return writerView?.room
          ? {
              ...writerView.room.collection.diagnostics,
              environment: writerView.room.environmentDiagnostics,
              materials: writerView.room.materials.diagnostics,
              observation: writerView.room.observation.diagnostics,
              eyes: writerView.room.eyes.diagnostics,
              resources: { ...writerView.room.renderer.info.memory },
              shadowSpan: writerView.room.shadowSpan,
              ceiling: writerView.room.ceiling?.diagnostics || null,
              observers: writerView.room.observers?.diagnostics || null,
              controller: writerView.room.control?.diagnostics || null,
              viewpoint: {
                eye: writerView.room.eye.toArray(),
                forward: writerView.room.forward,
              },
              draws: writerView.room.renderer.info.render.calls,
              peakDraws: writerView.room.peakDraws,
            }
          : null;
      },
      pixelAt: (x, y) => scene.pixelAt(x, y),
      roomPixels: (points) => writerView?.room?.sampleSurfaces(points) || [],
      getGLError: () => scene.getError(),
      dispose,
      get state() {
        return {
          language: currentLanguage(),
          model: manifest.model,
          pose: presentation.pose.id,
          browsePose: poses.current.id,
          resting: presentation.pose.kind === "rest",
          powered: power?.powered ?? true,
          edition: state.edition?.edition.id,
          view: state.navigating ? "loading" : state.route.view,
          topicCount: state.edition?.topics.length || 0,
          selected: state.writer?.selected,
          active: state.writer?.active?.id,
          writing: !!state.writer?.writing && !state.writer.hidden,
          paused: !!state.writer?.hidden,
          text: state.writer?.text || "",
          progress: state.writer?.progress || 0,
          frame: painted,
          reduced: motionPreference.matches,
          pending: !!state.writer?.pending,
          sound: audio.state,
          scene: scene.diagnostics,
        };
      },
    }),
  });
}
main().catch((error) => {
  $("#error").hidden = false;
  $("#error").textContent = `${error.message} Please reload the local preview.`;
  console.error(error);
});
