import { BoundedMap } from "./bounded-map.mjs";

/** @typedef {Record<string, string>} Dictionary */
/** @param {string} id */
export function editionLocalePath(id) {
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(id))
    throw Error("Invalid edition ID.");
  return "locales/pt-BR/" + id + ".json";
}

export class TranslationStore {
  /** @param {(path:string)=>Promise<Dictionary>} read @param {number} limit */
  constructor(read, limit) {
    this.read = read;
    /** @type {BoundedMap<string,Promise<Dictionary>>} */
    this.cache = new BoundedMap(limit);
    /** @type {Promise<Dictionary>|undefined} */
    this.shared = undefined;
  }
  /** @param {string} language @param {{id:string,ptBR?:string}} [entry] @returns {Promise<Dictionary>} */
  async load(language, entry) {
    if (language !== "pt-BR") return {};
    this.shared ??= this.read("locales/pt-BR.json").catch((error) => {
      this.shared = undefined;
      throw error;
    });
    if (!entry?.ptBR) return this.shared;
    const path = editionLocalePath(entry.id);
    if (entry.ptBR !== path) throw Error("Invalid edition translation path.");
    let pending = this.cache.get(path);
    if (!pending) {
      pending = this.read(path).catch((error) => {
        if (this.cache.get(path) === pending) this.cache.delete(path);
        throw error;
      });
      this.cache.set(path, pending);
    }
    const [ui, copy] = await Promise.all([this.shared, pending]);
    return { ...ui, ...copy };
  }
  dispose() {
    this.cache.clear();
    this.shared = undefined;
  }
}
