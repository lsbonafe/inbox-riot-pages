/** @typedef {{image:HTMLImageElement|ImageBitmap}} TypingFrame */
/** Decode only the active pose. A navigation can finish before its bitmaps do. */
export class TypingBitmaps {
  /** @param {typeof createImageBitmap|undefined} [decode] */
  constructor(decode = globalThis.createImageBitmap?.bind(globalThis)) {
    this.decode = decode;
    this.revision = 0;
    /** @type {Set<ImageBitmap>} */
    this.live = new Set();
  }
  /** @param {TypingFrame[]} frames @param {number} size */
  prepare(frames, size) {
    this.clear();
    const revision = this.revision;
    const decode = this.decode;
    if (!decode) return;
    for (const frame of frames)
      void this.prepareFrame(decode, frame, size, revision);
  }
  /** @param {typeof createImageBitmap} decode @param {TypingFrame} frame @param {number} size @param {number} revision */
  async prepareFrame(decode, frame, size, revision) {
    // Only replace the photo. The actor mask stays in its native geometry.
    let bitmap;
    try {
      bitmap = await decode(frame.image, {
        resizeWidth: size,
        resizeHeight: size,
        resizeQuality: "high",
      });
    } catch {
      // The loaded photo remains a usable canvas source.
      return;
    }
    if (revision !== this.revision) return bitmap.close();
    this.live.add(bitmap);
    frame.image = bitmap;
  }
  clear() {
    this.revision++;
    for (const bitmap of this.live) bitmap.close();
    this.live.clear();
  }
}
