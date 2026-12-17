/** @typedef {{credit:string,displayTitle?:string,listening?:{artist:string,name:string}}} Artwork */
/** @param {Artwork} prop */
export function artworkInfo(prop) {
  if (prop.listening)
    return { title: `${prop.listening.artist} — ${prop.listening.name}` };
  return { title: prop.displayTitle || prop.credit };
}
