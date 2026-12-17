// Scores are clipped text-line areas. Blank layout space and navigation have no vote.
/** @param {{id:string,area:number}[]} scores @param {string|null} current @returns {string|null} */
export function visibleTextWinner(scores, current) {
  let winner = null,
    area = 0;
  for (const score of scores) {
    if (!Number.isFinite(score.area) || score.area <= 0) continue;
    if (score.area > area || (score.area === area && score.id === current)) {
      winner = score.id;
      area = score.area;
    }
  }
  return winner;
}
/** @param {{top:number,bottom:number,left:number,right:number}[]} rects @param {{top:number,bottom:number,left:number,right:number}} viewport @returns {number} */
export function clippedTextArea(rects, viewport) {
  return rects.reduce(
    (area, r) =>
      area +
      Math.max(
        0,
        Math.min(r.right, viewport.right) - Math.max(r.left, viewport.left),
      ) *
        Math.max(
          0,
          Math.min(r.bottom, viewport.bottom) - Math.max(r.top, viewport.top),
        ),
    0,
  );
}
