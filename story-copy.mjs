/** @typedef {{edition:{id:string}, topics:{stories:{id:string,summary?:string,subjects?:string[]}[]}[], subjects?:{id:string,label:string}[]}} StoryCopy */
const subjectId = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
/** @param {unknown} value @param {number} limit */
const shortText = (value, limit) =>
  typeof value === "string" &&
  value.trim().length > 0 &&
  value.length <= limit &&
  !/[\r\n]/.test(value);

/** @param {StoryCopy} data @param {boolean} required @param {(text:string)=>string} translate */
export function assertStoryCopy(
  { edition, topics, subjects },
  required = false,
  translate = (text) => text,
) {
  const stories = topics.flatMap((topic) => topic.stories);
  if (
    !required &&
    subjects === undefined &&
    stories.every(
      (story) => story.summary === undefined && story.subjects === undefined,
    )
  )
    return;
  if (!Array.isArray(subjects) || !subjects.length)
    throw Error(`${edition.id} needs a subject catalogue.`);
  const labels = new Map();
  for (const subject of subjects) {
    if (
      typeof subject?.id !== "string" ||
      !subjectId.test(subject.id) ||
      labels.has(subject.id) ||
      !shortText(translate(subject.label), 32)
    )
      throw Error(`Invalid or duplicate subject in ${edition.id}.`);
    labels.set(subject.id, translate(subject.label).trim().toLowerCase());
  }
  if (new Set(labels.values()).size !== labels.size)
    throw Error(`Duplicate subject label in ${edition.id}.`);
  const used = new Set();
  for (const story of stories) {
    if (
      typeof story.summary !== "string" ||
      !shortText(translate(story.summary), 300)
    )
      throw Error(`${story.id} needs a short summary of up to 300 characters.`);
    if (
      !Array.isArray(story.subjects) ||
      story.subjects.length < 1 ||
      story.subjects.length > 3 ||
      new Set(story.subjects).size !== story.subjects.length ||
      story.subjects.some((id) => !labels.has(id))
    )
      throw Error(
        `${story.id} needs one to three distinct subject IDs from the edition catalogue.`,
      );
    for (const id of story.subjects) used.add(id);
  }
  if (used.size !== labels.size)
    throw Error(`Unused subjects in ${edition.id}.`);
}
