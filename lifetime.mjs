// Each controller owns and releases its listeners as one lifetime.
export class Lifetime {
  constructor() {
    this.controller = new AbortController();
  }
  /** @param {EventTarget} target @param {string} type @param {EventListenerOrEventListenerObject} handler @param {AddEventListenerOptions} options */
  listen(target, type, handler, options = {}) {
    target.addEventListener(type, handler, {
      ...options,
      signal: this.controller.signal,
    });
  }
  dispose() {
    this.controller.abort();
  }
}
