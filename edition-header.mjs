import { element } from "./reader.mjs";
import { t, locale } from "./i18n.mjs";
import { editionNoteParagraphs } from "./edition-note.mjs";
export function renderEditionHeader(edition, root = document) {
  const $ = (s) => root.querySelector(s);
  const title = $("#edition-title");
  const weekday = $("#edition-weekday");
  const date = $("#edition-date");
  const openingStudy = root.body?.dataset.openingStudy;
  const frontMatter = openingStudy === "front-matter";
  if (title.parentElement === weekday.parentElement) {
    if (frontMatter) $(".edition-dateline").before(title);
    if (!openingStudy) {
      const masthead = element("header", undefined, "edition-masthead");
      weekday.closest(".topics").before(masthead);
      masthead.append(title, date);
    }
  }
  let cutIndex = 0;
  title.replaceChildren(
    ...edition.edition.title
      .trim()
      .split(/\s+/)
      .flatMap((word, index) => {
        const group = element("span", undefined, "cutout-word");
        const characters = Array.from(word);
        const fasteningIndex = Math.floor((characters.length - 1) / 2);
        for (const [characterIndex, character] of characters.entries()) {
          const clipping = element("span", character, "cutout-character");
          clipping.dataset.cut = String(cutIndex++ % 7);
          if (
            (frontMatter || !openingStudy) &&
            characterIndex === fasteningIndex
          ) {
            const fastening = element("span", undefined, "cutout-fastening");
            fastening.append(clipping);
            group.append(fastening);
          } else group.append(clipping);
        }
        return index ? [document.createTextNode(" "), group] : [group];
      }),
  );
  title.setAttribute("aria-label", edition.edition.title);
  date.textContent = edition.edition.label;
  date.dateTime = edition.edition.date;
  const paragraphs = editionNoteParagraphs(edition.edition.introduction ?? "");
  $("#edition-introduction").replaceChildren(
    ...paragraphs.map((text, index) =>
      element(
        "p",
        text,
        openingStudy === "passage" && index > 0
          ? "edition-reflection"
          : undefined,
      ),
    ),
  );
  if (openingStudy && !frontMatter && !$(".edition-metadata")) {
    const metadata = element("div", undefined, "edition-metadata");
    date.before(metadata);
    metadata.append(date, $(".edition-history"));
  }
  const hasNote = paragraphs.length > 0;
  $("#edition-opening").hidden = !hasNote;
  $("#edition-stories-title").classList.toggle(
    "visually-hidden",
    !frontMatter || !hasNote,
  );
  weekday.textContent =
    t("Current edition") +
    " · " +
    new Intl.DateTimeFormat(locale(), {
      weekday: "long",
      timeZone: "UTC",
    }).format(new Date(edition.edition.date + "T12:00:00Z"));
}
