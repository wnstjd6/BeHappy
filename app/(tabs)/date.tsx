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
  hand,
  radius,
  styles,
  useSubmit,
} from "../../src/ui";
import courses from "../../src/courses.json";
import { PlanStatus, useSendPlan } from "../../src/plan";
import { datePins } from "../../src/date-pins";
import { Steps } from "../../src/steps";
import { Flip } from "../../src/flip";
import MapView, { Marker } from "react-native-maps";

const areas = [...new Set(courses.map((c) => c.area))];
const NEAR = "내 주변";
const MID = "둘의 중간";
const icons = {
  산책: { ios: "figure.walk", android: "directions_walk" },
  식사: { ios: "fork.knife", android: "restaurant" },
  카페: { ios: "cup.and.saucer.fill", android: "local_cafe" },
} as const;
type StopKind = keyof typeof icons;
// Ready-made courses are free text, so guess the kind of stop from its words.
function guessKind(step: string): StopKind {
  if (/카페|커피|디저트|빵|케이크/.test(step)) return "카페";
  if (/산책|걷|공원|한 바퀴/.test(step)) return "산책";
  if (/먹|밥|식사|저녁|점심|맛집|술|국수|라멘|파스타|고기|횟집/.test(step))
    return "식사";
  return "산책";
}
function StopIcon({ kind }: { kind: string }) {
  const key: StopKind =
    kind === "맛집"
      ? "식사"
      : kind === "카페"
        ? "카페"
        : kind in icons
          ? (kind as StopKind)
          : "산책";
  return (
    <View accessibilityLabel={key} style={tk.icon}>
      <SymbolView name={icons[key]} size={15} tintColor={color.green} />
    </View>
  );
}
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
  // Shares my spot; once both have shared, the course comes from the midpoint.
  async function meetHalfway() {
    const here = await locate();
    if (!here) {
      Alert.alert(
        "위치 권한이 없어요.",
        "중간 지점을 찾으려면 위치가 필요해요.",
      );
      return;
    }
    const { mid } = (await write("/meet", here, "PUT")) as { mid: Spot | null };
    if (mid) return findNearby(mid, MID);
    Alert.alert(
      `${partner}님에게 알렸어요.`,
      `${partner}님도 '${MID}'을 누르면 둘의 중간에서 만날 곳을 찾아 드려요.`,
    );
  }
  async function findNearby(here: Spot | null, label = NEAR) {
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
      setArea(label);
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
    near = area === NEAR || area === MID ? nearby : null,
    partner = data.members.find((m) => m.id !== data.me)?.name ?? "상대",
    list = area && !near ? courses.filter((c) => c.area === area) : courses,
    course = near ? { area: area!, ...near } : list[cursor % list.length],
    fromSaved = !area && saved.length > 0;
  const place = fromSaved ? saved[cursor % saved.length].place : course.first;
  return (
    <Screen>
      <Title>일단 만나</Title>
      <PlanStatus />
      {data.meet.partnerAsked && area !== MID && (
        <Hint>
          {partner}님이 지금 만나재요. 아래 '{MID}'을 누르면 둘의 중간에서 만날
          곳을 찾아요.
        </Hint>
      )}
      <View style={[styles.card, tk.ticket]}>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={{ gap: 6, paddingHorizontal: 16 }}
          style={{ marginHorizontal: -16 }}
        >
          <Pressable
            accessibilityRole="radio"
            accessibilityState={{ checked: area === NEAR, busy }}
            disabled={busy}
            onPress={() => void run(() => findNearby(null))}
            style={[chip.tab, chip.near, area === NEAR && chip.on]}
          >
            <SymbolView
              name={{ ios: "location.fill", android: "near_me" }}
              size={14}
              tintColor={area === NEAR ? color.paper : color.green}
            />
            <Text
              style={[styles.bold, area === NEAR && { color: color.paper }]}
            >
              {NEAR}
            </Text>
          </Pressable>
          <Pressable
            accessibilityRole="radio"
            accessibilityState={{ checked: area === MID, busy }}
            disabled={busy}
            onPress={() => void run(meetHalfway)}
            style={[chip.tab, chip.near, area === MID && chip.on]}
          >
            <SymbolView
              name={{ ios: "person.2.fill", android: "group" }}
              size={14}
              tintColor={area === MID ? color.paper : color.green}
            />
            <Text style={[styles.bold, area === MID && { color: color.paper }]}>
              {MID}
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
              style={[chip.tab, area === a && chip.on]}
            >
              <Text style={[styles.bold, area === a && { color: color.paper }]}>
                {a ?? "전체"}
              </Text>
            </Pressable>
          ))}
        </ScrollView>
        <View style={tk.perforation}>
          <View style={[tk.notch, { left: -27 }]} />
          <View style={tk.tear}>
            {Array.from({ length: 40 }, (_, i) => (
              <View key={i} style={tk.dash} />
            ))}
          </View>
          <View style={[tk.notch, { right: -27 }]} />
        </View>
        <Flip
          id={near ? near.first : place + course.second}
          style={{ gap: 12 }}
        >
          <Text style={tk.area}>{fromSaved ? "찜한 곳에서" : course.area}</Text>
          <Steps>
            {near?.places?.length
              ? near.places.map((p) => (
                  <Pressable
                    key={p.url}
                    accessibilityRole="link"
                    accessibilityLabel={`${p.kind} ${p.name}, ${walk(p.distance)}, 카카오맵에서 보기`}
                    onPress={() =>
                      void Linking.openURL(p.url.replace(/^http:/, "https:"))
                    }
                    style={tk.stop}
                  >
                    <StopIcon kind={p.kind} />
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
              : [place, course.second].map((step) => (
                  <View key={step} style={tk.stop}>
                    <StopIcon kind={guessKind(step)} />
                    <Text style={[styles.text, { flex: 1, paddingTop: 3 }]}>
                      {step}
                    </Text>
                  </View>
                ))}
          </Steps>
        </Flip>
        {/* Browse on the left, send on the right: easy to tell apart by thumb. */}
        <View style={[styles.row, { gap: 8 }]}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="다른 코스 보기"
            disabled={busy}
            onPress={() => {
              if (near) return void run(() => findNearby(spot, area!));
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
            style={tk.other}
          >
            <SymbolView
              name={{ ios: "shuffle", android: "shuffle" }}
              size={17}
              tintColor={color.ink}
            />
            <Text style={styles.bold}>다른 코스</Text>
          </Pressable>
          <View style={{ flex: 1.5 }}>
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
          </View>
        </View>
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
            다녀왔으면 바로 기록하기
          </Text>
        </Pressable>
      </View>
      <MealPicker />
      <View style={[styles.card, tk.note]}>
        <View style={tk.rings}>
          {Array.from({ length: 9 }, (_, i) => (
            <View key={i} style={tk.ring} />
          ))}
        </View>
        <View style={[styles.row, { justifyContent: "flex-start", gap: 8 }]}>
          <SymbolView
            name={{ ios: "pencil.line", android: "edit" }}
            size={20}
            tintColor={color.green}
          />
          <H>함께 짜는 코스</H>
        </View>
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
      </View>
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
              : "다녀온 데이트를 기록하면 동네마다 표시가 생겨요."}
          </Text>
        </Card>
      </Pressable>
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

const tk = StyleSheet.create({
  // A date ticket: area tabs on top, a torn edge, then the stops.
  ticket: { gap: 12, overflow: "visible" },
  stop: { flexDirection: "row", alignItems: "flex-start", gap: 10 },
  // A small planner notebook: cream page with binder holes along the top.
  note: { backgroundColor: color.cream, paddingTop: 22 },
  rings: {
    position: "absolute",
    top: 8,
    left: 20,
    right: 20,
    flexDirection: "row",
    justifyContent: "space-between",
  },
  ring: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: color.canvas,
    borderWidth: 1,
    borderColor: color.line,
  },
  perforation: { height: 12, justifyContent: "center" },
  notch: {
    position: "absolute",
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: color.canvas,
    borderWidth: 1,
    borderColor: color.line,
  },
  tear: { flexDirection: "row", gap: 4, overflow: "hidden" },
  dash: { width: 6, height: 1.5, backgroundColor: color.line },
  area: {
    fontFamily: hand,
    fontSize: 26,
    color: color.green,
    alignSelf: "flex-start",
    paddingTop: 4,
  },
  icon: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: color.mint,
    alignItems: "center",
    justifyContent: "center",
  },
  other: {
    flex: 1,
    minHeight: 52,
    flexDirection: "row",
    gap: 6,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: radius.control,
    borderWidth: 1,
    borderColor: color.line,
    backgroundColor: color.paper,
  },
});

const chip = StyleSheet.create({
  tab: {
    minHeight: 44,
    paddingHorizontal: 12,
    justifyContent: "center",
    borderRadius: radius.control,
    backgroundColor: color.faint,
  },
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
