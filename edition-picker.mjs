import { locale, t } from "./i18n.mjs";
import { element, routeLink } from "./reader.mjs";

const summary = (label) => element("summary", label);
const onDate = (value) => new Date(value + "T12:00:00Z");
const formatter = (fields) =>
  new Intl.DateTimeFormat(locale(), { ...fields, timeZone: "UTC" });
function dateNode(entry, label) {
  const time = element("time", label);
  time.dateTime = entry.date;
  return time;
}

export function groupEditions(entries) {
  const years = new Map();
  for (const entry of entries) {
    const year = entry.date.slice(0, 4);
    const month = entry.date.slice(0, 7);
    if (!years.has(year)) years.set(year, new Map());
    const months = years.get(year);
    if (!months.has(month)) months.set(month, []);
    months.get(month).push(entry);
  }
  return years;
}

function renderRecent(target, entries, currentId, currentYear, count) {
  const shortDate = formatter({ day: "numeric", month: "short" });
  const withYear = formatter({
    day: "numeric",
    month: "short",
    year: "numeric",
  });
  const fullDate = formatter({
    day: "numeric",
    month: "long",
    year: "numeric",
  });
  target.replaceChildren();
  for (const entry of entries
    .filter((e) => e.id !== currentId)
    .slice(0, count)) {
    const date = onDate(entry.date);
    const label = (
      entry.date.startsWith(currentYear) ? shortDate : withYear
    ).format(date);
    const title = t(entry.title);
    const li = element("li");
    const link = routeLink("", { edition: entry.id }, "edition-day");
    link.dataset.edition = entry.id;
    link.setAttribute(
      "aria-label",
      t("Edition of {date}: {title}, {count} topics", {
        date: fullDate.format(date),
        title,
        count: entry.topicCount,
      }),
    );
    link.title = title;
    link.append(dateNode(entry, label), element("span", title, "recent-name"));
    li.append(link);
    target.append(li);
  }
  target.closest("nav")?.toggleAttribute("hidden", entries.length <= 1);
}

export function editionRow(entry, currentId, shortDate) {
  const li = element("li");
  const link = routeLink("", { edition: entry.id }, "archive-entry");
  link.dataset.edition = entry.id;
  const copy = element("span", undefined, "archive-entry-copy");
  copy.append(element("span", t(entry.title), "archive-entry-title"));
  if (entry.id === currentId) {
    link.setAttribute("aria-current", "page");
    copy.append(element("small", t("Current edition"), "archive-current"));
  }
  link.append(dateNode(entry, shortDate.format(onDate(entry.date))), copy);
  li.append(link);
  return li;
}

function archiveYear(year, months, currentId, bookmark) {
  const yearGroup = element("details", undefined, "archive-year");
  yearGroup.dataset.year = year;
  yearGroup.setAttribute("name", "edition-archive-years");
  const yearMonths = element("div", undefined, "archive-months");
  const monthDate = formatter({ month: "long" });
  const shortDate = formatter({ day: "numeric", month: "short" });
  const updateMonths = [];
  yearGroup.append(summary(year), yearMonths);
  if (bookmark?.year === year) yearGroup.open = true;

  for (const [month, entries] of months) {
    const monthGroup = element("details", undefined, "archive-month");
    monthGroup.dataset.month = month;
    monthGroup.setAttribute("name", "edition-archive-months-" + year);
    const list = element("ol", undefined, "archive-entries");
    monthGroup.append(summary(monthDate.format(onDate(entries[0].date))), list);
    yearMonths.append(monthGroup);
    if (bookmark?.year === year && bookmark?.month === month)
      monthGroup.open = true;
    const update = () => {
      if (yearGroup.open && monthGroup.open) {
        if (!list.childElementCount)
          list.append(
            ...entries.map((entry) => editionRow(entry, currentId, shortDate)),
          );
      } else {
        list.replaceChildren();
      }
    };
    update();
    monthGroup.addEventListener("toggle", update);
    updateMonths.push(update);
  }
  yearGroup.addEventListener("toggle", () => {
    for (const update of updateMonths) update();
  });
  return yearGroup;
}

export function bookmarkEditionArchive(archive) {
  if (
    !archive.open ||
    (document.body.hasAttribute("data-mobile-reader") &&
      !archive.closest("dialog[open]"))
  )
    return null;
  const openYear = archive.querySelector(".archive-year[open]");
  const openMonth = openYear?.querySelector(".archive-month[open]");
  const active = document.activeElement;
  return {
    year: openYear?.dataset.year ?? null,
    month: openMonth?.dataset.month ?? null,
    edition:
      active?.matches(".archive-entry") && archive.contains(active)
        ? active.dataset.edition
        : null,
  };
}

export function renderEditionPicker(
  target,
  archive,
  entries,
  currentId,
  recentCount,
  bookmark,
) {
  const currentYear = entries
    .find((entry) => entry.id === currentId)
    .date.slice(0, 4);
  renderRecent(target, entries, currentId, currentYear, recentCount);
  archive.open = Boolean(bookmark);
  const groups = groupEditions(entries);
  archive
    .querySelector("#edition-archive-list")
    .replaceChildren(
      ...[...groups].map(([year, months]) =>
        archiveYear(year, months, currentId, bookmark),
      ),
    );

  if (!bookmark) return null;
  const links = [...archive.querySelectorAll(".archive-entry")];
  return (
    links.find((link) => link.dataset.edition === bookmark.edition) ??
    archive.querySelector(".archive-month[open] > summary") ??
    archive.querySelector(".archive-year[open] > summary") ??
    archive.querySelector(":scope > summary")
  );
}
