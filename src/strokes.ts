// The paper under the writing.
export type Paper = "plain" | "lined" | "grid" | "dots";

// One stroke: colour, size 1-3, and points [x, y, ms] in canvas widths.
export type Stroke = {
  c: "ink" | "green" | "heart";
  w: 1 | 2 | 3;
  p: number[][];
};

// Erasing cuts strokes instead of dropping them: the part under the eraser
// goes and the rest stays, each piece keeping its pen.
export function rub(strokes: Stroke[], x: number, y: number, r: number) {
  const near = (p: number[]) => (p[0] - x) ** 2 + (p[1] - y) ** 2 < r * r;
  // Closest distance from the eraser centre to segment a-b is under r.
  const crosses = (a: number[], b: number[]) => {
    const dx = b[0] - a[0],
      dy = b[1] - a[1];
    const len = dx * dx + dy * dy;
    const t = len
      ? Math.max(0, Math.min(1, ((x - a[0]) * dx + (y - a[1]) * dy) / len))
      : 0;
    return (a[0] + t * dx - x) ** 2 + (a[1] + t * dy - y) ** 2 < r * r;
  };
  const out: Stroke[] = [];
  for (const stroke of strokes) {
    const s = stroke.p;
    if (!s.some((p, i) => near(p) || (i > 0 && crosses(s[i - 1], p)))) {
      out.push(stroke);
      continue;
    }
    // Only a touched stroke gets extra points, so the cut lands at the eraser's edge.
    const dense = s.flatMap((p, i) => {
      if (!i) return [p];
      const a = s[i - 1],
        steps = Math.ceil(Math.hypot(p[0] - a[0], p[1] - a[1]) / (r / 3));
      return Array.from({ length: steps }, (_, k) =>
        a.map((v, j) => v + ((p[j] - v) * (k + 1)) / steps),
      );
    });
    let piece: number[][] = [];
    const keep = () => piece.length && out.push({ ...stroke, p: piece });
    for (const p of dense)
      if (near(p)) {
        keep();
        piece = [];
      } else piece.push(p);
    keep();
  }
  return out;
}
