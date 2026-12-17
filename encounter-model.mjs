export const PREVIEW_FORMATS = [
  "marginalia",
  "field-note",
  "change-note",
  "comparison",
  "object",
  "text",
];
export function validatePreview(topic) {
  const p = topic.preview;
  if (!p) return;
  if (
    !PREVIEW_FORMATS.includes(p.format) ||
    typeof p.hook !== "string" ||
    !p.hook.trim() ||
    typeof p.label !== "string" ||
    !p.label.trim()
  )
    throw Error("Invalid editorial preview.");
  if (p.format !== "text" && topic.drawing?.kind !== "fragment")
    throw Error("An illustrated preview requires its topic image.");
  for (const key of ["excerpt", "caption", "before", "after"])
    if (p[key] !== undefined && (typeof p[key] !== "string" || !p[key].trim()))
      throw Error("Invalid preview detail.");
  if (p.format === "marginalia" && !p.excerpt)
    throw Error("Marginalia requires an attributed excerpt.");
  if (
    ["change-note", "comparison"].includes(p.format) &&
    (!p.before || !p.after)
  )
    throw Error("Comparison requires both sides.");
}
// No bottom-of-page shortcut: each response gets its own scroll position.
export function encounterAtLine(centers, line) {
  if (!centers.length) return -1;
  return centers.reduce(
    (best, center, i) =>
      Math.abs(center - line) < Math.abs(centers[best] - line) ? i : best,
    0,
  );
}

// Keep the current article active throughout its body, rather than choosing the nearest heading.
export function articleAtLine(starts, line) {
  if (!starts.length) return -1;
  let selected = 0;
  for (let i = 1; i < starts.length; i++) {
    if (starts[i] > line) break;
    selected = i;
  }
  return selected;
}

export { visibleTextWinner, clippedTextArea } from "./visibility.mjs";
