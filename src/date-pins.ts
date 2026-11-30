import type { Space } from "./data";
import areas from "./areas.json";

const spots: Record<string, number[]> = areas;

export function datePins(data: Space) {
  const visits = new Map<string, number>();
  for (const d of data.dates)
    if (spots[d.area]) visits.set(d.area, (visits.get(d.area) ?? 0) + 1);
  const pins = [...visits]
    .map(([area, count]) => ({
      area,
      count,
      lat: spots[area][0],
      lng: spots[area][1],
    }))
    .sort((a, b) => b.count - a.count);
  const lats = pins.map((p) => p.lat),
    lngs = pins.map((p) => p.lng);
  const span = (v: number[]) =>
    Math.max(0.12, (Math.max(...v) - Math.min(...v)) * 1.8);
  // Without pins, show the whole country so the first trip has room to land.
  const region = pins.length
    ? {
        latitude: (Math.min(...lats) + Math.max(...lats)) / 2,
        longitude: (Math.min(...lngs) + Math.max(...lngs)) / 2,
        latitudeDelta: span(lats),
        longitudeDelta: span(lngs),
      }
    : { latitude: 36.4, longitude: 127.8, latitudeDelta: 5, longitudeDelta: 5 };
  return { pins, region, total: Object.keys(spots).length };
}
