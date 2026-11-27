import * as Location from "expo-location";

// Opening a letter is permanent. A previous visit cannot confirm arrival now.
export async function locateForLetter() {
  const { granted } = await Location.requestForegroundPermissionsAsync();
  if (!granted)
    throw new Error("위치 권한을 허용해야 이 편지를 열 수 있어요.");

  const position = await Location.getCurrentPositionAsync({
    accuracy: Location.Accuracy.High,
  }).catch(() => null);
  if (!position)
    throw new Error(
      "지금 위치를 확인하지 못했어요. 잠시 후 다시 시도해 주세요.",
    );

  const age = Date.now() - position.timestamp;
  const { latitude, longitude, accuracy } = position.coords;
  if (!(age >= 0 && age <= 30_000))
    throw new Error("최근 위치를 확인하지 못했어요. 다시 시도해 주세요.");
  if (!(accuracy !== null && accuracy >= 0 && accuracy <= 200))
    throw new Error(
      "위치가 정확하지 않아요. 위치 설정을 확인하고 다시 시도해 주세요.",
    );
  return { lat: latitude, lng: longitude };
}
