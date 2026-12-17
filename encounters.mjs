import { element, renderStoryContent } from "./reader.mjs";

export function renderEncounter(topic, subjects, fictional) {
  const row = element("li", undefined, "topic encounter");
  row.id = "topic-" + topic.id;
  row.dataset.id = topic.id;
  row.setAttribute("aria-current", "false");
  if (subjects) {
    const body = renderStoryContent(topic, { fictional, subjects });
    body.classList.add("encounter-body");
    row.append(body);
    return row;
  }
  const article = element("article", undefined, "encounter-body");
  const heading = element("h2", undefined, "encounter-title");
  heading.tabIndex = -1;
  heading.textContent = topic.sentence;
  article.append(heading);
  const response = element("div", undefined, "encounter-response");
  const art = element("div", undefined, "encounter-art");
  const note = element("div", undefined, "encounter-note");
  note.append(element("p", topic.thought, "encounter-static-thought"));
  const slot = element("div", undefined, "encounter-thought-slot");
  note.append(slot);
  response.append(art, note);
  article.append(response, renderStoryContent(topic, { inline: true }));
  row.append(article);
  return row;
}
