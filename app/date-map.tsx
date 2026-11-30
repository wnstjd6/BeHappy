import { groupRecords } from "../src/group-records";
import React, { useMemo, useRef, useState } from "react";
import { Pressable, ScrollView, StyleSheet, View } from "react-native";
import { Text } from "../src/typography";
import MapView, { Marker } from "react-native-maps";
import { SymbolView } from "expo-symbols";
import { ReviewLine } from "../src/home-records";
import { memberName, useRoom, type DateLog, type Photo } from "../src/data";
import { PhotoDetail } from "../src/moments";
import {
  Card,
  Entry,
  H,
  Hint,
  Pic,
  Screen,
  color,
  radius,
  styles,
} from "../src/ui";
import {
  areaName,
  datePins,
  provinceOf,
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
  const [open, setOpen] = useState<string | null>(null);
  const [listHeight, setListHeight] = useState(0);
  const [query, setQuery] = useState("");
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
  const words = query.trim().toLowerCase();
  const shown = data.dates.filter(
    (d) =>
      (focus
        ? d.area === focus
        : !province || provinceOf(d.area) === province) &&
      (!words ||
        [d.first, d.second, d.area, d.day]
          .join(" ")
          .toLowerCase()
          .includes(words)),
  );
  // Newest month first, as "2026년 11월" sections.
  const months = groupRecords(shown, (d) => d.day.slice(0, 7));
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
              onPress={() => {
                setFocus(p.area);
                setProvince(provinceOf(p.area));
              }}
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
                onPress={() => {
                  setFocus(null);
                  setProvince(province === p ? null : p);
                }}
                style={[map.province, visited.has(p) && shade(visited.get(p)!)]}
              >
                <Text
                  style={[
                    map.provinceText,
                    visited.has(p) && { color: color.paper },
                  ]}
                >
                  {p}
                </Text>
                {province === p && <View style={map.ring} />}
              </Pressable>
            ))}
            {/* An 18th empty cell keeps the last row's chips the same width. */}
            <View
              style={[
                map.province,
                { borderWidth: 0, backgroundColor: "transparent" },
              ]}
            />
          </View>
          <View style={map.legend}>
            {[
              [1, "1번"],
              [2, "2~3번"],
              [4, "4번 이상"],
            ].map(([n, label]) => (
              <View key={label} style={map.legendItem}>
                <View style={[map.swatch, shade(n as number)]} />
                <Hint>{label}</Hint>
              </View>
            ))}
          </View>
          {/* Always laid out, so choosing a province never shifts the page. */}
          {!province ? (
            <View style={map.detail}>
              <Text style={styles.bold}>지역별로 보기</Text>
              <Hint>
                칸을 누르면 다녀온 시·군·구와 그곳 데이트만 모아 봐요.
              </Hint>
            </View>
          ) : (
            <View style={map.detail}>
              <Text style={styles.bold}>
                {province} {districtCounts[province]}곳 중{" "}
                {Math.max(
                  districts.get(province)?.size ?? 0,
                  visited.has(province) ? 1 : 0,
                )}
                곳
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
      {data.dates.length > 0 && (
        <Entry
          accessibilityLabel="데이트 기록 검색"
          placeholder="장소나 동네로 찾기 · 볼링, 광안리"
          value={query}
          onChangeText={setQuery}
          maxLength={30}
          autoCorrect={false}
          returnKeyType="search"
          clearButtonMode="while-editing"
        />
      )}
      {!!data.dates.length && (
        <View style={[styles.row, { minHeight: 44 }]}>
          <Text style={styles.bold}>
            {focus ? areaName(focus) : (province ?? (words ? "찾은" : "모든"))}{" "}
            데이트 {shown.length}번
          </Text>
          {(focus || province) && (
            <Pressable
              accessibilityRole="button"
              onPress={() => {
                setFocus(null);
                setProvince(null);
              }}
              style={{ minHeight: 44, justifyContent: "center" }}
            >
              <Text style={[styles.bold, { color: color.green }]}>
                전체 보기
              </Text>
            </Pressable>
          )}
        </View>
      )}
      {/* Keeps the full list's height while filtered, so the page does not jump up. */}
      <View
        style={{
          gap: 18,
          minHeight: focus || province || words ? listHeight : 0,
        }}
        onLayout={(e) => {
          if (!focus && !province && !words)
            setListHeight(e.nativeEvent.layout.height);
        }}
      >
        {!shown.length && !!data.dates.length && (
          <Hint>찾는 기록이 없어요. 다른 낱말로 찾아보세요.</Hint>
        )}
        {[...months].map(([month, dates]) => (
          <Card key={month}>
            <H>
              {Number(month.slice(0, 4))}년 {Number(month.slice(5))}월
            </H>
            {dates.map((d, i) => {
              const shots = photosByDay.get(d.day) ?? [];
              const expanded = open === d.id;
              return (
                <View key={d.id} style={[{ gap: 8 }, i > 0 && map.rule]}>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityState={{ expanded }}
                    onPress={() => setOpen(expanded ? null : d.id)}
                    style={map.entry}
                  >
                    <View style={{ flex: 1, gap: 2 }}>
                      <Text
                        numberOfLines={expanded ? undefined : 1}
                        style={styles.bold}
                      >
                        {d.first}
                      </Text>
                      <Hint>
                        {Number(d.day.slice(8))}일
                        {d.area ? ", " + areaName(d.area) : ""}
                        {shots.length ? `, 사진 ${shots.length}장` : ""}
                      </Hint>
                    </View>
                    <SymbolView
                      name={{
                        ios: expanded ? "chevron.up" : "chevron.down",
                        android: expanded ? "expand_less" : "expand_more",
                      }}
                      size={14}
                      tintColor={color.muted}
                      accessibilityElementsHidden
                      importantForAccessibility="no"
                    />
                  </Pressable>
                  {expanded && (
                    <>
                      {!!d.second && (
                        <Text style={styles.text}>{d.second}</Text>
                      )}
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
                              accessibilityLabel={
                                memberName(data, p.author) + "의 사진"
                              }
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
                    </>
                  )}
                </View>
              );
            })}
          </Card>
        ))}
      </View>
      {photo && <PhotoDetail photo={photo} close={() => setPhoto(null)} />}
      {editing && <EditDate item={editing} close={() => setEditing(null)} />}
    </Screen>
  );
}

// More dates in a province, deeper green.
function shade(count: number) {
  const fill =
    count >= 4 ? color.greenDeep : count >= 2 ? color.green : color.greenLight;
  return { backgroundColor: fill, borderColor: fill };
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
    flexBasis: "15%",
    flexGrow: 1,
    minHeight: 44,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: radius.control,
    borderWidth: 1,
    borderColor: color.line,
    backgroundColor: color.paper,
  },
  legend: { flexDirection: "row", gap: 14 },
  legendItem: { flexDirection: "row", alignItems: "center", gap: 5 },
  swatch: { width: 12, height: 12, borderRadius: 3, borderWidth: 1 },
  // Drawn on top of the chip, so choosing one never moves the others.
  ring: {
    position: "absolute",
    top: -1,
    left: -1,
    right: -1,
    bottom: -1,
    borderWidth: 2,
    borderColor: color.ink,
    borderRadius: radius.control + 1,
  },
  detail: { gap: 2, minHeight: 48 },
  provinceText: { fontSize: 15, fontWeight: "600", color: color.muted },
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
  entry: {
    minHeight: 52,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  rule: { borderTopWidth: 1, borderTopColor: color.line, paddingTop: 8 },
});
