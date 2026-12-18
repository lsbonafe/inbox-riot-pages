import { mountMobileReader } from "./mobile-reader.mjs";
import { t } from "./i18n.mjs";
import { element } from "./reader.mjs";
import { measureVisibleText } from "./text-selection.mjs";

export function createStoryNavigator(edition, rows, { subject, filter, jump }) {
  const entries = edition.topics.flatMap((topic, index) =>
    [...rows[index].querySelectorAll(".article-story")].map((article, i) => ({
      index,
      topic,
      story: topic.stories[i],
      article,
      value: i === 0 ? topic.id : article.id,
    })),
  );
  const nav = element("nav", undefined, "topic-switcher story-switcher");
  nav.id = "topic-switcher";
  nav.setAttribute("aria-label", t("Story navigation"));
  const chips = element("div", undefined, "subject-chips");
  chips.setAttribute("role", "group");
  chips.setAttribute("aria-label", t("Filter by subject"));
  const controls = element("div", undefined, "story-jump-controls");
  const picker = element("select");
  picker.id = "topic-picker";
  picker.setAttribute("aria-label", t("Jump to a story"));
  controls.append(picker);
  let visible = entries;
  let active, mobile;
  const arrows = [
    ["previous-topic", "Previous story", "←", -1],
    ["next-topic", "Next story", "→", 1],
  ].map(([id, label, symbol, step]) => {
    const button = element("button", symbol);
    button.id = id;
    button.type = "button";
    button.title = t(label);
    button.setAttribute("aria-label", t(label));
    button.addEventListener("click", () => {
      const target = visible[visible.indexOf(active) + step];
      if (target) jump(target);
    });
    controls.append(button);
    return button;
  });
  const choices = [
    { id: "", label: t("All stories") },
    ...edition.subjects,
  ].map(({ id, label }) => {
    const button = element("button", label);
    button.type = "button";
    button.addEventListener("click", () => choose(id));
    chips.append(button);
    return { id, label, button };
  });
  picker.addEventListener("change", () =>
    jump(visible.find(({ value }) => value === picker.value)),
  );
  nav.append(chips, controls);

  function choose(id) {
    if (id === subject) return;
    applyFilter(id);
    jump(active, { focus: false });
  }
  function select(entry) {
    active = entry;
    const index = visible.indexOf(entry);
    picker.value = entry.value;
    arrows[0].disabled = index <= 0;
    arrows[1].disabled = index >= visible.length - 1;
    mobile?.update(index, visible.length, subject);
  }
  function applyFilter(id) {
    subject = id;
    filter(id);
    visible = entries.filter(({ article, story }) => {
      article.hidden = Boolean(id && !story.subjects.includes(id));
      return !article.hidden;
    });
    const visibleTopics = new Set(visible.map(({ index }) => index));
    rows.forEach((row, i) => (row.hidden = !visibleTopics.has(i)));
    for (const choice of choices)
      choice.button.setAttribute("aria-pressed", String(choice.id === id));
    picker.replaceChildren(
      ...visible.map(({ story, value }, i) => {
        const option = element(
          "option",
          `${i + 1} / ${visible.length} · ${story.title}`,
        );
        option.value = value;
        return option;
      }),
    );
    select(visible.includes(active) ? active : visible[0]);
  }
  applyFilter(subject);
  return {
    nav,
    select,
    setMobile(enabled) {
      if (enabled === Boolean(mobile)) return;
      if (!enabled) {
        mobile.dispose();
        mobile = undefined;
        return;
      }
      mobile = mountMobileReader({
        nav,
        choices,
        choose,
        current: () => active,
        visible: () => visible,
        jump,
      });
      mobile.update(visible.indexOf(active), visible.length, subject);
    },
    openArchive: () => mobile?.showEditions(),
    forTopic: (index) => visible.find((entry) => entry.index === index),
    reveal(index, anchor) {
      const entry = entries.find((item) =>
        anchor ? item.article.id === anchor : item.index === index,
      );
      if (entry?.article.hidden) applyFilter("");
      return entry;
    },
    current: () => active,
    visibleStory() {
      const id = measureVisibleText(
        visible.map(({ article }) => article),
        active.article.id,
        nav.getBoundingClientRect().bottom + 12,
      );
      return visible.find(({ article }) => article.id === id) || active;
    },
  };
}
