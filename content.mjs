import { editionLocalePath } from "./edition-locale.mjs";
import { BoundedMap } from "./bounded-map.mjs";
import { validatePreview } from "./encounter-model.mjs";
import { validateConfig } from "./controller.mjs";
import { assertStoryCopy } from "./story-copy.mjs";
const slug = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const text = (value) => typeof value === "string" && value.trim().length > 0;
export const validDate = (date) =>
  /^\d{4}-\d{2}-\d{2}$/.test(date) &&
  !Number.isNaN(Date.parse(date)) &&
  new Date(date).toISOString().slice(0, 10) === date;
export function safeSource(url) {
  try {
    const parsed = new URL(url);
    return (
      parsed.protocol === "https:" &&
      !parsed.username &&
      !parsed.password &&
      !/^(localhost|127\.|\[::1\])/.test(parsed.hostname)
    );
  } catch {
    return false;
  }
}
export function validateCatalogue(data) {
  if (!Array.isArray(data?.editions) || !data.editions.length)
    throw Error("Missing edition catalogue.");
  const ids = new Set();
  for (const edition of data.editions) {
    if (
      !slug.test(edition.id) ||
      ids.has(edition.id) ||
      !text(edition.title) ||
      !validDate(edition.date) ||
      !text(edition.label) ||
      typeof edition.fictional !== "boolean" ||
      !Number.isInteger(edition.topicCount) ||
      edition.topicCount < 1 ||
      (edition.ptBR !== undefined &&
        edition.ptBR !== editionLocalePath(edition.id)) ||
      edition.file !== `editions/${edition.id}.json`
    )
      throw Error("Invalid catalogue entry.");
    if (
      edition.stage !== `stages/${edition.id}.json` ||
      (edition.curation !== null &&
        edition.curation !== `curation/${edition.id}.json`)
    )
      throw Error("Invalid edition scenery path");
    ids.add(edition.id);
  }
  return [...data.editions].sort(
    (a, b) => b.date.localeCompare(a.date) || b.id.localeCompare(a.id),
  );
}
export function validateEdition(edition, settings) {
  validateConfig({
    ...settings,
    edition: edition.edition,
    topics: edition.topics,
  });
  if (
    !slug.test(edition.edition.id) ||
    !validDate(edition.edition.date) ||
    !text(edition.edition.title) ||
    !text(edition.edition.label)
  )
    throw Error("Invalid edition metadata.");
  if (
    edition.edition.introduction !== undefined &&
    !text(edition.edition.introduction)
  )
    throw Error("Invalid edition introduction.");
  if (
    edition.topics.length > settings.resources.maxTopicsPerEdition ||
    new TextEncoder().encode(JSON.stringify(edition)).length >
      settings.resources.maxEditionBytes
  )
    throw Error("Edition exceeds configured resource budget");
  for (const topic of edition.topics) {
    validatePreview(topic);
    if (
      !slug.test(topic.id) ||
      !Array.isArray(topic.stories) ||
      !topic.stories.length
    )
      throw Error("A topic needs stories.");
    if (topic.introduction !== undefined && !text(topic.introduction))
      throw Error("Invalid topic introduction.");
    const ids = new Set();
    for (const story of topic.stories) {
      if (
        !slug.test(story.id) ||
        ids.has(story.id) ||
        !text(story.title) ||
        !text(story.intro) ||
        !text(story.sourceReference)
      )
        throw Error("Incomplete story.");
      ids.add(story.id);
      if (
        !Array.isArray(story.sections) ||
        !story.sections.length ||
        story.sections.some(
          (section) =>
            !Array.isArray(section.paragraphs) ||
            !section.paragraphs.length ||
            section.paragraphs.some((p) => !text(p)) ||
            (section.heading !== undefined && !text(section.heading)),
        )
      )
        throw Error("Invalid article sections.");
      if (
        !Array.isArray(story.sources) ||
        story.sources.some(
          (source) => !text(source.label) || !safeSource(source.url),
        )
      )
        throw Error("Invalid story sources.");
    }
  }
  assertStoryCopy(edition, !edition.edition.fictional);
  return edition;
}
export function validateAbout(about) {
  if (
    about?.collection !== undefined &&
    (!about.collection ||
      !/^[a-z][a-z-]*\.json$/.test(about.collection.stage) ||
      !text(about.collection.label))
  )
    throw Error("Invalid About collection configuration.");
  if (
    !text(about?.heading) ||
    !Array.isArray(about.paragraphs) ||
    !about.paragraphs.length ||
    about.paragraphs.some((p) => !text(p)) ||
    !/^assets\/about\/[a-z0-9-]+\.jpg$/.test(about.portrait?.src) ||
    !text(about.portrait.alt) ||
    !Number.isInteger(about.portrait.width) ||
    about.portrait.width < 1 ||
    !Number.isInteger(about.portrait.height) ||
    about.portrait.height < 1 ||
    !Array.isArray(about.links) ||
    !about.links.length ||
    about.links.some((link) => !text(link.label) || !safeSource(link.href))
  )
    throw Error("Invalid About content.");
  return about;
}
export function routeFromURL(input, defaultEdition) {
  const url = new URL(input, "http://localhost");
  const edition = url.searchParams.get("edition") || defaultEdition;
  const topic = url.searchParams.get("topic");
  const view = url.searchParams.get("view");
  if (
    !slug.test(edition) ||
    (topic !== null && !slug.test(topic)) ||
    (view !== null && view !== "about") ||
    (view && topic)
  )
    return { edition, view: "missing" };
  return {
    edition,
    view: view === "about" ? "about" : topic ? "reader" : "browse",
    ...(topic ? { topic } : {}),
  };
}
export function routeHref({ edition, view = "browse", topic }) {
  const params = new URLSearchParams({ edition });
  if (view === "about") params.set("view", "about");
  else if (view === "reader") params.set("topic", topic);
  return "?" + params;
}
export function routeKey(route) {
  return [route.edition, route.view, route.topic || ""].join(":");
}

export class EditionStore {
  constructor(catalogue, settings, fetchJSON) {
    this.entries = validateCatalogue(catalogue);
    this.settings = settings;
    this.fetchJSON = fetchJSON;
    this.cache = new BoundedMap(settings.resources.editionCacheSize);
    this.revision = 0;
  }
  dispose() {
    this.revision++;
    this.cache.clear();
  }
  async select(id) {
    const revision = ++this.revision;
    const entry = this.entries.find((entry) => entry.id === id);
    if (!entry) throw Error("This edition is not in the archive.");
    if (!this.cache.has(id)) {
      const pending = this.fetchJSON(entry.file)
        .then((data) => {
          validateEdition(data, this.settings);
          if (
            data.edition.id !== entry.id ||
            data.edition.date !== entry.date ||
            data.edition.fictional !== entry.fictional ||
            data.topics.length !== entry.topicCount
          )
            throw Error("Edition does not match catalogue.");
          return data;
        })
        .catch((error) => {
          if (this.cache.get(id) === pending) this.cache.delete(id);
          throw error;
        });
      this.cache.set(id, pending);
    }
    const edition = await this.cache.get(id);
    return revision === this.revision ? edition : null;
  }
}
