import { t } from "./i18n.mjs";
import { routeHref } from "./content.mjs";
export function element(tag, text, className) {
  const node = document.createElement(tag);
  if (text !== undefined) node.textContent = text;
  if (className) node.className = className;
  return node;
}
export function routeLink(label, route, className) {
  const link = element("a", label, className);
  link.href = routeHref(route);
  link.dataset.navigate = "";
  return link;
}
const heading = (text) => {
  const h = element("h1", text);
  h.tabIndex = -1;
  return h;
};
export function renderReader(target, edition, topic) {
  const index = edition.topics.indexOf(topic),
    body = element("article", undefined, "article");
  const navigation = element("nav", undefined, "reader-navigation");
  navigation.setAttribute("aria-label", t("Topic navigation"));
  navigation.append(
    routeLink(
      t("Back to topics"),
      { edition: edition.edition.id },
      "back-link",
    ),
  );
  const position = element(
    "span",
    `${String(index + 1).padStart(2, "0")} / ${edition.topics.length}`,
    "reader-position",
  );
  navigation.append(position);
  body.append(
    navigation,
    element(
      "p",
      t("FICTIONAL EDITION / ") + edition.edition.label,
      "reader-eyebrow",
    ),
    heading(topic.sentence),
  );
  body.append(renderStoryContent(topic));
  const footer = element("nav", undefined, "adjacent-topics");
  footer.setAttribute("aria-label", t("More topics"));
  for (const [label, next] of [
    [t("Previous topic"), edition.topics[index - 1]],
    [t("Next topic"), edition.topics[index + 1]],
  ]) {
    if (!next) continue;
    const a = routeLink("", {
      edition: edition.edition.id,
      view: "reader",
      topic: next.id,
    });
    a.append(
      element("span", label, "reader-eyebrow"),
      element("span", next.sentence),
    );
    footer.append(a);
  }
  body.append(
    footer,
    routeLink(
      t("Back to topics"),
      { edition: edition.edition.id },
      "back-link",
    ),
  );
  target.replaceChildren(body);
}
export function renderAbout(
  target,
  about,
  editionId,
  { collection = false } = {},
) {
  const page = element("article", undefined, "about-page");
  const portrait = element(
    "figure",
    undefined,
    collection ? "about-picture about-gallery" : "about-picture",
  );
  if (collection) {
    portrait.setAttribute("aria-label", t(about.collection.label));
    const wall = element("div", undefined, "about-wall-slot");
    portrait.append(wall);
  } else {
    const image = element("img", undefined, "about-portrait");
    image.src = about.portrait.src;
    image.alt = about.portrait.alt;
    image.width = about.portrait.width;
    image.height = about.portrait.height;
    portrait.append(image);
  }
  page.classList.toggle("about-with-gallery", collection);
  const copy = element("div", undefined, "about-copy");
  copy.append(heading(about.heading));
  for (const paragraph of about.paragraphs)
    copy.append(element("p", paragraph));
  const links = element("nav", undefined, "about-links");
  links.setAttribute("aria-label", t("Find Lucas elsewhere"));
  for (const link of about.links) {
    const a = element("a", link.label);
    a.href = link.href;
    a.target = "_blank";
    a.rel = "noopener noreferrer";
    links.append(a);
  }
  const footer = element("div", undefined, "about-footer");
  footer.append(
    links,
    routeLink(t("Back to the edition"), { edition: editionId }, "about-return"),
  );
  copy.append(footer);
  page.append(portrait, copy);
  target.replaceChildren(page);
}
export function renderMissing(target, message, defaultEdition) {
  const article = element("article", undefined, "article");
  article.append(
    element("p", t("NOT IN THE ARCHIVE"), "reader-eyebrow"),
    heading(t("This page is unavailable.")),
    element("p", message),
    routeLink(
      t("Browse the latest edition"),
      { edition: defaultEdition },
      "back-link",
    ),
  );
  target.replaceChildren(article);
}

export function renderStoryContent(
  topic,
  { inline = false, subjects, fictional = true } = {},
) {
  const body = element("div", undefined, "article story-content");
  if (subjects) body.classList.add("continuous-stories");
  const intro =
    topic.introduction ||
    (topic.stories.length > 1
      ? t("A few stories that belong in the same conversation.")
      : topic.stories[0].intro);
  if (!subjects) body.append(element("p", intro, "article-introduction"));
  if (!subjects && topic.stories.length > 1) {
    const contents = element("nav", undefined, "story-contents");
    contents.setAttribute("aria-label", t("Stories in this topic"));
    topic.stories.forEach((story) => {
      const a = element("a", story.title);
      a.href = "#story-" + topic.id + "-" + story.id;
      contents.append(a);
    });
    body.append(contents);
  }
  for (const [i, story] of topic.stories.entries()) {
    const section = element(
      subjects ? "article" : "section",
      undefined,
      "article-story",
    );
    section.id = "story-" + topic.id + "-" + story.id;
    if (subjects) {
      const title = element("h2", story.title, "encounter-title");
      title.tabIndex = -1;
      title.id = section.id + "-title";
      section.setAttribute("aria-labelledby", title.id);
      const tags = element("div", undefined, "story-subjects");
      tags.setAttribute("role", "group");
      tags.setAttribute("aria-label", t("Story subjects"));
      for (const id of story.subjects)
        tags.append(element("span", subjects.get(id)));
      const lead = element("p", undefined, "continuous-lead");
      const typing = element("span", "", "summary-typing");
      typing.hidden = true;
      typing.setAttribute("aria-hidden", "true");
      lead.append(element("span", story.summary, "summary-copy"), typing);
      section.append(title, tags, lead);
    } else if (topic.stories.length > 1)
      section.append(
        element(
          "p",
          `${t("STORY")} ${String(i + 1).padStart(2, "0")}`,
          "story-number",
        ),
      );
    if (!subjects) section.append(element(inline ? "h3" : "h2", story.title));
    if (subjects ? story.intro !== story.summary : topic.stories.length > 1)
      section.append(element("p", story.intro, "story-introduction"));
    for (const block of story.sections) {
      if (block.heading)
        section.append(element(inline ? "h4" : "h3", block.heading));
      for (const paragraph of block.paragraphs)
        section.append(element("p", paragraph));
    }
    const sources = element("footer", undefined, "story-sources");
    sources.append(element("p", story.sourceReference));
    if (fictional && story.sources.length) {
      sources.append(
        element(
          "p",
          t(
            "Background reading · these links are not the source of the fictional events.",
          ),
        ),
      );
    }
    for (const source of story.sources) {
      const a = element("a", source.label);
      a.href = source.url;
      a.target = "_blank";
      a.rel = "noopener noreferrer";
      sources.append(a);
    }
    section.append(sources);
    body.append(section);
  }
  return body;
}
