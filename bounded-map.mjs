/** @template K,V */
export class BoundedMap {
  /** @param {number} limit */
  constructor(limit) {
    if (!Number.isInteger(limit) || limit < 1)
      throw Error("Cache limit must be a positive integer");
    this.limit = limit;
    /** @type {Map<K,V>} */ this.items = new Map();
  }
  /** @param {K} key */
  has(key) {
    return this.items.has(key);
  }
  /** @param {K} key */
  get(key) {
    const value = this.items.get(key);
    if (this.items.has(key)) {
      this.items.delete(key);
      this.items.set(key, /** @type {V} */ (value));
    }
    return value;
  }
  /** @param {K} key @param {V} value */
  set(key, value) {
    this.items.delete(key);
    this.items.set(key, value);
    while (this.items.size > this.limit) {
      const oldest = this.items.keys().next();
      if (!oldest.done) this.items.delete(oldest.value);
    }
    return this;
  }
  /** @param {K} key */
  delete(key) {
    return this.items.delete(key);
  }
  clear() {
    this.items.clear();
  }
  get size() {
    return this.items.size;
  }
}
