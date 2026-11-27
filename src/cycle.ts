import { between, shift } from "./milestones.ts";

export const PERIOD_DAYS = 5;

// shortcut: average of the last six gaps (28 days until there are two starts); an estimate, not medical advice.
export function predict(starts: string[], today: string) {
  const recent = [...new Set(starts)].sort().slice(-7);
  const last = recent.at(-1);
  if (!last) return null;
  // Gaps far outside a usual cycle are probably a missed record, so they don't count.
  const gaps = recent
    .slice(1)
    .map((d, i) => between(d, recent[i]))
    .filter((g) => g >= 15 && g <= 60);
  const length = gaps.length
    ? Math.round(gaps.reduce((a, b) => a + b, 0) / gaps.length)
    : 28;
  const since = between(today, last);
  if (since >= 0 && since < PERIOD_DAYS)
    return {
      length,
      last,
      next: shift(last, length),
      during: since + 1,
      days: 0,
    };
  let next = shift(last, length);
  while (next < today) next = shift(next, length);
  return { length, last, next, during: 0, days: between(next, today) };
}

// The sealed record opens to {"starts": [...]}; anything else reads as empty.
export function startsOf(data?: string): string[] {
  try {
    const starts = data ? JSON.parse(data).starts : [];
    return Array.isArray(starts) ? starts : [];
  } catch {
    return [];
  }
}
