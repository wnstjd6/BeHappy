// TheDayBefore-style counting: the first day together is day 1.
export type Milestone = { title: string; date: string; days: number };

const day = (d: Date) => d.toISOString().slice(0, 10);
const at = (s: string) => new Date(s + "T00:00:00Z");
export const shift = (s: string, n: number) =>
  day(new Date(at(s).getTime() + n * 86400000));
export const between = (a: string, b: string) =>
  Math.round((at(a).getTime() - at(b).getTime()) / 86400000);
// Same month and day in a given year; Feb 29 falls back to Feb 28.
export function inYear(s: string, year: number) {
  const [, m, d] = s.split("-").map(Number);
  const last = new Date(Date.UTC(year, m, 0)).getUTCDate();
  return day(new Date(Date.UTC(year, m - 1, Math.min(d, last))));
}

// The first day, 10 and 50 days, every 100 days to 1000, then every 500 to 10000, and each year to 30:
// all past ones, and the future up to three years ahead.
export function milestones(since: string, today: string): Milestone[] {
  const list: Milestone[] = [
    { title: "처음 만난 날", date: since, days: 0 },
    ...[10, 50].map((n) => ({
      title: `${n}일`,
      date: shift(since, n - 1),
      days: 0,
    })),
  ];
  for (let n = 100; n <= 10000; n += n < 1000 ? 100 : 500)
    list.push({ title: `${n}일`, date: shift(since, n - 1), days: 0 });
  const start = Number(since.slice(0, 4));
  for (let y = 1; y <= 30; y++)
    list.push({ title: `${y}주년`, date: inYear(since, start + y), days: 0 });
  const horizon = shift(today, 3 * 365);
  return list
    .filter((m) => m.date <= horizon)
    .map((m) => ({ ...m, days: between(m.date, today) }))
    .sort((a, b) => a.date.localeCompare(b.date));
}

// Next birthday on or after today, and the age (만 나이) turned that day.
export function nextBirthday(birthday: string, today: string) {
  const year = Number(today.slice(0, 4));
  let date = inYear(birthday, year);
  if (date < today) date = inYear(birthday, year + 1);
  return {
    date,
    days: between(date, today),
    age: Number(date.slice(0, 4)) - Number(birthday.slice(0, 4)),
  };
}
