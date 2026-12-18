import { element } from "./reader.mjs";
import { t } from "./i18n.mjs";

const icons = {
  index: "M3 5h1m4 0h13M3 12h1m4 0h13M3 19h1m4 0h13",
  filter:
    "M3 7h3m5 0h10M3 17h10m5 0h3M11 7a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0m7 10a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0",
  down: "m6 9 6 6 6-6",
  close: "M5 5l14 14M5 19 19 5",
};
function icon(name) {
  const ns = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(ns, "svg");
  svg.setAttribute("viewBox", "0 0 24 24");
  svg.setAttribute("aria-hidden", "true");
  const path = document.createElementNS(ns, "path");
  path.setAttribute("d", icons[name]);
  svg.append(path);
  return svg;
}
function button(name, text, run) {
  const el = element("button", text, name);
  el.type = "button";
  el.addEventListener("click", run);
  return el;
}

// Fit whole words into the measured space left above the date.
function sizeCover(title, date) {
  const box = title.parentElement;
  const observer = new ResizeObserver(() => {
    if (!box.offsetWidth) return;
    const available = box.clientHeight - date.offsetHeight - 12;
    const fit = (size) => {
      title.style.fontSize = size + "px";
      return (
        title.scrollHeight <= available &&
        title.scrollWidth <= title.clientWidth + 1
      );
    };
    let upper = Math.min(34, Math.floor(box.clientWidth * 0.126));
    if (fit(upper)) return;
    let lower = 10;
    while (lower < upper) {
      const size = Math.ceil((lower + upper) / 2);
      if (fit(size)) lower = size;
      else upper = size - 1;
    }
    fit(lower);
  });
  observer.observe(box);
  return () => {
    observer.disconnect();
    title.style.removeProperty("font-size");
  };
}

export function mountMobileReader({
  nav,
  choices,
  choose,
  current,
  visible,
  jump,
}) {
  const $ = (selector) => document.querySelector(selector);
  const title = $("#edition-title");
  const heading = $("#edition-opening-title");
  const history = $(".edition-history");
  const context = history.parentElement;
  const time = $("#edition-date");
  const sheet = element("dialog", undefined, "pocket-sheet");
  sheet.setAttribute("aria-labelledby", "sheet-name");
  document.body.append(sheet);
  document.body.dataset.mobileReader = "";

  function close() {
    if (sheet.open) sheet.close();
    if (sheet.contains(history)) context.append(history);
    sheet.replaceChildren();
  }
  sheet.addEventListener("click", (event) => {
    if (event.target === sheet) close();
  });
  sheet.addEventListener("cancel", (event) => {
    event.preventDefault();
    close();
  });
  function show(label, content) {
    const head = element("header", undefined, "sheet-head");
    const name = element("h2", label);
    name.id = "sheet-name";
    const dismiss = button("sheet-close", "", close);
    dismiss.setAttribute("aria-label", t("Close"));
    dismiss.append(icon("close"));
    head.append(name, dismiss);
    const panel = element("div", undefined, "sheet-page");
    panel.append(head, content);
    sheet.replaceChildren(panel);
    sheet.showModal();
  }
  const contents = t("Stories"),
    subjects = t("Subjects");
  const ordinal = element("span", "", "ordinal");
  const stories = button("pocket-index", contents, showStories);
  stories.prepend(icon("index"));
  stories.append(ordinal);
  const filters = button("pocket-filter", "", showSubjects);
  const filterName = element("span", subjects, "filter-name");
  filters.append(icon("filter"), filterName);
  const clear = button("pocket-clear", "", () => {
    choose("");
    filters.focus({ preventScroll: true });
  });
  clear.setAttribute("aria-label", t("All stories"));
  clear.append(icon("close"));
  const bar = element("div", undefined, "pocket-bar");
  bar.append(stories, filters, clear);
  nav.querySelector(".story-jump-controls").prepend(bar);
  const contentsLink = button("pocket-contents", contents, showStories);
  contentsLink.prepend(icon("index"));
  heading.after(contentsLink);
  const date = button("pocket-date", "", showEditions);
  time.before(date);
  date.append(time);
  date.disabled = history.hidden;
  if (!date.disabled) {
    date.append(icon("down"));
    date.setAttribute(
      "aria-label",
      time.textContent + " · " + t("All editions"),
    );
    date.setAttribute("aria-haspopup", "dialog");
  }
  for (const trigger of [stories, filters, contentsLink])
    trigger.setAttribute("aria-haspopup", "dialog");
  const releaseSize = sizeCover(title, date);
  function showEditions() {
    const body = element("div", undefined, "sheet-editions");
    body.append(history);
    show(t("Editions"), body);
  }
  function showStories() {
    const list = element("div", undefined, "sheet-index");
    const reading = $(".wall-collection").dataset.set !== "landing";
    if (reading)
      list.append(
        button("sheet-cover", heading.textContent, () => {
          close();
          window.scrollTo({ top: 0, behavior: "instant" });
          contentsLink.focus({ preventScroll: true });
        }),
      );
    if (!clear.hidden)
      list.append(
        button("sheet-reset", t("All stories"), () => {
          close();
          choose("");
        }),
      );
    for (const [index, entry] of visible().entries()) {
      const choice = button("sheet-story", "", () => {
        close();
        jump(entry);
      });
      choice.dataset.story = entry.value;
      choice.append(
        element("span", String(index + 1).padStart(2, "0"), "story-number"),
        element("span", entry.story.title),
      );
      if (reading && entry === current())
        choice.setAttribute("aria-current", "true");
      list.append(choice);
    }
    show(contents, list);
  }
  function showSubjects() {
    const options = element("div", undefined, "sheet-filters");
    for (const { id, label } of choices) {
      const choice = button("sheet-chip", label, () => {
        close();
        choose(id);
      });
      choice.setAttribute("aria-pressed", String(id === selected));
      options.append(choice);
    }
    show(subjects, options);
  }
  let selected;
  return {
    showEditions,
    update(index, count, subject) {
      const text = index + 1 + " / " + count;
      if (ordinal.textContent !== text) ordinal.textContent = text;
      if (selected === subject) return;
      selected = subject;
      clear.hidden = !subject;
      nav.classList.toggle("single-match", count === 1);
      const label = subject
        ? choices.find((choice) => choice.id === subject).label
        : subjects;
      filterName.textContent = label;
      filters.setAttribute(
        "aria-label",
        subject ? subjects + " · " + label : subjects,
      );
    },
    dispose() {
      close();
      sheet.remove();
      releaseSize();
      bar.remove();
      nav.classList.remove("single-match");
      contentsLink.remove();
      date.replaceWith(time);
      delete document.body.dataset.mobileReader;
    },
  };
}
