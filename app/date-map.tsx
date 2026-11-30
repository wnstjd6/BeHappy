import { groupRecords } from "../src/group-records";
import React, { useMemo, useRef, useState } from "react";
import { Pressable, ScrollView, StyleSheet, View } from "react-native";
import { Text } from "../src/typography";
import MapView, { Marker } from "react-native-maps";
import { ReviewLine } from "../src/home-records";
import { memberName, useRoom, type DateLog, type Photo } from "../src/data";
import { PhotoDetail } from "../src/moments";
import { Card, H, Hint, Pic, Screen, color, radius, styles } from "../src/ui";
import { datePins } from "../src/date-pins";
import { EditDate } from "../src/edit-date";

export default function DateMap() {
  const { data } = useRoom();
  const [photo, setPhoto] = useState<Photo | null>(null);
  const [focus, setFocus] = useState<string | null>(null);
  const [editing, setEditing] = useState<DateLog | null>(null);
  const mapRef = useRef<MapView>(null);
  const photosByDay = useMemo(
    () => groupRecords(data?.photos ?? [], (p) => p.day),
    [data?.photos],
  );
  const reviewsByDate = useMemo(
    () => groupRecords(data?.reviews ?? [], (r) => r.dateId),
    [data?.reviews],
  );
  if (!data) return null;
  const { pins, region, total } = datePins(data);
  const shown = focus ? data.dates.filter((d) => d.area === focus) : data.dates;
  return (
    <Screen>
      <View style={map.frame}>
        <MapView
          style={{ flex: 1 }}
          ref={mapRef}
          initialRegion={region}
          onMapReady={() => {
            // Fit every pin; one pin keeps the neighborhood-level region above.
            if (pins.length > 1)
              mapRef.current?.fitToCoordinates(
                pins.map((p) => ({ latitude: p.lat, longitude: p.lng })),
                {
                  edgePadding: { top: 60, right: 60, bottom: 60, left: 60 },
                  animated: false,
                },
              );
          }}
          mapType="mutedStandard"
          showsPointsOfInterests={false}
          onPress={() => setFocus(null)}
        >
          {pins.map((p) => (
            <Marker
              key={p.area}
              coordinate={{ latitude: p.lat, longitude: p.lng }}
              onPress={() => setFocus(p.area)}
              accessibilityLabel={`${p.area} 데이트 ${p.count}번`}
            >
              <View style={map.pin}>
                <View style={[map.pea, focus === p.area && map.peaOn]}>
                  <Text style={[map.count, focus === p.area && map.countOn]}>
                    {p.count}
                  </Text>
                </View>
                <Text style={map.label}>{p.area}</Text>
              </View>
            </Marker>
          ))}
        </MapView>
      </View>
      {pins.length ? (
        <View style={{ gap: 6 }}>
          <View style={styles.row}>
            <Text style={styles.bold}>
              데이트 지도 {Math.round((pins.length / total) * 100)}% 채웠어요
            </Text>
            <Hint>
              {total}곳 중 {pins.length}곳
            </Hint>
          </View>
          <View
            accessible
            accessibilityRole="progressbar"
            accessibilityValue={{ min: 0, max: total, now: pins.length }}
            style={map.track}
          >
            <View
              style={[map.fill, { width: `${(pins.length / total) * 100}%` }]}
            />
          </View>
        </View>
      ) : null}
      {pins.length ? (
        <View style={map.stats}>
          <View style={map.stat}>
            <Text style={map.statValue}>{data.dates.length}번</Text>
            <Hint>함께한 데이트</Hint>
          </View>
          <View style={map.stat}>
            <Text style={map.statValue} numberOfLines={1}>
              {pins[0].area}
            </Text>
            <Hint>가장 자주 간 곳</Hint>
          </View>
        </View>
      ) : (
        <Text style={styles.text}>
          다녀온 데이트를 기록하면 동네마다 표시가 하나씩 생겨요.
        </Text>
      )}
      {!!pins.length && (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={{ gap: 8 }}
        >
          {[null, ...pins.map((p) => p.area)].map((a) => (
            <Pressable
              key={a ?? "all"}
              accessibilityRole="radio"
              accessibilityState={{ checked: focus === a }}
              onPress={() => setFocus(a)}
              style={[map.chip, focus === a && map.chipOn]}
            >
              <Text
                style={[styles.bold, focus === a && { color: color.paper }]}
              >
                {a ?? "전체"}
              </Text>
            </Pressable>
          ))}
        </ScrollView>
      )}
      {shown.map((d) => {
        const shots = photosByDay.get(d.day) ?? [];
        return (
          <Card key={d.id}>
            <View style={styles.row}>
              <Hint>
                {d.day}
                {d.area ? ", " + d.area : ""}
              </Hint>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="이 데이트 기록 고치기"
                onPress={() => setEditing(d)}
                style={{ minHeight: 44, justifyContent: "center" }}
              >
                <Text style={[styles.bold, { color: color.green }]}>
                  고치기
                </Text>
              </Pressable>
            </View>
            <H>{d.first}</H>
            {!!d.second && <Text style={styles.text}>{d.second}</Text>}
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
            {(reviewsByDate.get(d.id) ?? []).map((v) => (
              <ReviewLine key={v.author} data={data} review={v} />
            ))}
          </Card>
        );
      })}
      {photo && <PhotoDetail photo={photo} close={() => setPhoto(null)} />}
      {editing && <EditDate item={editing} close={() => setEditing(null)} />}
    </Screen>
  );
}

const map = StyleSheet.create({
  frame: {
    height: 340,
    borderRadius: radius.card,
    overflow: "hidden",
    borderWidth: 1,
    borderColor: color.line,
  },
  pin: { alignItems: "center", gap: 2 },
  pea: {
    minWidth: 32,
    height: 32,
    borderRadius: 16,
    paddingHorizontal: 6,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: color.paper,
    borderWidth: 2,
    borderColor: color.green,
  },
  peaOn: { backgroundColor: color.green },
  count: { fontSize: 15, fontWeight: "700", color: color.green },
  countOn: { color: color.paper },
  label: {
    fontSize: 12,
    fontWeight: "600",
    color: color.ink,
    backgroundColor: color.paper,
    paddingHorizontal: 4,
    borderRadius: 4,
    overflow: "hidden",
  },
  track: {
    height: 8,
    borderRadius: 4,
    overflow: "hidden",
    backgroundColor: color.line,
  },
  fill: { height: "100%", backgroundColor: color.green },
  stats: { flexDirection: "row", gap: 8 },
  stat: {
    flex: 1,
    padding: 12,
    gap: 2,
    borderRadius: radius.card,
    borderWidth: 1,
    borderColor: color.line,
    backgroundColor: color.paper,
  },
  statValue: { fontSize: 21, fontWeight: "700", color: color.ink },
  chip: {
    minHeight: 44,
    paddingHorizontal: 14,
    justifyContent: "center",
    borderRadius: radius.control,
    borderWidth: 1,
    borderColor: color.line,
    backgroundColor: color.paper,
  },
  chipOn: { backgroundColor: color.green, borderColor: color.green },
});
