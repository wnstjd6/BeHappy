import React, { useState } from "react";
import { Pressable, ScrollView, Text, View } from "react-native";
import MapView, { Marker } from "react-native-maps";
import { memberName, useRoom, type Photo } from "../src/data";
import { PhotoDetail } from "../src/moments";
import {
  Card,
  H,
  Hint,
  P,
  Pic,
  Screen,
  color,
  radius,
  styles,
} from "../src/ui";
import areas from "../src/areas.json";

const spots: Record<string, number[]> = areas;

export default function DateMap() {
  const { data } = useRoom();
  const [photo, setPhoto] = useState<Photo | null>(null);
  if (!data) return null;
  const visits = new Map<string, number>();
  for (const d of data.dates)
    if (spots[d.area]) visits.set(d.area, (visits.get(d.area) ?? 0) + 1);
  const pins = [...visits].map(([area, count]) => ({
    area,
    count,
    lat: spots[area][0],
    lng: spots[area][1],
  }));
  const lats = pins.map((p) => p.lat),
    lngs = pins.map((p) => p.lng);
  // Without pins, show the whole country so the first trip has room to land.
  const region = pins.length
    ? {
        latitude: (Math.min(...lats) + Math.max(...lats)) / 2,
        longitude: (Math.min(...lngs) + Math.max(...lngs)) / 2,
        latitudeDelta: Math.max(
          0.08,
          (Math.max(...lats) - Math.min(...lats)) * 1.6,
        ),
        longitudeDelta: Math.max(
          0.08,
          (Math.max(...lngs) - Math.min(...lngs)) * 1.6,
        ),
      }
    : { latitude: 36.4, longitude: 127.8, latitudeDelta: 5, longitudeDelta: 5 };
  return (
    <Screen>
      <View
        style={{
          height: 260,
          borderRadius: radius.card,
          overflow: "hidden",
          borderWidth: 1,
          borderColor: color.line,
        }}
      >
        <MapView style={{ flex: 1 }} initialRegion={region}>
          {pins.map((p) => (
            <Marker
              key={p.area}
              coordinate={{ latitude: p.lat, longitude: p.lng }}
              title={p.area}
              description={`데이트 ${p.count}번`}
              pinColor={color.green}
            />
          ))}
        </MapView>
      </View>
      <Text style={styles.text}>
        {pins.length
          ? `함께 다녀온 동네 ${pins.length}곳, 데이트 ${data.dates.length}번`
          : "코스로 데이트를 기록하면 다녀온 동네가 지도에 쌓여요."}
      </Text>
      {data.dates.map((d) => {
        const shots = data.photos.filter((p) => p.day === d.day);
        return (
          <Card key={d.id}>
            <Hint>
              {d.day}
              {d.area ? "  " + d.area : ""}
            </Hint>
            <H>{d.first}</H>
            {!!d.second && <P>{d.second}</P>}
            {!!shots.length && (
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={{ gap: 8 }}
              >
                {shots.map((p) => (
                  <Pressable
                    key={p.id}
                    accessibilityRole="button"
                    accessibilityLabel={memberName(data, p.author) + "의 사진"}
                    onPress={() => setPhoto(p)}
                  >
                    <Pic photo={p} style={{ width: 84 }} />
                  </Pressable>
                ))}
              </ScrollView>
            )}
            {data.reviews
              .filter((v) => v.dateId === d.id)
              .map((v) => (
                <Text key={v.author} style={styles.text}>
                  {memberName(data, v.author)}:{" "}
                  {v.again ? "또 갈래요" : "한 번이면 충분"}
                  {v.note ? ", " + v.note : ""}
                </Text>
              ))}
          </Card>
        );
      })}
      {photo && <PhotoDetail photo={photo} close={() => setPhoto(null)} />}
    </Screen>
  );
}
