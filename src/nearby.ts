import * as Location from "expo-location";
import areas from "./areas.json";

const centers: Record<string, number[]> = areas;

export type Spot = { lat: number; lng: number };

// null when the person declines location access.
export async function locate(): Promise<Spot | null> {
  const { granted } = await Location.requestForegroundPermissionsAsync();
  if (!granted) return null;
  // A fresh fix can fail indoors or on a simulator with no location set.
  const position = await Location.getCurrentPositionAsync({
    accuracy: Location.Accuracy.Balanced,
  }).catch(() => Location.getLastKnownPositionAsync());
  if (!position)
    throw new Error(
      "지금 위치를 찾지 못했어요. 잠시 후 다시 시도하거나 동네를 직접 골라 주세요.",
    );
  return { lat: position.coords.latitude, lng: position.coords.longitude };
}

// Closest course area; good enough for picking a neighbourhood, not for routing.
export function nearestArea({ lat, lng }: Spot) {
  const squeeze = Math.cos((lat * Math.PI) / 180);
  return Object.entries(centers)
    .map(([name, [a, b]]) => ({
      name,
      d: (a - lat) ** 2 + ((b - lng) * squeeze) ** 2,
    }))
    .sort((x, y) => x.d - y.d)[0].name;
}
