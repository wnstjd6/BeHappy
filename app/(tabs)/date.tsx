import React, { useState } from "react";
import {
  Alert,
  Linking,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { router } from "expo-router";
import { SymbolView } from "expo-symbols";
import { keyForWrite, request as api, useRoom } from "../../src/data";
import { locate, nearestArea, type Spot } from "../../src/nearby";
import { Conversation } from "../../src/conversation";
import { MealPicker } from "../../src/meal-picker";
import {
  Button,
  Card,
  Entry,
  H,
  Hint,
  Screen,
  Sheet,
  Title,
  color,
  radius,
  styles,
  useSubmit,
} from "../../src/ui";
import courses from "../../src/courses.json";
import { PlanStatus, useSendPlan } from "../../src/plan";
import { datePins } from "../../src/date-pins";
import MapView, { Marker } from "react-native-maps";

const areas = [...new Set(courses.map((c) => c.area))];
const NEAR = "내 주변";
type Nearby = {
  first: string;
  second: string;
  places: { name: string; kind: string; distance: number; url: string }[];
};
// About 70m a minute on foot, rounded up so 30m still reads "1분".
const walk = (m: number) =>
  m < 1000
    ? `걸어서 ${Math.max(1, Math.ceil(m / 70))}분`
    : `${(m / 1000).toFixed(1)}km`;
export default function Dates() {
  const { data, write, token } = useRoom(),
    { busy, run } = useSubmit(),
    send = useSendPlan();
  const [cursor, setCursor] = useState(() =>
      Math.floor(Math.random() * courses.length),
    ),
    [area, setArea] = useState<string | null>(null),
    [edit, setEdit] = useState(false),
    [first, setFirst] = useState(""),
    [second, setSecond] = useState(""),
    [request, setRequest] = useState(""),
    [spot, setSpot] = useState<Spot | null>(null),
    [nearby, setNearby] = useState<Nearby | null>(null);
  // Real places around us from the server; falls back to the closest known area.
  async function findNearby(here: Spot | null) {
    const at = here ?? (await locate());
    if (!at) {
      Alert.alert("위치 권한이 없어요.", "동네를 직접 골라 주세요.");
      return;
    }
    setSpot(at);
    try {
      setNearby(
        (await api(`/nearby?lat=${at.lat}&lng=${at.lng}`, token)) as Nearby,
      );
      setArea(NEAR);
    } catch (error) {
      const fallback = nearestArea(at);
      setArea(fallback);
      setCursor(Math.floor(Math.random() * courses.length));
      Alert.alert(
        `가까운 ${fallback} 코스를 보여 드릴게요.`,
        error instanceof Error ? error.message : undefined,
      );
    }
  }
  if (!data) return null;
  const { pins, region } = datePins(data);
  const upcoming = data.itineraries.filter((i) => i.day >= data.today);
  const saved = data.photos.filter((p) => p.saved && p.place),
    near = area === NEAR ? nearby : null,
    list = area && !near ? courses.filter((c) => c.area === area) : courses,
    course = near ? { area: NEAR, ...near } : list[cursor % list.length],
    fromSaved = !area && saved.length > 0;
  const place = fromSaved ? saved[cursor % saved.length].place : course.first;
  return (
    <Screen>
      <Title>일단 만나</Title>
      <PlanStatus />
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={{ gap: 8 }}
      >
        <Pressable
          accessibilityRole="radio"
          accessibilityState={{ checked: area === NEAR, busy }}
          disabled={busy}
          onPress={() => void run(() => findNearby(null))}
          style={[chip.base, chip.near, area === NEAR && chip.on]}
        >
          <SymbolView
            name={{ ios: "location.fill", android: "near_me" }}
            size={14}
            tintColor={area === NEAR ? color.paper : color.green}
          />
          <Text style={[styles.bold, area === NEAR && { color: color.paper }]}>
            {NEAR}
          </Text>
        </Pressable>
        {[null, ...areas].map((a) => (
          <Pressable
            key={a ?? "all"}
            accessibilityRole="radio"
            accessibilityState={{ checked: area === a }}
            onPress={() => {
              setArea(a);
              setCursor(Math.floor(Math.random() * courses.length));
            }}
            style={[chip.base, area === a && chip.on]}
          >
            <Text style={[styles.bold, area === a && { color: color.paper }]}>
              {a ?? "전체"}
            </Text>
          </Pressable>
        ))}
      </ScrollView>
      <Card>
        <View style={styles.row}>
          <H>{fromSaved ? "찜한 곳에서 시작" : course.area + " 코스"}</H>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="다른 코스 보기"
            disabled={busy}
            onPress={() => {
              if (near) return void run(() => findNearby(spot));
              const length = fromSaved ? saved.length : list.length;
              setCursor(
                // Any other course at random, never the one on screen.
                length > 1
                  ? (cursor % length) +
                      1 +
                      Math.floor(Math.random() * (length - 1))
                  : cursor,
              );
            }}
            style={chip.icon}
          >
            <SymbolView
              name={{ ios: "shuffle", android: "shuffle" }}
              size={18}
              tintColor={color.ink}
            />
          </Pressable>
        </View>
        {near?.places?.length
          ? near.places.map((p, n) => (
              <Pressable
                key={p.url}
                accessibilityRole="link"
                accessibilityLabel={`${p.kind} ${p.name}, ${walk(p.distance)}, 카카오맵에서 보기`}
                onPress={() =>
                  void Linking.openURL(p.url.replace(/^http:/, "https:"))
                }
                style={[chip.step, { minHeight: 44 }]}
              >
                <Text style={chip.number}>{n + 1}</Text>
                <View style={{ flex: 1, gap: 2 }}>
                  <Text style={styles.bold}>{p.name}</Text>
                  <Text style={styles.hint}>
                    {p.kind}, {walk(p.distance)}
                  </Text>
                </View>
                <SymbolView
                  name={{ ios: "chevron.right", android: "chevron_right" }}
                  size={14}
                  tintColor={color.muted}
                />
              </Pressable>
            ))
          : [place, course.second].map((step, n) => (
              <View key={n} style={chip.step}>
                <Text style={chip.number}>{n + 1}</Text>
                <Text style={[styles.text, { flex: 1 }]}>{step}</Text>
              </View>
            ))}
        <Button
          title="이 코스로 오늘 볼래?"
          disabled={busy}
          onPress={() =>
            void run(async () => {
              await send({
                area: fromSaved || near ? "" : course.area,
                first: place,
                second: course.second,
              });
            })
          }
        />
        <Pressable
          accessibilityRole="button"
          onPress={() => {
            setFirst(place);
            setSecond(course.second);
            setRequest(keyForWrite());
            setEdit(true);
          }}
          style={chip.link}
        >
          <Text style={[styles.bold, { color: color.green }]}>
            바로 기록하기
          </Text>
        </Pressable>
      </Card>
      <Card>
        <H>함께 짜는 코스</H>
        {upcoming.length ? (
          upcoming.map((i) => (
            <Pressable
              key={i.id}
              accessibilityRole="button"
              accessibilityLabel={i.day + " " + i.title + " 코스 보기"}
              onPress={() =>
                router.push({ pathname: "/itinerary", params: { id: i.id } })
              }
              style={{ minHeight: 44, justifyContent: "center", gap: 2 }}
            >
              <Text style={styles.bold}>{i.title}</Text>
              <Text style={styles.text}>
                {i.day}, {i.stops.length}곳
              </Text>
            </Pressable>
          ))
        ) : (
          <Hint>
            계획하고 싶은 날엔 시간과 장소를 미리 짜 두고 둘이 같이 봐요.
          </Hint>
        )}
        <Button
          secondary
          title="코스 짜기"
          onPress={() => router.push("/itinerary")}
        />
      </Card>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`우리 데이트 지도, 다녀온 동네 ${pins.length}곳`}
        onPress={() => router.push("/date-map")}
      >
        <Card>
          <View style={styles.row}>
            <H>우리 데이트 지도</H>
            <SymbolView
              name={{ ios: "chevron.right", android: "chevron_right" }}
              size={16}
              tintColor={color.muted}
            />
          </View>
          <View pointerEvents="none" style={chip.preview}>
            <MapView
              style={{ flex: 1 }}
              region={region}
              mapType="mutedStandard"
              showsPointsOfInterests={false}
              scrollEnabled={false}
              zoomEnabled={false}
              rotateEnabled={false}
              pitchEnabled={false}
            >
              {pins.map((p) => (
                <Marker
                  key={p.area}
                  coordinate={{ latitude: p.lat, longitude: p.lng }}
                >
                  <View style={chip.pea}>
                    <Text style={chip.peaText}>{p.count}</Text>
                  </View>
                </Marker>
              ))}
            </MapView>
          </View>
          <Text style={styles.text}>
            {pins.length
              ? `다녀온 동네 ${pins.length}곳, 데이트 ${data.dates.length}번`
              : "다녀온 데이트를 기록하면 동네마다 완두콩이 놓여요."}
          </Text>
        </Card>
      </Pressable>
      <MealPicker />
      <Conversation
        first={data.members.find((m) => m.id === data.me)?.name}
        second={data.members.find((m) => m.id !== data.me)?.name}
      />
      {edit && (
        <Sheet
          title="데이트 기록"
          onClose={() => {
            if (!busy) setEdit(false);
          }}
        >
          <Hint>실제로 방문한 장소 이름으로 바꿔 저장할 수 있어요.</Hint>
          <Entry
            accessibilityLabel="첫 장소"
            value={first}
            onChangeText={setFirst}
            maxLength={80}
          />
          <Entry
            accessibilityLabel="다음 장소"
            value={second}
            onChangeText={setSecond}
            maxLength={80}
          />
          <Button
            title="오늘 기록에 저장"
            disabled={busy || !first.trim()}
            onPress={() =>
              void run(async () => {
                await write("/dates", {
                  first,
                  second,
                  request,
                  area: fromSaved || near ? "" : course.area,
                });
                setEdit(false);
                router.navigate({
                  pathname: "/calendar",
                  params: { day: data.today },
                });
              })
            }
          />
        </Sheet>
      )}
    </Screen>
  );
}

