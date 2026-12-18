import { renderEncounter } from "./encounters.mjs";
import { element } from "./reader.mjs";
import { t } from "./i18n.mjs";
import { createStoryNavigator } from "./story-navigator.mjs";
import { Lifetime } from "./lifetime.mjs";

// Keep the same paragraph in sight when the room moves beside the text.
function trackPosition(opening, current) {
  let width = innerWidth,
    mark;
  const offset = (target) => {
    return parseFloat(
      document.documentElement.style.getPropertyValue(
        target === opening ? "--switcher-top" : "--article-clearance",
      ),
    );
  };
  function remember() {
    if (innerWidth !== width) return;
    const target =
      opening.getBoundingClientRect().bottom > offset(opening)
        ? opening
        : current().article;
    if (!target.offsetHeight) return;
    mark = {
      target,
      fraction:
        (offset(target) - target.getBoundingClientRect().top) /
        target.offsetHeight,
    };
  }
  const lifetime = new Lifetime();
  lifetime.listen(window, "scrollend", remember, { passive: true });
  return {
    remember,
    reflow() {
      if (innerWidth === width) return;
      width = innerWidth;
      if (!mark || scrollY <= 0) return;
      const { target, fraction } = mark;
      if (
        !target.offsetHeight ||
        (target !== opening && target !== current().article)
      )
        return;
      scrollBy({
        top:
          target.getBoundingClientRect().top +
          fraction * target.offsetHeight -
          offset(target),
        behavior: "instant",
      });
    },
    dispose: () => lifetime.dispose(),
  };
}

