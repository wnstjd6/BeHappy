import { groupRecords } from "../src/group-records";
import React, { useMemo, useRef, useState } from "react";
import { Pressable, ScrollView, StyleSheet, View } from "react-native";
import { Text } from "../src/typography";
import MapView, { Marker } from "react-native-maps";
import { ReviewLine } from "../src/home-records";
import { memberName, useRoom, type DateLog, type Photo } from "../src/data";
import { PhotoDetail } from "../src/moments";
import { Card, H, Hint, Pic, Screen, color, radius, styles } from "../src/ui";
import {
  areaName,
  datePins,
  districtCounts,
  provinces,
  useAreaSpots,
} from "../src/date-pins";
import { EditDate } from "../src/edit-date";

export default function DateMap() {
  const { data, token } = useRoom();
  const [photo, setPhoto] = useState<Photo | null>(null);
  const [focus, setFocus] = useState<string | null>(null);
  const [province, setProvince] = useState<string | null>(null);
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
  useAreaSpots(data, token);
  if (!data) return null;
  const { pins, region, visited, districts } = datePins(data);
  const total = Object.values(districtCounts).reduce((a, b) => a + b, 0);
  // A province logged only as a whole city (예: 부산) still counts as one place.
  const covered = provinces.reduce(
    (n, p) => n + Math.max(districts.get(p)?.size ?? 0, visited.has(p) ? 1 : 0),
    0,
  );
  const percent = (covered / total) * 100;
  const shown = focus ? data.dates.filter((d) => d.area === focus) : data.dates;
  return (
    <Screen>
      <View style={map.frame}>
        <MapView
          // Remount to fit again once searched areas get their coordinates.
          key={pins.map((p) => p.area).join("|")}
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
              accessibilityLabel={`${p.name} 데이트 ${p.count}번`}
            >
              <View style={map.pin}>
                <View style={[map.pea, focus === p.area && map.peaOn]}>
                  <Text style={[map.count, focus === p.area && map.countOn]}>
                    {p.count}
                  </Text>
                </View>
                <Text style={map.label}>{p.name}</Text>
              </View>
            </Marker>
          ))}
        </MapView>
      </View>
      {visited.size ? (
        <View style={{ gap: 8 }}>
          <View style={styles.row}>
            <Text style={styles.bold}>
              전국 {percent < 10 ? percent.toFixed(1) : Math.round(percent)}%
              채웠어요
            </Text>
            <Hint>
              시·군·구 {total}곳 중 {covered}곳
            </Hint>
          </View>
          <View style={map.provinces}>
            {provinces.map((p) => (
              <Pressable
                key={p}
                accessibilityRole="button"
                accessibilityState={{ selected: province === p }}
                accessibilityLabel={
                  p + (visited.has(p) ? `, ${visited.get(p)}번 다녀옴` : "")
                }
                onPress={() => setProvince(province === p ? null : p)}
                style={[
                  map.province,
                  visited.has(p) && map.provinceOn,
                  province === p && map.provinceFocus,
                ]}
              >
                <Text
                  style={[
                    map.provinceText,
                    visited.has(p) && { color: color.paper },
                  ]}
                >
                  {p}
                </Text>
              </Pressable>
            ))}
          </View>
          {province && (
            <View style={{ gap: 2 }}>
              <Text style={styles.bold}>
                {province} {districtCounts[province]}곳 중{" "}
                {districts.get(province)?.size ?? 0}곳
              </Text>
              <Hint>
                {districts.get(province)?.size
                  ? [...districts.get(province)!].join(", ")
                  : visited.has(province)
                    ? "데이트 기록에서 동네를 검색해 고르면 시·군·구까지 채워져요."
                    : "아직 함께 가 보지 않았어요."}
              </Hint>
            </View>
          )}
        </View>
      ) : null}
      {pins.length ? (
        <View style={map.stats}>
          <View style={map.stat}>
            <Text style={map.statValue}>{pins.length}곳</Text>
            <Hint>다녀온 동네</Hint>
          </View>
          <View style={map.stat}>
            <Text style={map.statValue}>{data.dates.length}번</Text>
            <Hint>함께한 데이트</Hint>
          </View>
          <View style={map.stat}>
            <Text style={map.statValue} numberOfLines={1}>
              {pins[0].name}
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
                {a ? areaName(a) : "전체"}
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
                {d.area ? ", " + areaName(d.area) : ""}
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
  provinces: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  province: {
    minWidth: 52,
    paddingVertical: 6,
    alignItems: "center",
    borderRadius: radius.control,
    borderWidth: 1,
    borderColor: color.line,
    backgroundColor: color.paper,
  },
  provinceOn: { backgroundColor: color.green, borderColor: color.green },
  // The thicker border takes its pixel from the padding, so chips never move.
  provinceFocus: { borderColor: color.ink, borderWidth: 2, paddingVertical: 5 },
  provinceText: { fontSize: 14, fontWeight: "600", color: color.muted },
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
