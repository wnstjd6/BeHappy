// Erasing cuts strokes instead of dropping them: the part under the eraser
// goes and the rest stays. Points are [x, y, ms].
export function rub(strokes: number[][][], x: number, y: number, r: number) {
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
  const out: number[][][] = [];
  for (const s of strokes) {
    if (!s.some((p, i) => near(p) || (i > 0 && crosses(s[i - 1], p)))) {
      out.push(s);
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
    for (const p of dense)
      if (near(p)) {
        if (piece.length) out.push(piece);
        piece = [];
      } else piece.push(p);
    if (piece.length) out.push(piece);
  }
  return out;
}
