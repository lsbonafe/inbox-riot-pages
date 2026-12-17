/** @param {string} note */
export function editionNoteParagraphs(note) {
  const text = note.trim();
  return text
    ? text.split(/(?:\r?\n[^\S\r\n]*){2,}/).map((part) => part.trim())
    : [];
}
