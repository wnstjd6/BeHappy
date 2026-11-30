import { useEffect, useState } from "react";
import type { Space } from "./data";
import areas from "./areas.json";
import { lookupRegions } from "./nearby";
import { areaName, districtOf, provinceOf } from "./provinces";

export { areaName, districtCounts, provinceOf, provinces } from "./provinces";

// Built-in course areas plus Kakao addresses found while the app runs.
const spots: Record<string, number[]> = { ...areas };

export function datePins(data: Space) {
  const visits = new Map<string, number>();
  for (const d of data.dates)
    if (spots[d.area]) visits.set(d.area, (visits.get(d.area) ?? 0) + 1);
  const pins = [...visits]
    .map(([area, count]) => ({
      area,
      name: areaName(area),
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
  // Dates per province; its size is how many provinces we have been to.
  const visited = new Map<string, number>();
  const districts = new Map<string, Set<string>>();
  for (const d of data.dates) {
    const p = provinceOf(d.area);
    if (!p) continue;
    visited.set(p, (visited.get(p) ?? 0) + 1);
    const district = districtOf(d.area);
    if (district)
      districts.set(p, (districts.get(p) ?? new Set()).add(district));
  }
  return { pins, region, visited, districts };
}

// Finds coordinates for searched areas once per app run, then re-renders.
export function useAreaSpots(data: Space | null | undefined, token: string) {
  const [, setFound] = useState(0);
  const missing = [...new Set(data?.dates.map((d) => d.area) ?? [])]
    .filter((a) => a && !spots[a] && provinceOf(a))
    .join("\n");
  useEffect(() => {
    let active = true;
    for (const area of missing ? missing.split("\n") : [])
      void lookupRegions(area, token)
        .then(([hit]) => {
          if (!hit) return;
          spots[area] = [hit.lat, hit.lng];
          if (active) setFound((n) => n + 1);
        })
        .catch(() => {});
    return () => {
      active = false;
    };
  }, [missing, token]);
}
