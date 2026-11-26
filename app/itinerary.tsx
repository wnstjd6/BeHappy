import React, { useState } from "react";
import { Alert, Linking, Pressable, View } from "react-native";
import { Text } from "../src/typography";
import { router, useLocalSearchParams } from "expo-router";
import { SymbolView } from "expo-symbols";
import {
  keyForWrite,
  memberName,
  request as api,
  useRoom,
  type Itinerary,
  type Stop,
} from "../src/data";
import {
  Button,
  Card,
  Disclosure,
  Entry,
  H,
  Hint,
  Screen,
  color,
  radius,
  styles,
  useSubmit,
} from "../src/ui";
import courses from "../src/courses.json";
import { lookupRegions, type Region } from "../src/nearby";
import areaCenters from "../src/areas.json";
import { Who } from "../src/day-log";
import { Steps } from "../src/steps";

const centers: Record<string, number[]> = areaCenters;
type Found = {
  name: string;
  kind: string;
  address: string;
  url: string;
  lat: number;
  lng: number;
};

const areas = [...new Set(courses.map((c) => c.area))];
const blank: Stop = { time: "", place: "", note: "" };

function later(time: string) {
  if (!/^\d{2}:\d{2}$/.test(time)) return "";
  const h = Math.min(Number(time.slice(0, 2)) + 2, 23);
  return String(h).padStart(2, "0") + time.slice(2);
}

function Chip({
  label,
  on,
  onPress,
}: {
  label: string;
  on: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityState={{ checked: on }}
      onPress={onPress}
      style={{
        minHeight: 44,
        paddingHorizontal: 14,
        justifyContent: "center",
        borderRadius: radius.control,
        borderWidth: 1,
        borderColor: on ? color.green : color.line,
        backgroundColor: on ? color.green : color.paper,
      }}
    >
      <Text style={[styles.bold, on && { color: color.paper }]}>{label}</Text>
    </Pressable>
  );
}

