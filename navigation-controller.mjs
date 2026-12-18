import {
  routeFromURL,
  routeHref,
  routeKey,
  validateAbout,
} from "./content.mjs";
import { t, localizeContent, currentLanguage, setLanguage } from "./i18n.mjs";
import {
  element,
  renderReader,
  renderAbout,
  renderMissing,
} from "./reader.mjs";
import {
  bookmarkEditionArchive,
  renderEditionPicker,
} from "./edition-picker.mjs";
import { createEditionIndex } from "./edition-index.mjs";
import { poseForView } from "./typist.mjs";
import { renderEditionHeader } from "./edition-header.mjs";
import { validateStage } from "./stage-motion.mjs";
export function createNavigation({
  state,
  config,
  store,
  sceneryStore,
  translations,
  browseStates,
  viewScroll,
  json,
  graphics,
  reading,
  view,
}) {
  const {
    scene,
    wallStage,
    setPose,
    prepareBrowsePose,
    manifest,
    paint,
    getScreen,
  } = graphics;
  const {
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
    cancelPlayback,
  } = reading;
  const { readerTarget, topicSection, response, motionPreference } = view;
  const $ = (selector) => document.querySelector(selector);
  const editionIndex =
    document.body.dataset.openingStudy === "front-matter"
      ? createEditionIndex(topicSection, $("#edition-date"))
      : null;
  let transition = 0,
    aboutPromise,
    aboutCollectionPromise;
  function stash(writeHistory = true, source) {
    if (!state.edition) return;
    viewScroll.set(routeKey(state.route), scrollY);
    if (state.route.view === "browse" && state.writer)
      browseStates.set(state.route.edition, {
        writer: state.writer,
        scrollY,
        selected: state.writer.selected,
      });
    state.writer?.setHidden(true, performance.now());
    if (writeHistory)
      history.replaceState(
        {
          ...history.state,
          quiet: true,
          scrollY,
          editionArchive:
            state.route.view === "browse"
              ? editionIndex
                ? editionIndex.bookmark(source)
                : bookmarkEditionArchive($("#edition-archive"))
              : null,
        },
        "",
        location.href,
      );
  }
  function settleFocus(selector) {
    requestAnimationFrame(() => $(selector)?.focus({ preventScroll: true }));
  }
  async function showRoute({
    pop = false,
    initial = false,
    languageChange = null,
    editionStart = false,
  } = {}) {
    const previous = state.route;
    const previousView = previous.view;
    const token = ++transition;
    const archiveBookmark =
      pop || languageChange ? history.state?.editionArchive : null;
    state.navigating = true;
    editionIndex?.close();
    reading.leaveEdition();
    cancelPlayback();
    if (wallStage) {
      wallStage.setVisible(false);
      $(".landing").prepend(wallStage.host);
      if (wallStage.menu) document.body.append(wallStage.menu);
    }
    state.route = routeFromURL(location.href, config.defaultEdition);
    scene.setVisible(false);
    document.body.dataset.view = "loading";
    document.body.dataset.writing = "false";
    topicSection.hidden = true;
    readerTarget.hidden = false;
    readerTarget.replaceChildren(
      element("p", t("Opening this edition…"), "loading-note"),
    );
    state.writer = null;
    parkResponse();
    state.rendered = "";
    $("#thought-text").textContent = "";
    $("#thought-accessible").textContent = "";
    getScreen().clear();
    paint(0);
    try {
      if (state.route.view === "missing")
        throw Error("This address does not identify an available page.");
      const selected = await store.select(state.route.edition);
      if (!selected || token !== transition) return;
      const entry = store.entries.find(
        (item) => item.id === selected.edition.id,
      );
      const [scenery, copy] = await Promise.all([
        sceneryStore.load(entry, selected),
        translations.load(currentLanguage(), entry),
      ]);
      if (token !== transition) return;
      setLanguage(currentLanguage(), copy);
      if (state.route.view !== "about") wallStage?.setEdition(scenery);
      state.edition = localizeContent(selected);
      getScreen().setTopics(state.edition.topics);
      if (
        state.route.topic &&
        !state.edition.topics.some((topic) => topic.id === state.route.topic)
      )
        throw Error("This topic is not in the selected edition.");
      if (wallStage && state.route.view === "reader")
        state.route = { ...state.route, view: "browse" };
      const activate = await prepareBrowsePose(
        !initial &&
          !languageChange &&
          state.route.view === "browse" &&
          (previousView !== "browse" ||
            previous.edition !== state.route.edition),
      );
      if (token !== transition) return;
      const { pose, unplug } = activate();
      setPose(
        poseForView(manifest, pose, config.typist.readerPose, state.route.view),
        unplug,
      );
      getScreen().setTopics(state.edition.topics);
      renderEditionHeader(state.edition);
      $(".scene").hidden = state.route.view === "about";
      if (state.route.view === "about")
        $("#about-link").setAttribute("aria-current", "page");
      else $("#about-link").removeAttribute("aria-current");
      $(".wordmark").href = routeHref({ edition: state.route.edition });
      $("#about-link").href = routeHref({
        edition: state.route.edition,
        view: "about",
      });
      topicSection.hidden = state.route.view !== "browse";
      readerTarget.hidden = state.route.view === "browse";
      state.rendered = "";
      let archiveFocus;
      if (state.route.view === "browse") {
        if (editionIndex)
          editionIndex.render(store.entries, state.route.edition);
        else
          archiveFocus = renderEditionPicker(
            $("#edition-days"),
            $("#edition-archive"),
            store.entries,
            state.route.edition,
            config.layout.recentEditionCount,
            archiveBookmark,
          );
        drawTopics();
        state.writer =
          (!editionStart && browseStates.get(state.route.edition)?.writer) ||
          makeWriter(state.edition);
        if (
          languageChange?.selected &&
          state.edition.topics.some(
            (topic) => topic.id === languageChange.selected,
          )
        )
          state.writer.select(languageChange.selected, performance.now());
        mountResponse(
          Math.max(
            0,
            state.edition.topics.findIndex(
              (topic) => topic.id === state.writer.selected,
            ),
          ),
        );
        state.writer.setReduced(motionPreference.matches);
        syncWriterVisibility();
        if (state.writer.active) {
          getScreen().setTopic(state.writer.active, state.route.view);
          getScreen().progress(state.writer.progress, state.writer.text);
        } else getScreen().clear();
        $(".edition-note").textContent =
          `${t("Fictional edition")} · ${state.edition.topics.length} ${t("topics")}`;
        document.title = `${state.edition.edition.title} — Inbox Riot`;
        render();
      } else if (state.route.view === "reader") {
        const topic = state.edition.topics.find(
          (topic) => topic.id === state.route.topic,
        );
        renderReader(readerTarget, state.edition, topic);
        readerTarget.querySelector("h1").after(response);
        state.writer = makeWriter(state.edition, true);
        const now = performance.now();
        state.writer.select(topic.id, now - config.timing.selectionDelayMs);
        state.writer.tick(now);
        getScreen().openApp("browser");
        wallStage?.request(topic.id);
        if (document.hidden) state.writer.setHidden(true, performance.now());
        document.title = `${topic.sentence} — Inbox Riot`;
      } else {
        aboutPromise ??= json(config.aboutPath)
          .then(validateAbout)
          .catch((error) => {
            aboutPromise = null;
            throw error;
          });
        const about = await aboutPromise;
        if (token !== transition) return;
        const collection = !!wallStage && !!about.collection;
        renderAbout(readerTarget, localizeContent(about), state.route.edition, {
          collection,
        });
        if (collection) {
          aboutCollectionPromise ??= json(about.collection.stage)
            .then(validateStage)
            .catch((error) => {
              aboutCollectionPromise = null;
              throw error;
            });
          const personal = await aboutCollectionPromise;
          if (token !== transition) return;
          wallStage.setEdition(personal);
          $(".about-wall-slot").append(wallStage.host);
          wallStage.paint();
        }
        getScreen().clear();
        $("#thought-text").textContent = "";
        $("#thought-accessible").textContent = "";
        document.title = t("About Lucas — Inbox Riot");
      }
      document.body.dataset.view = state.route.view;
      syncScene();
      state.restoring = true;
      measureLayout();
      await new Promise(requestAnimationFrame);
      if (token !== transition) return;
      const translatedRow =
        languageChange?.selected && !archiveBookmark
          ? (document.getElementById(languageChange.anchor) ??
            state.topics.find(
              (row) => row.dataset.id === languageChange.selected,
            ))
          : null;
      const translatedScroll =
        translatedRow && languageChange.articleOffset != null
          ? scrollY +
            translatedRow.getBoundingClientRect().top +
            translatedRow.offsetHeight * languageChange.articleOffset
          : languageChange?.scrollY;
      const saved = editionStart
        ? 0
        : languageChange
          ? translatedScroll
          : pop
            ? (history.state?.scrollY ?? viewScroll.get(routeKey(state.route)))
            : state.route.view === "browse" && !state.route.topic
              ? browseStates.get(state.route.edition)?.scrollY
              : 0;
      window.scrollTo(0, saved || 0);
      await new Promise(requestAnimationFrame);
      if (token !== transition) return;
      state.restoring = false;
      state.selectionScroll = scrollY;
      state.navigating = false;
      if (state.route.view === "browse") {
        // Recompute a heading jump after reflow. Keep a scrolled reading position.
        const restoreReadingDepth =
          pop && history.state?.scrollY && history.state.topicStartY !== saved;
        if (
          wallStage &&
          state.route.topic &&
          !languageChange &&
          !restoreReadingDepth
        ) {
          jumpTopic(state.route.topic, {
            record: false,
            focus: !initial,
            bookmark: true,
            anchor: location.hash.slice(1) || undefined,
          });
        } else selection(true);
        if (
          wallStage &&
          location.hash &&
          !languageChange &&
          (initial || !history.state?.scrollY)
        ) {
          reading.restoreStoryAnchor(location.hash.slice(1));
        }
      }
      render();
      getScreen().transition(
        !initial &&
          !motionPreference.matches &&
          previousView !== state.route.view &&
          ["browse", "reader"].includes(previousView) &&
          ["browse", "reader"].includes(state.route.view),
      );
      wake();
      if (languageChange) {
        $("#language").focus({ preventScroll: true });
        if (editionIndex && archiveBookmark)
          editionIndex.restore(archiveBookmark);
      } else if (
        editionIndex &&
        archiveBookmark &&
        state.route.view === "browse"
      ) {
        editionIndex.restore(archiveBookmark);
      } else if (archiveFocus) {
        reading.restoreArchiveFocus(archiveFocus);
      } else if (
        editionStart ||
        (pop && history.state?.editionStart && !saved)
      ) {
        const title = $("#edition-title");
        title.tabIndex = -1;
        title.focus({ preventScroll: true });
      } else if (!initial) {
        if (state.route.view === "browse") {
          const story = state.writer.selectedStory;
          const row = story
            ? document.getElementById(
                "story-" + state.writer.selected + "-" + story.id,
              )
            : state.topics.find(
                (row) => row.dataset.id === state.writer.selected,
              );
          if (row) {
            state.restoring = true;
            row
              .querySelector(wallStage ? ".encounter-title" : ".read-story")
              .focus({ preventScroll: true });
            state.restoring = false;
          }
        } else settleFocus("#reading-view h1");
      }
    } catch (error) {
      if (token !== transition) return;
      state.restoring = false;
      state.navigating = false;
      state.writer = null;
      state.route = { ...state.route, view: "missing" };
      document.body.dataset.view = "missing";
      $(".scene").hidden = true;
      syncScene();
      topicSection.hidden = true;
      readerTarget.hidden = false;
      parkResponse();
      renderMissing(readerTarget, t(error.message), config.defaultEdition);
      getScreen().clear();
      $("#thought-text").textContent = "";
      render();
      window.scrollTo(0, 0);
      settleFocus("#reading-view h1");
    }
  }
  function navigate(href, { replace = false, source } = {}) {
    const fromBrowse =
      state.route.view === "browse" ? state.route.edition : null;
    const editionStart = Boolean(
      (editionIndex && source?.closest(".edition-dateline")) ||
      source?.closest(".sheet-editions"),
    );
    stash(true, source);
    history[replace ? "replaceState" : "pushState"](
      { quiet: true, fromBrowse, scrollY: 0, editionStart },
      "",
      href,
    );
    void showRoute({ editionStart });
  }

  function markTopicStart(topic, record, anchor) {
    const topicStartY = scrollY;
    if (record) {
      history.pushState(
        { quiet: true, scrollY: 0, topicStartY },
        "",
        routeHref({ edition: state.route.edition, view: "reader", topic }) +
          (anchor ? "#" + anchor : ""),
      );
    } else {
      history.replaceState({ ...history.state, topicStartY }, "");
    }
  }

  return {
    stash,
    navigate,
    showRoute,
    markTopicStart,
    dispose() {
      transition++;
    },
  };
}
