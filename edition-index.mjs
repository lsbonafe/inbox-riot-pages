import { dateLabel, locale, t } from "./i18n.mjs";
import { editionRow, groupEditions } from "./edition-picker.mjs";
import { element, routeLink } from "./reader.mjs";

const shortDate = { day: "numeric", month: "short" };

export function createEditionIndex(topicSection, date) {
  const dateline = element("div", undefined, "edition-dateline");
  const links = element("nav", undefined, "dated-edition-links");
  const opener = element("button", undefined, "edition-index-opener");
  opener.type = "button";
  opener.setAttribute("aria-haspopup", "dialog");
  const dialog = element("dialog", undefined, "edition-index");
  const heading = element("h2");
  heading.id = "edition-index-title";
  dialog.setAttribute("aria-labelledby", heading.id);
  const closeButton = element("button");
  closeButton.type = "button";
  closeButton.autofocus = true;
  function dismiss() {
    dialog.close();
    opener.focus({ preventScroll: true });
  }
  closeButton.addEventListener("click", dismiss);
  dialog.addEventListener("cancel", (event) => {
    event.preventDefault();
    dismiss();
  });
  const header = element("header", undefined, "edition-index-header");
  header.append(heading, closeButton);
  const controls = element("div", undefined, "edition-index-controls");
  const yearText = element("span");
  const monthText = element("span");
  const year = element("select");
  const month = element("select");
  const yearLabel = element("label");
  const monthLabel = element("label");
  yearLabel.append(yearText, year);
  monthLabel.append(monthText, month);
  controls.append(yearLabel, monthLabel);
  const results = element(
    "ol",
    undefined,
    "archive-entries edition-index-results",
  );
  dialog.append(header, controls, results);
  links.append(opener);
  dateline.append(date, links, dialog);
  topicSection.before(dateline);

  let entries, groups, current;
  const option = (value, label = value) => {
    const result = element("option", label);
    result.value = value;
    return result;
  };

  function renderResults() {
    const filtered = controls.hidden
      ? entries
      : groups.get(year.value).get(month.value);
    const format = new Intl.DateTimeFormat(locale(), {
      ...shortDate,
      ...(controls.hidden ? { year: "numeric" } : {}),
      timeZone: "UTC",
    });
    results.replaceChildren(
      ...filtered.map((entry) => editionRow(entry, current.id, format)),
    );
    results.scrollTop = 0;
  }

  function renderMonths(preferred) {
    const months = [...groups.get(year.value).keys()];
    month.replaceChildren(
      ...months.map((key) =>
        option(key, dateLabel(`${key}-01`, { month: "long" })),
      ),
    );
    if (months.includes(preferred)) month.value = preferred;
    renderResults();
  }

  year.addEventListener("change", () => renderMonths());
  month.addEventListener("change", renderResults);

  function open(bookmark) {
    const savedMonth = current.date.slice(0, 7);
    controls.hidden = entries.length <= 6;
    year.replaceChildren(...[...groups.keys()].map((key) => option(key)));
    year.value = groups.has(bookmark?.year)
      ? bookmark.year
      : savedMonth.slice(0, 4);
    renderMonths(bookmark?.month ?? savedMonth);
    const anchor = opener.getBoundingClientRect();
    dialog.style.setProperty(
      "--edition-index-top",
      `${Math.round(anchor.bottom + 12)}px`,
    );
    dialog.showModal();
    if (bookmark) {
      results.scrollTop = bookmark.scroll;
      results
        .querySelector(`[data-edition="${CSS.escape(bookmark.entry ?? "")}"]`)
        ?.focus({ preventScroll: true });
    }
  }

  opener.addEventListener("click", () => open());

  function render(catalogue, currentId) {
    entries = catalogue;
    groups = groupEditions(entries);
    const index = entries.findIndex((entry) => entry.id === currentId);
    current = entries[index];
    links.hidden = entries.length <= 1;
    links.setAttribute("aria-label", t("Edition archive"));
    opener.textContent = heading.textContent = t("All editions");
    closeButton.textContent = t("Close");
    yearText.textContent = t("Year");
    monthText.textContent = t("Month");
    const adjacent = [
      [entries[index + 1], "Previous edition"],
      [entries[index - 1], "Next edition"],
    ];
    links.replaceChildren();
    for (const [entry, label] of adjacent) {
      if (!entry) continue;
      const link = routeLink(
        `${t(label)} · ${dateLabel(entry.date, shortDate)}`,
        { edition: entry.id },
      );
      link.dataset.edition = entry.id;
      links.append(link);
    }
    links.append(opener);
  }

  return {
    render,
    close() {
      if (dialog.open) dialog.close();
    },
    bookmark(source = document.activeElement) {
      if (dialog.open)
        return {
          open: true,
          year: year.value,
          month: month.value,
          entry: results.contains(source) ? source.dataset.edition : null,
          scroll: results.scrollTop,
        };
      if (links.contains(source) && source.dataset.edition)
        return { entry: source.dataset.edition };
      return null;
    },
    restore(bookmark) {
      if (bookmark.open) open(bookmark);
      else
        links
          .querySelector(`[data-edition="${CSS.escape(bookmark.entry)}"]`)
          ?.focus({ preventScroll: true });
    },
  };
}
