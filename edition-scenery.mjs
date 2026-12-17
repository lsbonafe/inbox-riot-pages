import { validateStage } from "./stage-motion.mjs";
import { BoundedMap } from "./bounded-map.mjs";

export function composeStage(shared, scenery, edition) {
  if (
    ![1, 2].includes(scenery?.version) ||
    scenery.editionId !== edition.edition.id ||
    !scenery.sets ||
    typeof scenery.sets !== "object" ||
    Array.isArray(scenery.sets)
  )
    throw Error("Invalid edition scenery");
  const topics = new Set(edition.topics.map((topic) => topic.id));
  for (const id of Object.keys(scenery.sets))
    if (!topics.has(id)) throw Error("Scenery names an unknown topic");
  if (scenery.version === 2) {
    if (
      scenery.scope !== "topics" ||
      !scenery.inventory ||
      [...topics].some((id) => !scenery.sets[id]?.length)
    )
      throw Error("Every reader topic needs its own collection");
    const initial = scenery.initialTopic || edition.topics[0].id;
    if (!topics.has(initial)) throw Error("Unknown initial collection topic");
    const inventory = structuredClone(scenery.inventory);
    const used = new Set(Object.values(scenery.sets).flat());
    if (Object.keys(inventory).some((id) => !used.has(id)))
      throw Error("Reader scenery contains unrelated inventory");
    return validateStage({
      ...shared,
      scope: "topics",
      inventory,
      sets: {
        landing: edition.edition.introduction ? [] : scenery.sets[initial],
        ...scenery.sets,
      },
    });
  }
  if (shared.scope === "topics")
    throw Error("Topic-only reader requires complete v2 scenery");
  return validateStage({
    ...shared,
    sets: { landing: shared.sets.landing, ...scenery.sets },
  });
}

export class SceneryStore {
  constructor(shared, fetchJSON, limit) {
    this.shared = shared;
    this.fetchJSON = fetchJSON;
    this.cache = new BoundedMap(limit);
  }
  async load(entry, edition) {
    let pending = this.cache.get(entry.id);
    if (!pending) {
      pending = this.fetchJSON(entry.stage)
        .then((scenery) => composeStage(this.shared, scenery, edition))
        .catch((error) => {
          if (this.cache.get(entry.id) === pending) this.cache.delete(entry.id);
          throw error;
        });
      this.cache.set(entry.id, pending);
    }
    return pending;
  }
  dispose() {
    this.cache.clear();
  }
}
