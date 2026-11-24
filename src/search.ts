import type { Space } from "./data";

export type Hit = {
  key: string;
  kind: string;
  day: string;
  text: string;
  route?: {
    pathname: "/dictionary" | "/itinerary" | "/foods";
    params?: { id: string };
  };
};

const fold = (value: string) =>
  value.normalize("NFC").toLocaleLowerCase().replace(/\s+/g, "");

// Every word must appear somewhere in the record, in any order.
export function searchRecords(data: Space, query: string): Hit[] {
  const words = query.trim().split(/\s+/).map(fold).filter(Boolean);
  if (!words.length) return [];
  const match = (...fields: (string | null | undefined)[]) => {
    const all = fold(fields.filter(Boolean).join(" "));
    return words.every((w) => all.includes(w));
  };
  const hits: Hit[] = [];
  for (const l of data.letters)
    if (l.body && match(l.body))
      hits.push({
        key: "l" + l.id,
        kind: "편지",
        day: l.opensOn,
        text: l.body,
      });
  for (const p of data.photos)
    if (match(p.caption, p.place))
      hits.push({
        key: "p" + p.id,
        kind: "사진",
        day: p.day,
        text: [p.caption, p.place].filter(Boolean).join(", "),
      });
  for (const d of data.dates) {
    const notes = data.reviews
      .filter((r) => r.dateId === d.id)
      .map((r) => r.note);
    if (match(d.first, d.second, d.area, ...notes))
      hits.push({
        key: "d" + d.id,
        kind: "데이트",
        day: d.day,
        text: [d.first, d.second].filter(Boolean).join(" → "),
      });
  }
  for (const f of data.foods)
    if (match(f.name, f.note))
      hits.push({
        key: "f" + f.id,
        kind: "맛집",
        day: f.day,
        text: [f.name, f.note].filter(Boolean).join(": "),
        route: { pathname: "/foods", params: { id: f.id } },
      });
  for (const q of data.questions) {
    const answers = q.answers.map((a) => a.body);
    if (match(q.prompt, ...answers))
      hits.push({ key: "q" + q.day, kind: "질문", day: q.day, text: q.prompt });
  }
  for (const i of data.itineraries)
    if (match(i.title, i.area, ...i.stops.flatMap((s) => [s.place, s.note])))
      hits.push({
        key: "i" + i.id,
        kind: "코스",
        day: i.day,
        text: i.title,
        route: { pathname: "/itinerary", params: { id: i.id } },
      });
  for (const m of data.marks)
    if (match(m.title))
      hits.push({ key: "m" + m.id, kind: "기념일", day: m.day, text: m.title });
  for (const e of data.expressions)
    if (match(e.term, e.meaning, e.origin, e.example))
      hits.push({
        key: "e" + e.id,
        kind: "우리 사전",
        day: e.day,
        text: e.term + ": " + e.meaning,
        route: { pathname: "/dictionary" },
      });
  return hits.sort((a, b) => b.day.localeCompare(a.day));
}