const chip = StyleSheet.create({
  base: {
    minHeight: 44,
    paddingHorizontal: 14,
    justifyContent: "center",
    borderRadius: radius.control,
    borderWidth: 1,
    borderColor: color.line,
    backgroundColor: color.paper,
  },
  on: { backgroundColor: color.green, borderColor: color.green },
  near: { flexDirection: "row", alignItems: "center", gap: 4 },
  icon: {
    width: 44,
    height: 44,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: radius.control,
    borderWidth: 1,
    borderColor: color.line,
  },
  step: { flexDirection: "row", alignItems: "center", gap: 12 },
  number: {
    width: 26,
    height: 26,
    borderRadius: 13,
    borderWidth: 1.5,
    borderColor: color.green,
    color: color.green,
    fontWeight: "700",
    textAlign: "center",
    lineHeight: 23,
  },
  link: { minHeight: 44, alignItems: "center", justifyContent: "center" },
  preview: {
    height: 150,
    borderRadius: radius.control,
    overflow: "hidden",
    borderWidth: 1,
    borderColor: color.line,
  },
  pea: {
    minWidth: 24,
    height: 24,
    borderRadius: 12,
    paddingHorizontal: 4,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: color.paper,
    borderWidth: 2,
    borderColor: color.green,
  },
  peaText: { fontSize: 12, fontWeight: "700", color: color.green },
});