export function createReadingView({
  state,
  mobile,
  scene,
  wallStage,
  response,
  jumpTopic,
  syncScene,
  selection,
  isPowered = () => true,
}) {
  const $ = (selector) => document.querySelector(selector);
  let storyNav,
    position,
    editionId,
    subject = "",
    typingSummary = null;
  function clipTopics() {
    const stageBottom =
      wallStage &&
      (mobile.matches || innerHeight < 481) &&
      state.route.view === "browse"
        ? $("#mobile-stage").getBoundingClientRect().bottom
        : 0;
    const headerBottom =
      Math.max($(".masthead").getBoundingClientRect().bottom, stageBottom) + 8;
    document.documentElement.style.setProperty(
      "--list-clearance",
      `${headerBottom + 12}px`,
    );
    const switcher = $("#topic-switcher");
    const switcherHeight =
      switcher && !switcher.hidden ? switcher.offsetHeight : 0;
    document.documentElement.style.setProperty(
      "--switcher-top",
      `${headerBottom - 8}px`,
    );
    document.documentElement.style.setProperty(
      "--article-clearance",
      `${headerBottom + switcherHeight + 24}px`,
    );
  }

  function parkResponse() {
    $("#thought-parking").append(response);
  }
  function positionScene(index) {
    const host =
      (mobile.matches || innerHeight < 481) && state.route.view === "browse"
        ? wallStage
          ? $("#mobile-stage")
          : state.topics[index]?.querySelector(".encounter-art")
        : $(".landing");
    if (wallStage) {
      const wallHost =
        state.route.view === "about"
          ? $(".about-wall-slot")
          : (mobile.matches || innerHeight < 481) &&
              state.route.view === "browse"
            ? host
            : $(".landing");
      if (wallHost && $(".wall-collection").parentElement !== wallHost)
        wallHost.prepend($(".wall-collection"));
      wallStage.paint();
    }
    if (host && $(".scene").parentElement !== host) {
      host.prepend($(".scene"));
      scene?.invalidate();
    }
  }
  function mountResponse(index, entry) {
    const row = state.topics[index];
    if (!row) return;
    state.topics.forEach((topic, i) =>
      topic.setAttribute("aria-current", String(i === index)),
    );
    row.querySelector(".encounter-thought-slot")?.append(response);
    if (storyNav) {
      storyNav.select(entry ?? storyNav.forTopic(index) ?? storyNav.current());
    } else if ($("#topic-picker")) {
      $("#topic-picker").value = row.dataset.id;
      $("#previous-topic").disabled = index === 0;
      $("#next-topic").disabled = index === state.topics.length - 1;
    }
    positionScene(index);
  }
  function responseVisible(index) {
    const box = state.topics[index]
      ?.querySelector(".encounter-response")
      ?.getBoundingClientRect();
    const top =
      parseFloat(
        getComputedStyle(document.documentElement).getPropertyValue(
          "--list-clearance",
        ),
      ) - 12 || $(".masthead").getBoundingClientRect().bottom + 8;
    return !!box && box.top >= top && box.bottom <= innerHeight - 8;
  }
  function syncWriterVisibility() {
    if (!state.writer) return;
    const index = state.edition.topics.findIndex(
      (topic) => topic.id === state.writer.selected,
    );
    state.writer.setHidden(
      !isPowered() ||
        document.hidden ||
        (state.route.view === "browse" &&
          ((!wallStage && !storyNav && !responseVisible(index)) ||
            (wallStage &&
              scrollY < 20 &&
              (!storyNav || state.edition.edition.introduction)))),
      performance.now(),
    );
  }

  function drawTopics() {
    parkResponse();
    const subjects = state.edition.subjects
      ? new Map(state.edition.subjects.map(({ id, label }) => [id, label]))
      : undefined;
    state.topics = state.edition.topics.map((topic) =>
      renderEncounter(topic, subjects, state.edition.edition.fictional),
    );
    $("#topic-list").replaceChildren(...state.topics);
    storyNav = undefined;
    if (editionId !== state.edition.edition.id) subject = "";
    editionId = state.edition.edition.id;
    if (subjects) {
      $("#topic-switcher")?.remove();
      storyNav = createStoryNavigator(state.edition, state.topics, {
        subject,
        filter: (id) => (subject = id),
        jump: ({ topic, article }, options) =>
          jumpTopic(topic.id, { ...options, anchor: article.id }),
      });
      $("#topic-list").before(storyNav.nav);
      if (
        wallStage &&
        state.edition.edition.introduction &&
        !document.body.dataset.openingStudy
      )
        position = trackPosition($("#edition-opening"), storyNav.current);
    } else renderTopicSwitcher();
  }

  function renderTopicSwitcher() {
    $("#topic-switcher")?.remove();
    if (!wallStage) return;
    const nav = element("nav", undefined, "topic-switcher");
    nav.id = "topic-switcher";
    nav.setAttribute("aria-label", t("Topic navigation"));
    const select = element("select");
    select.id = "topic-picker";
    select.setAttribute("aria-label", t("Jump to a topic"));
    state.edition.topics.forEach((topic, i) => {
      const option = element(
        "option",
        `${i + 1} / ${state.topics.length} · ${topic.sentence}`,
      );
      option.value = topic.id;
      select.append(option);
    });
    select.addEventListener("change", () => jumpTopic(select.value));
    nav.append(select);
    for (const [id, label, delta, symbol] of [
      ["previous-topic", "Previous topic", -1, "←"],
      ["next-topic", "Next topic", 1, "→"],
    ]) {
      const button = element("button", symbol);
      button.id = id;
      button.type = "button";
      button.setAttribute("aria-label", t(label));
      button.title = t(label);
      button.addEventListener("click", () => {
        const index = Math.max(
          0,
          state.edition.topics.findIndex(
            (topic) => topic.id === state.writer?.selected,
          ),
        );
        const topic = state.edition.topics[index + delta];
        if (topic) jumpTopic(topic.id);
      });
      nav.append(button);
    }
    $("#topic-list").before(nav);
  }

  function measureLayout() {
    document.documentElement.classList.remove("reading-flow");
    const index = Math.max(
      0,
      state.edition?.topics.findIndex(
        (topic) => topic.id === state.writer?.selected,
      ) ?? 0,
    );
    storyNav?.setMobile(
      Boolean(
        position &&
        (mobile.matches || innerHeight < 481) &&
        document.body.dataset.view === "browse",
      ),
    );
    positionScene(index);
    if (
      !state.edition ||
      document.body.dataset.view === "loading" ||
      !["browse", "reader"].includes(state.route.view)
    ) {
      syncScene();
      return;
    }
    const root = document.documentElement;
    const sample = state.topics[0]?.querySelector(".encounter-static-thought");
    if (state.route.view === "browse" && sample) {
      const probe = document.createElement("p");
      probe.className = "thought-measure";
      const styles = getComputedStyle(sample);
      probe.style.width = `${sample.parentElement.clientWidth}px`;
      for (const property of [
        "fontFamily",
        "fontSize",
        "fontWeight",
        "lineHeight",
        "letterSpacing",
      ])
        probe.style[property] = styles[property];
      document.body.append(probe);
      let height = 0;
      for (const topic of state.edition.topics) {
        probe.textContent = topic.thought;
        height = Math.max(
          height,
          Math.ceil(probe.getBoundingClientRect().height) + 4,
        );
      }
      probe.remove();
      root.style.setProperty("--response-height", `${height}px`);
    }
    root.style.setProperty(
      "--art-budget",
      `${mobile.matches ? 128 : Math.min(640, innerHeight - 140)}px`,
    );
    clipTopics();
    position?.reflow();
    syncScene();
    scene.invalidate();
    selection();
  }

  function restoreStoryAnchor(id) {
    const article = document.getElementById(id);
    if (!article?.classList.contains("article-story")) return;
    if (storyNav) {
      jumpTopic(article.closest(".topic").dataset.id, {
        record: false,
        focus: false,
        anchor: id,
      });
    } else {
      article.scrollIntoView({ block: "start", behavior: "instant" });
      selection(true);
    }
  }

  function paintWriting(text) {
    const writer = state.writer;
    if (state.rendered !== text) {
      state.rendered = text;
      $("#thought-text").textContent = text;
    }
    for (const row of state.topics)
      row.dataset.thoughtReady = String(
        writer?.active?.id === row.dataset.id &&
          writer?.selected === row.dataset.id,
      );
    const entry = storyNav?.current();
    // The opening can keep the writer paused before the first story is selected.
    const showTyping =
      state.route.view === "browse" &&
      entry &&
      writer &&
      !writer.reduced &&
      isPowered() &&
      (writer.selected === null ||
        (writer.selectedStory === entry.story &&
          (writer.pending || writer.writing)));
    const next = showTyping
      ? entry.article.querySelector(".summary-typing")
      : null;
    if (typingSummary !== next) {
      if (typingSummary) {
        typingSummary.hidden = true;
        typingSummary.textContent = "";
      }
      typingSummary = next;
      if (typingSummary) typingSummary.hidden = false;
    }
    if (typingSummary && typingSummary.textContent !== text)
      typingSummary.textContent = text;
  }

  return {
    rememberPosition: () => position?.remember(),
    leaveEdition() {
      position?.dispose();
      position = undefined;
      storyNav?.setMobile(false);
    },
    restoreArchiveFocus(target) {
      storyNav?.openArchive();
      target.focus({ preventScroll: !target.closest("dialog[open]") });
    },
    visibleStory: () => storyNav?.visibleStory(),
    storyForJump: (index, anchor) => storyNav?.reveal(index, anchor),
    restoreStoryAnchor,
    paintWriting,
    clipTopics,
    parkResponse,
    positionScene,
    mountResponse,
    responseVisible,
    syncWriterVisibility,
    drawTopics,
    measureLayout,
  };
}
