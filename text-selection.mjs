import { visibleTextWinner, clippedTextArea } from "./encounter-model.mjs";
export function measureWallSet(topics, current, mobile, root = document) {
  const $ = (s) => root.querySelector(s);
  const readingTop =
    Math.max(
      $(".masthead").getBoundingClientRect().bottom,
      mobile || innerHeight < 481
        ? $("#mobile-stage").getBoundingClientRect().bottom
        : 0,
    ) + 12;
  const opening = $("#edition-opening");
  if (
    opening &&
    !opening.hidden &&
    (scrollY < 20 || opening.getBoundingClientRect().bottom > readingTop)
  )
    return "landing";
  if (scrollY < 20) return topics[0]?.dataset.id ?? null;
  const top = Math.max(
    readingTop,
    ($("#topic-switcher")?.getBoundingClientRect().bottom ?? 0) + 12,
  );
  return measureVisibleText(topics, current, top);
}
export function measureVisibleText(rows, current, top) {
  const viewport = {
    top,
    bottom: innerHeight - 12,
    left: 0,
    right: innerWidth,
  };
  const scores = rows
    .filter((row) => !row.hidden)
    .map((row) => {
      const box = row.getBoundingClientRect();
      let area = 0;
      if (box.bottom > top && box.top < viewport.bottom) {
        for (const block of row.querySelectorAll(
          ".encounter-title,.article-introduction,.article-story > h3,.article-story > h4,.article-story > p",
        )) {
          const bounds = block.getBoundingClientRect();
          if (bounds.bottom <= top || bounds.top >= viewport.bottom) continue;
          const range = document.createRange();
          range.selectNodeContents(
            block.querySelector(".summary-copy") ?? block,
          );
          area += clippedTextArea([...range.getClientRects()], viewport);
        }
      }
      return { id: row.dataset.id || row.id, area };
    });
  return visibleTextWinner(scores, current);
}
