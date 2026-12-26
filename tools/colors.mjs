// Gives every place one of `n` map colours: never the same as a neighbour, and as unlike other nearby places as possible.
export function colorize(places, near, dist, n = 6) {
  const color = {}, used = Array(n).fill(0), left = new Set(places);
  while (left.size) {
    let pick, best = -1; // the place with the fewest colours left goes first
    for (const p of left) {const s = new Set(near(p).map(q => color[q]).filter(c => c !== undefined)).size * 100 + near(p).length; if (s > best) {best = s; pick = p}}
    left.delete(pick);
    const cost = Array(n).fill(0).map((_, c) => used[c] * .02);
    for (const q in color) {const d = dist(pick, q); cost[color[q]] += near(pick).includes(q) ? 1e6 : 1 / (d * d + .01)}
    color[pick] = cost.indexOf(Math.min(...cost)); used[color[pick]]++;
  }
  for (const p of places) for (const q of near(p)) if (color[p] === color[q]) throw Error(`same colour: ${p} and ${q}`);
  return color;
}
