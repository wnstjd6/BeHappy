import type { Space } from "./data";

// The closest past year with photos or opened letters on today's month-day.
export function yearAgo(data: Space) {
  const [year, rest] = [Number(data.today.slice(0, 4)), data.today.slice(4)];
  for (let back = 1; back <= 20; back++) {
    const day = year - back + rest;
    const photos = data.photos.filter((p) => p.day === day);
    const letters = data.letters.filter(
      (l) => l.opensOn === day && l.body !== null,
    );
    if (photos.length || letters.length) return { back, day, photos, letters };
  }
  return null;
}
