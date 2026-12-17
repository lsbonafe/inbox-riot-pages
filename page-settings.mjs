import { currentLanguage, t } from "./i18n.mjs";

export function watchRoomTheme(finish, redraw) {
  const root = document.documentElement;
  const observer = new MutationObserver(() => {
    finish.night.value = root.dataset.theme === "dark";
    redraw(root.dataset.theme);
  });
  observer.observe(root, { attributeFilter: ["data-theme"] });
  return observer;
}

export function languageUI() {
  document.documentElement.lang = currentLanguage();
  document.querySelector("#language").value = currentLanguage();
  document.querySelectorAll("[data-i18n]").forEach((node) => {
    node.textContent = t(node.dataset.i18n);
  });
  document.querySelectorAll("[data-i18n-aria]").forEach((node) => {
    node.setAttribute("aria-label", t(node.dataset.i18nAria));
  });
}

export function applyPageSettings(config, root = document) {
  root.documentElement.style.setProperty(
    "--encounter-min-height",
    `${config.layout.encounterMinHeightPx}px`,
  );
  root.documentElement.style.setProperty(
    "--encounter-viewport-height",
    `${config.layout.encounterViewportRatio * 100}svh`,
  );
  root.documentElement.dataset.roomDetails = String(config.room.enabled);
  for (const image of root.querySelectorAll("[data-room-art]"))
    image.src = config.room.artworks[image.dataset.roomArt];
  root.documentElement.style.setProperty(
    "--topic-height",
    `${config.layout.topicHeight}px`,
  );
  root.documentElement.style.setProperty(
    "--mobile-topic-height",
    `${config.layout.mobileTopicHeight}px`,
  );
  for (const [name, value] of Object.entries({
    "artwork-max": `${config.layout.artworkMaxPx}px`,
    "desktop-scene-width": `min(${config.layout.sceneColumnRatio * 100}vw, ${config.layout.sceneColumnMaxPx}px)`,
    "mobile-artwork-max": `${config.layout.mobileArtworkMaxPx}px`,
    "mobile-artwork-height": `${config.layout.mobileArtworkHeightRatio * 100}svh`,
    "thought-width": `${config.layout.thoughtMaxCh}ch`,
    "response-gap": `${config.layout.responseGapPx}px`,
  }))
    root.documentElement.style.setProperty("--" + name, value);
}
