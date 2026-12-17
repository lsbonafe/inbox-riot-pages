export function sourceDestination(id, prop, language = "en") {
  if (prop.source) {
    const url = new URL(prop.source);
    if (url.protocol !== "https:" || url.username || url.password)
      throw Error("Artwork source must be a public HTTPS URL.");
    return url.href;
  }
  if (!["generated", "provided", "constructed"].includes(prop.origin))
    throw Error("Artwork needs a source or a declared local origin.");
  return `art-sources.html?lang=${language === "pt-BR" ? "pt-BR" : "en"}#${encodeURIComponent(id)}`;
}
