export const LANGUAGE_KEY = "inbox-riot.quiet-thoughts.language";
export const LANGUAGES = ["en", "pt-BR"];
const textFields = new Set([
  "title",
  "description",
  "sentence",
  "thought",
  "introduction",
  "intro",
  "summary",
  "sourceReference",
  "heading",
  "paragraphs",
  "alt",
  "label",
  "hook",
  "excerpt",
  "caption",
  "before",
  "after",
]);
const names = new Set(["LinkedIn", "Instagram", "Medium"]);
let language = "en",
  dictionary = {};
export function preferredLanguage(value, fallback = "en") {
  return LANGUAGES.includes(value) ? value : fallback;
}
export function setLanguage(value, translations = {}) {
  language = preferredLanguage(value);
  dictionary = translations;
}
export const currentLanguage = () => language;
export const locale = () => (language === "en" ? "en-GB" : language);
export function t(text, values = {}) {
  const translated = language === "en" ? text : (dictionary[text] ?? text);
  return translated.replace(/\{(\w+)\}/g, (match, key) => values[key] ?? match);
}
export function dateLabel(
  date,
  options = { day: "numeric", month: "long", year: "numeric" },
) {
  return new Intl.DateTimeFormat(locale(), {
    ...options,
    timeZone: "UTC",
  }).format(new Date(date + "T12:00:00Z"));
}
function translatable(key, value) {
  return textFields.has(key) && !names.has(value);
}
// Copy display text only: IDs, URLs, image paths and source records remain stable.
export function localizeContent(value, key = "") {
  if (Array.isArray(value))
    return value.map((item) => localizeContent(item, key));
  if (value && typeof value === "object") {
    const copy = Object.fromEntries(
      Object.entries(value).map(([k, v]) => [
        k,
        k === "label" && typeof value.date === "string"
          ? v
          : localizeContent(v, k),
      ]),
    );
    if (typeof value.date === "string" && value.label)
      copy.label = dateLabel(value.date);
    return copy;
  }
  return typeof value === "string" && translatable(key, value)
    ? t(value)
    : value;
}
export function assertTranslations(value, translations, key = "", selected) {
  if (Array.isArray(value)) {
    for (const item of value)
      assertTranslations(item, translations, key, selected);
  } else if (value && typeof value === "object") {
    for (const [k, v] of Object.entries(value)) {
      if (k === "label" && typeof value.date === "string") continue;
      assertTranslations(v, translations, k, selected);
    }
  } else if (typeof value === "string" && translatable(key, value)) {
    if (typeof translations[value] !== "string" || !translations[value].trim())
      throw Error(`Missing PT-BR translation: ${value}`);
    if (selected) selected[value] = translations[value];
  }
}

export function translationSubset(content, translations) {
  const selected = Object.create(null);
  assertTranslations(content, translations, "", selected);
  return selected;
}
