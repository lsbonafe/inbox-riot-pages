// @ts-check
/** @param {unknown} path */
export function isArchiveArtwork(path) {
  return (
    typeof path === "string" &&
    /^assets\/archive-art\/[a-f0-9]{64}\.(?:jpg|png|svg|webp)$/.test(path)
  );
}