export default function ItineraryScreen() {
  const { data, write, token } = useRoom();
  const [query, setQuery] = useState(""),
    [hits, setHits] = useState<Found[] | null>(null);
  const { id } = useLocalSearchParams<{ id?: string }>();
  const found = data?.itineraries.find((i) => i.id === id) ?? null;
  const [base, setBase] = useState<Itinerary | null>(found);
  const [title, setTitle] = useState(found?.title ?? "");
  const [day, setDay] = useState(found?.day ?? data?.today ?? "");
  const [area, setArea] = useState(found?.area ?? "");
  // Centre of an area found by search; the built-in areas have their own.
  const [picked, setPicked] = useState<number[] | null>(null),
    [regionQuery, setRegionQuery] = useState(""),
    [regions, setRegions] = useState<Region[] | null>(null);
  const [stops, setStops] = useState<Stop[]>(
    found?.stops ?? [{ ...blank, time: "13:00" }],
  );
  const [request] = useState(keyForWrite);
  const [allAreas, setAllAreas] = useState(false);
  const { busy, run } = useSubmit();
  if (!data) return null;
  const current = base
    ? data.itineraries.find((i) => i.id === base.id)
    : undefined;
  const stale = !!base && base.revision !== current?.revision;
  const ideas = courses
    .filter((c) => c.area === area)
    .flatMap((c) => [c.first, c.second])
    .filter((place) => !stops.some((s) => s.place === place));
  function load(i: Itinerary) {
    setBase(i);
    setTitle(i.title);
    setDay(i.day);
    setArea(i.area);
    setStops(i.stops);
  }
  function add(place = "", note = "") {
    const last = stops[stops.length - 1];
    const empty = stops.findIndex((s) => !s.place.trim());
    if (place && empty >= 0)
      return setStops(
        stops.map((s, i) =>
          i === empty ? { ...s, place, note: s.note || note } : s,
        ),
      );
    setStops([
      ...stops,
      { ...blank, place, note, time: later(last?.time ?? "") },
    ]);
  }
  async function findRegion() {
    setRegions(await lookupRegions(regionQuery, token));
  }
  async function search() {
    // Nearest first around the chosen area; anywhere when no area is picked.
    const [lat, lng] = picked ?? centers[area] ?? [];
    const params = new URLSearchParams({ query });
    if (lat !== undefined) {
      params.set("lat", String(lat));
      params.set("lng", String(lng));
    }
    setHits((await api("/places?" + params, token)) as Found[]);
  }
  const change = (i: number, key: keyof Stop, value: string) =>
    setStops(stops.map((s, n) => (n === i ? { ...s, [key]: value } : s)));
  const filled = stops.filter((s) => s.place.trim());
  async function save() {
    const body = { title, day, area, stops: filled };
    if (base)
      await write(
        "/itineraries/" + base.id,
        { ...body, revision: base.revision },
        "PUT",
      );
    else await write("/itineraries", { ...body, request });
    router.back();
  }
  function remove() {
    if (!base) return;
    Alert.alert(
      "‘" + base.title + "’ 코스를 지울까요?",
      "두 사람 모두에게서 지워져요.",
      [
        { text: "취소", style: "cancel" },
        {
          text: "지우기",
          style: "destructive",
          onPress: () =>
            void run(async () => {
              await write(
                "/itineraries/" + base.id,
                { revision: base.revision },
                "DELETE",
              );
              router.back();
            }),
        },
      ],
    );
  }
  return (
    <Screen>
      {base && (
        <Hint>
          {base.author === data.me
            ? "내가 처음 짠 코스예요."
            : memberName(data, base.author) + "님이 처음 짠 코스예요."}{" "}
          둘 다 고칠 수 있어요.
        </Hint>
      )}
      {stale && (
        <Card>
          <Text style={styles.text}>
            {current
              ? "상대가 이 코스를 고쳤어요. 최신 코스를 불러와 이어서 고쳐 주세요."
              : "이 코스는 지워졌어요."}
          </Text>
          {current && (
            <Button
              secondary
              title="최신 코스 불러오기"
              onPress={() => load(current)}
            />
          )}
        </Card>
      )}
      <Card>
        <H>언제, 어디서</H>
        <Entry
          label="코스 이름"
          accessibilityLabel="코스 이름"
          placeholder="예시 · 잠실에서 하루"
          maxLength={40}
          value={title}
          onChangeText={setTitle}
        />
        <Entry
          label="날짜"
          accessibilityLabel="데이트 날짜"
          placeholder="2026-11-28"
          keyboardType="numbers-and-punctuation"
          maxLength={10}
          value={day}
          onChangeText={setDay}
        />
        {/* Tight on its chips, like the labelled fields above. */}
        <Text style={[styles.bold, { marginBottom: -10 }]}>지역</Text>
        {/* Wrapped, not scrolled sideways, so every choice is in view. */}
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
          {(allAreas
            ? areas
            : [
                ...areas.slice(0, 8),
                ...(areas.indexOf(area) >= 8 ? [area] : []),
              ]
          ).map((a) => (
            <Chip
              key={a}
              label={a}
              on={area === a}
              onPress={() => {
                setArea(area === a ? "" : a);
                setPicked(null);
              }}
            />
          ))}
        </View>
        {/* A text link with a chevron, so it never reads as one of the areas. */}
        <Disclosure
          label={
            allAreas ? "지역 접기" : `다른 지역 ${areas.length - 8}곳 더 보기`
          }
          expanded={allAreas}
          onPress={() => setAllAreas(!allAreas)}
        />
        <View style={[styles.row, { gap: 8 }]}>
          <View style={{ flex: 1 }}>
            <Entry
              accessibilityLabel="지역 검색어"
              placeholder="다른 동네 찾기 (예: 망원동, 해운대)"
              maxLength={30}
              returnKeyType="search"
              value={regionQuery}
              onChangeText={setRegionQuery}
              onSubmitEditing={() => regionQuery.trim() && void run(findRegion)}
            />
          </View>
          <Button
            secondary
            title="찾기"
            disabled={busy || !regionQuery.trim()}
            onPress={() => void run(findRegion)}
          />
        </View>
        {regions && !regions.length && (
          <Hint>
            그런 동네를 찾지 못했어요. 동 이름이나 역 이름으로 찾아보세요.
          </Hint>
        )}
        {regions?.map((r) => (
          <Pressable
            key={r.address}
            accessibilityRole="button"
            accessibilityLabel={r.address + " 고르기"}
            onPress={() => {
              setArea(r.name);
              setPicked([r.lat, r.lng]);
              setRegions(null);
              setRegionQuery("");
            }}
            style={{ minHeight: 44, justifyContent: "center" }}
          >
            <Text style={styles.bold}>{r.name}</Text>
            <Text style={styles.hint}>{r.address}</Text>
          </Pressable>
        ))}
        {!!area && !areas.includes(area) && (
          <Chip
            label={area}
            on
            onPress={() => {
              setArea("");
              setPicked(null);
            }}
          />
        )}
      </Card>
      <Card>
        <H>코스</H>
        <Steps>
          {stops.map((stop, i) => (
            <View key={i} style={{ gap: 6 }}>
              <View style={[styles.row, { gap: 6 }]}>
                <View style={{ width: 84 }}>
                  <Entry
                    accessibilityLabel={i + 1 + "번째 시간"}
                    placeholder="14:30"
                    keyboardType="numbers-and-punctuation"
                    maxLength={5}
                    value={stop.time}
                    onChangeText={(v) => change(i, "time", v)}
                  />
                </View>
                <View style={{ flex: 1 }}>
                  <Entry
                    accessibilityLabel={i + 1 + "번째 장소"}
                    placeholder="장소, 할 일"
                    maxLength={80}
                    value={stop.place}
                    onChangeText={(v) => change(i, "place", v)}
                  />
                </View>
                {stops.length > 1 && (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={i + 1 + "번째 장소 빼기"}
                    onPress={() => setStops(stops.filter((_, n) => n !== i))}
                    style={{
                      width: 36,
                      minHeight: 44,
                      alignItems: "center",
                      justifyContent: "center",
                    }}
                  >
                    <SymbolView
                      name={{ ios: "minus.circle", android: "remove_circle" }}
                      size={22}
                      tintColor={color.muted}
                    />
                  </Pressable>
                )}
              </View>
              <Entry
                accessibilityLabel={i + 1 + "번째 메모"}
                placeholder="메모 (예약, 준비물)"
                maxLength={120}
                value={stop.note}
                onChangeText={(v) => change(i, "note", v)}
              />
            </View>
          ))}
        </Steps>
        {stops.length < 10 && (
          <Button secondary title="장소 하나 더" onPress={() => add()} />
        )}
      </Card>
      {stops.length < 10 && (
        <Card>
          <H>장소 넣기</H>
          <View style={[styles.row, { gap: 8 }]}>
            <View style={{ flex: 1 }}>
              <Entry
                accessibilityLabel="장소 검색어"
                placeholder={(area ? area + " " : "") + "파스타, 방탈출, 전시"}
                maxLength={50}
                returnKeyType="search"
                value={query}
                onChangeText={setQuery}
                onSubmitEditing={() => query.trim() && void run(search)}
              />
            </View>
            <Button
              secondary
              title="검색"
              disabled={busy || !query.trim()}
              onPress={() => void run(search)}
            />
          </View>
          {hits && !hits.length && (
            <Hint>찾는 곳이 없어요. 가게 이름이나 동네를 넣어 보세요.</Hint>
          )}
          {hits?.map((f) => (
            <View key={f.url} style={[styles.row, { gap: 4 }]}>
              <Pressable
                accessibilityRole="link"
                accessibilityLabel={f.name + " 자세히 보기, 카카오맵"}
                onPress={() =>
                  void Linking.openURL(f.url.replace(/^http:/, "https:"))
                }
                style={{
                  flex: 1,
                  minHeight: 52,
                  justifyContent: "center",
                  gap: 2,
                }}
              >
                <Text style={styles.bold}>{f.name}</Text>
                <Text style={styles.hint} numberOfLines={1}>
                  {f.kind}, {f.address}
                </Text>
              </Pressable>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={f.name + " 코스에 넣기"}
                onPress={() => {
                  add(f.name, f.address);
                  setHits(hits.filter((x) => x.url !== f.url));
                }}
                style={{
                  width: 44,
                  height: 44,
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                <SymbolView
                  name={{ ios: "plus.circle", android: "add_circle" }}
                  size={24}
                  tintColor={color.green}
                />
              </Pressable>
            </View>
          ))}
          {!!area && ideas.length > 0 && (
            <>
              <Text style={[styles.bold, { marginTop: 6 }]}>{area} 추천</Text>
              <Hint>누르면 빈 칸이나 다음 순서에 들어가요.</Hint>
              {ideas.slice(0, 5).map((place) => (
                <Pressable
                  key={place}
                  accessibilityRole="button"
                  accessibilityLabel={place + " 넣기"}
                  onPress={() => add(place)}
                  style={{ minHeight: 44, justifyContent: "center" }}
                >
                  <Text style={styles.text}>+ {place}</Text>
                </Pressable>
              ))}
            </>
          )}
        </Card>
      )}
      <Button
        title={base ? "고친 코스 저장" : "코스 저장하고 공유하기"}
        disabled={
          busy ||
          stale ||
          !title.trim() ||
          !filled.length ||
          !/^\d{4}-\d{2}-\d{2}$/.test(day)
        }
        onPress={() => void run(save)}
      />
      {!!current?.log.length && (
        <Card>
          <H>고친 기록</H>
          {current.log.map((l) => (
            <View
              key={l.at + l.author}
              style={[styles.row, { alignItems: "flex-start", gap: 10 }]}
            >
              <Who id={l.author} />
              <View style={{ flex: 1, gap: 2 }}>
                <Text style={styles.text}>{l.note}</Text>
                <Hint>
                  {new Date(l.at).toLocaleString("ko-KR", {
                    timeZone: data.zone,
                    month: "long",
                    day: "numeric",
                    hour: "numeric",
                    minute: "2-digit",
                  })}
                </Hint>
              </View>
            </View>
          ))}
        </Card>
      )}
      {base && (
        <Button
          secondary
          title="이 코스 지우기"
          disabled={busy || stale}
          onPress={remove}
        />
      )}
    </Screen>
  );
}
