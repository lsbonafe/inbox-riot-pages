// Apply the saved choice before the first paint, including on direct edition links.
(() => {
  const key = "inbox-riot.quiet-thoughts.theme";
  const system = matchMedia("(prefers-color-scheme: dark)");
  const root = document.documentElement;
  let saved;
  try {
    saved = localStorage.getItem(key);
  } catch {
    /* Storage is optional. */
  }
  function apply() {
    const explicit = saved === "light" || saved === "dark";
    root.dataset.theme = explicit ? saved : system.matches ? "dark" : "light";
    document
      .getElementById("theme")
      ?.setAttribute("aria-pressed", String(root.dataset.theme === "dark"));
  }
  apply();
  system.addEventListener("change", apply);
  document.addEventListener(
    "DOMContentLoaded",
    () => {
      apply();
      document.getElementById("theme").addEventListener("click", () => {
        saved = root.dataset.theme === "dark" ? "light" : "dark";
        try {
          localStorage.setItem(key, saved);
        } catch {
          /* Keep this session's choice. */
        }
        apply();
      });
    },
    { once: true },
  );
})();
