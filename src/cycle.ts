import { between, shift } from "./milestones.ts";

export type CycleRecord = { starts: string[]; ends: string[] };

// Like Clue: averages over the last six cycles; like Flo: a range when cycles vary.
// shortcut: plain averages, no symptoms or temperature; an estimate, not medical advice.
export function predict({ starts, ends }: CycleRecord, today: string) {
  const recent = [...new Set(starts)].sort().slice(-7);
  const last = recent.at(-1);
  if (!last) return null;
  // Gaps far outside a usual cycle are probably a missed record, so they don't count.
  const gaps = recent
    .slice(1)
    .map((d, i) => between(d, recent[i]))
    .filter((g) => g >= 15 && g <= 60);
  const mean = (xs: number[], fallback: number) =>
    xs.length
      ? Math.round(xs.reduce((a, b) => a + b, 0) / xs.length)
      : fallback;
  const length = mean(gaps, 28);
  // A period lasts from its start to the first end logged before the next start.
  const lasted = recent
    .map((s, i) => {
      const end = ends
        .filter((e) => e >= s && (!recent[i + 1] || e < recent[i + 1]))
        .sort()[0];
      return end ? between(end, s) + 1 : 0;
    })
    .filter((n) => n >= 1 && n <= 10);
  const periodLength = mean(lasted, 5);
  // Over 7 days between the shortest and longest cycle counts as irregular.
  const spread = gaps.length > 1 ? Math.max(...gaps) - Math.min(...gaps) : 0;
  const since = between(today, last);
  const endedNow = ends.some((e) => e >= last);
  const next = shift(last, Math.max(1, Math.ceil(since / length)) * length);
  const early = gaps.length > 1 ? length - Math.min(...gaps) : 0;
  const late = gaps.length > 1 ? Math.max(...gaps) - length : 0;
  return {
    length,
    periodLength,
    last,
    next,
    // The window the next start may fall in; equal ends mean a single day.
    from: shift(next, -early),
    to: shift(next, late),
    irregular: spread > 7,
    during: since >= 0 && since < periodLength && !endedNow ? since + 1 : 0,
    days: between(next, today),
  };
}

// The sealed record opens to {"starts": [...], "ends": [...]}; anything else reads as empty.
export function recordOf(data?: string): CycleRecord {
  try {
    const r = data ? JSON.parse(data) : {};
    const list = (v: unknown): string[] =>
      Array.isArray(v) ? v.filter(isCalendarDay) : [];
    return { starts: list(r.starts), ends: list(r.ends) };
  } catch {
    return { starts: [], ends: [] };
  }
}

// Publish only one forecast. Once its window passes, wait for a fresh forecast from the owner.
export function cycleSummary(record: CycleRecord, today: string) {
  const p = predict(record, today);
  return p && JSON.stringify({
    from: p.from, to: p.to, next: p.next,
    activeUntil: p.during ? shift(today, p.periodLength - p.during) : null,
  });
}

export function sharedForecast(data: string | undefined, today: string) {
  try {
    const s = JSON.parse(data || "null");
    if (!s || !isCalendarDay(s.from) || !isCalendarDay(s.to) || !isCalendarDay(s.next) ||
        s.from > s.next || s.next > s.to || today > s.to) return null;
    return {
      from: s.from as string, to: s.to as string, next: s.next as string,
      days: Math.max(0, between(s.next, today)),
      during: isCalendarDay(s.activeUntil) && today <= s.activeUntil,
    };
  } catch {
    return null;
  }
}

function isCalendarDay(value: unknown): value is string {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value))
    return false;
  const date = new Date(value + "T00:00:00Z");
  return Number.isFinite(date.getTime()) &&
    date.toISOString().slice(0, 10) === value;
}
