import { shareStop } from "../src/share-stop";
import { useItineraryStream } from "../src/itinerary-stream";
import React, { useEffect, useRef, useState } from "react";
import { Alert, Linking, Pressable, StyleSheet, View } from "react-native";
import { Text } from "../src/typography";
import { router, useLocalSearchParams } from "expo-router";
import { SymbolView } from "expo-symbols";
import {
  asDate,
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
  hand,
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
  phone: string;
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
  const [draftId, setDraftId] = useState<string>(),
    [draftError, setDraftError] = useState(""),
    [retry, setRetry] = useState(0);
  useEffect(() => {
    let active = true;
    if (!id && token)
      void api("/itineraries/draft", token)
        .then((r) => {
          if (active) {
            setDraftId(r.id);
            setDraftError("");
          }
        })
        .catch(() => {
          if (active) setDraftError("공동 초안을 열지 못했어요.");
        });
    return () => {
      active = false;
    };
  }, [id, token, retry]);
  const target = id ?? draftId;
  const { snapshot, viewers } = useItineraryStream(target, token);
  const polled = data?.itineraries.find((i) => i.id === target);
  let found = polled ?? null;
  if (
    snapshot?.course &&
    (!polled || snapshot.course.revision >= polled.revision)
  )
    found = snapshot.course;
  if (snapshot && !snapshot.course && !snapshot.draft) found = null;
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
  const [editing, setEditing] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [proposal, setProposal] = useState("");
  const [feedback, setFeedback] = useState("");
  const suggestion = useRef({ place: "", id: "" });
  const current = found;
  const isDirty =
    title !== (base?.title ?? "") ||
    day !== (base?.day ?? data?.today ?? "") ||
    area !== (base?.area ?? "") ||
    JSON.stringify(stops) !==
      JSON.stringify(base?.stops ?? [{ ...blank, time: "13:00" }]);
  const saving = useRef(false);
  useEffect(() => {
    if (
      !saving.current &&
      current &&
      !isDirty &&
      (!base || current.revision !== base.revision)
    )
      load(current);
  }, [current?.id, current?.revision, isDirty, base?.revision]);
  const stale =
    (!!base && base.revision !== current?.revision) ||
    (!base && !!current && isDirty);
  if (!data) return null;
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
  function move(index: number, offset: number) {
    setStops((old) => {
      const next = [...old];
      const to = index + offset;
      if (to < 0 || to >= next.length) return old;
      [next[index], next[to]] = [next[to], next[index]];
      return next;
    });
  }
  const filled = stops.filter((s) => s.place.trim());
  async function save() {
    const body = { title, day, area, stops: filled };
    if (!target) return;
    saving.current = true;
    try {
      if (base)
        await write(
          "/itineraries/" + base.id,
          { ...body, revision: base.revision },
          "PUT",
        );
      else await write("/itineraries", { ...body, request, draft: target });
      const updated = await api("/itineraries/" + target, token);
      if (updated.course) {
        load(updated.course);
        setEditing(false);
        setFeedback("일정을 저장했어요.");
      }
    } finally {
      saving.current = false;
    }
  }
  async function propose() {
    const place = proposal.trim();
    if (!data || !target || !place) return;
    if (suggestion.current.place !== place)
      suggestion.current = { place, id: keyForWrite() };
    const result = await shareStop(
      target,
      data.today,
      { place, time: "", note: "", suggestionId: suggestion.current.id },
      () => api("/itineraries/" + target, token),
      write,
    );
    setProposal("");
    suggestion.current = { place: "", id: "" };
    setFeedback(
      result === "already" ? "이미 코스에 있는 장소예요." : "코스에 보탰어요.",
    );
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
  const partner = data.members.find((m) => m.id !== data.me);
  const together = !!partner && viewers.includes(partner.id);
  const shownDay = current?.day ?? data.today;
  const past = shownDay < data.today;
  const deleted = !!snapshot && !snapshot.course && !snapshot.draft;
  const savedStops = current?.stops ?? [];
  return (
    <Screen>
      <View style={book.paper}>
        <View style={book.rings} accessible={false}>
          {Array.from({ length: 7 }, (_, i) => (
            <View key={i} style={book.ring} />
          ))}
        </View>
        <Text style={book.date}>
          {asDate(shownDay).toLocaleDateString("ko-KR", {
            month: "long",
            day: "numeric",
            weekday: "short",
          })}
          {current?.area ? " · " + current.area : ""}
        </Text>
        <H>{current?.title ?? "함께 짜는 코스"}</H>
        <View
          style={book.people}
          accessible
          accessibilityLabel={
            together ? partner.name + "님과 함께 보는 중" : "내가 연 코스 노트"
          }
        >
          <Who id={data.me} />
          {together && <Who id={partner.id} />}
          <Text style={[styles.hint, { flexShrink: 1 }]}>
            {together
              ? partner.name + "님과 함께 보는 중"
              : "내가 연 코스 노트"}
          </Text>
        </View>
        {savedStops.length > 0 && (
          <View style={book.timeline}>
            <Steps>
              {savedStops.map((stop, i) => (
                <View
                  key={stop.suggestionId ?? i}
                  style={[styles.row, { alignItems: "flex-start" }]}
                >
                  <View style={{ flex: 1, gap: 3 }}>
                    <Text style={styles.bold}>{stop.place}</Text>
                    {!!(stop.suggestedBy || stop.time) && (
                      <Text style={styles.hint}>
                        {[
                          stop.suggestedBy &&
                            (stop.suggestedBy === data.me
                              ? "내가 보탠 곳"
                              : memberName(data, stop.suggestedBy) +
                                "님이 보탠 곳"),
                          stop.time,
                        ]
                          .filter(Boolean)
                          .join(" · ")}
                      </Text>
                    )}
                    {!!stop.note && (
                      <Text style={styles.text}>{stop.note}</Text>
                    )}
                  </View>
                  <Pressable
                    accessibilityRole="link"
                    accessibilityLabel={stop.place + " 카카오맵에서 보기"}
                    onPress={() =>
                      void Linking.openURL(
                        "https://map.kakao.com/link/search/" +
                          encodeURIComponent(stop.place),
                      )
                    }
                    style={book.icon}
                  >
                    <SymbolView
                      name={{ ios: "map", android: "map" }}
                      size={20}
                      tintColor={color.green}
                    />
                  </Pressable>
                </View>
              ))}
            </Steps>
          </View>
        )}
        {!editing && !deleted && !past && savedStops.length < 10 && (
          <View style={book.proposal}>
            <Entry
              label={
                savedStops.length
                  ? "다음엔 어디 갈까요?"
                  : "첫 장소는 어디가 좋을까요?"
              }
              accessibilityLabel="코스에 보탤 장소"
              placeholder="가게, 동네, 함께 하고 싶은 일"
              maxLength={80}
              value={proposal}
              editable={!busy}
              onChangeText={(v) => {
                setProposal(v);
                setFeedback("");
              }}
              returnKeyType="done"
              onSubmitEditing={() => {
                if (target && proposal.trim()) void run(propose);
              }}
            />
            <Button
              title="코스에 보태기"
              disabled={busy || !target || !proposal.trim()}
              onPress={() => void run(propose)}
            />
          </View>
        )}
        {!!feedback && (
          <Text accessibilityLiveRegion="polite" style={styles.hint}>
            {feedback}
          </Text>
        )}
        {deleted && <Hint>이 코스는 지워졌어요.</Hint>}
      </View>
      {!!draftError && !target && (
        <Button
          secondary
          title="공동 초안 다시 열기"
          onPress={() => setRetry((r) => r + 1)}
        />
      )}
      {!deleted && (
        <Disclosure
          label={
            editing
              ? "일정 편집 접기"
              : isDirty
                ? "쓰던 일정 이어서 편집"
                : "코스 이름 · 날짜 · 동선 편집"
          }
          expanded={editing}
          onPress={() => {
            setEditing(!editing);
            setFeedback("");
          }}
        />
      )}
      {editing && (
        <>
          {stale && (
            <Card>
              <Text style={styles.text}>
                {current
                  ? "상대가 고쳤어요. 내 글은 그대로예요."
                  : "이 코스는 지워졌어요."}
              </Text>
              {current && (
                <Button
                  secondary
                  title="상대 코스 불러오기"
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
                    ...areas.slice(0, 9),
                    ...(areas.indexOf(area) >= 9 ? [area] : []),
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
                allAreas
                  ? "지역 접기"
                  : `다른 지역 ${areas.length - 9}곳 더 보기`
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
                  onSubmitEditing={() =>
                    regionQuery.trim() && void run(findRegion)
                  }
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
                  <Entry
                    accessibilityLabel={i + 1 + "번째 장소"}
                    placeholder="장소, 할 일"
                    maxLength={80}
                    value={stop.place}
                    onChangeText={(v) => change(i, "place", v)}
                  />
                  <Entry
                    accessibilityLabel={i + 1 + "번째 시간"}
                    placeholder="시간 (선택) 14:30"
                    keyboardType="numbers-and-punctuation"
                    maxLength={5}
                    value={stop.time}
                    onChangeText={(v) => change(i, "time", v)}
                  />
                  <Entry
                    accessibilityLabel={i + 1 + "번째 메모"}
                    placeholder="메모 (예약, 준비물)"
                    maxLength={120}
                    value={stop.note}
                    onChangeText={(v) => change(i, "note", v)}
                  />
                  {stops.length > 1 && (
                    <View style={book.actions}>
                      {i > 0 && (
                        <Pressable
                          accessibilityRole="button"
                          accessibilityLabel={i + 1 + "번째 장소 앞으로 옮기기"}
                          onPress={() => move(i, -1)}
                          style={book.action}
                        >
                          <Text style={styles.hint}>앞으로</Text>
                        </Pressable>
                      )}
                      {i < stops.length - 1 && (
                        <Pressable
                          accessibilityRole="button"
                          accessibilityLabel={i + 1 + "번째 장소 뒤로 옮기기"}
                          onPress={() => move(i, 1)}
                          style={book.action}
                        >
                          <Text style={styles.hint}>뒤로</Text>
                        </Pressable>
                      )}
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel={i + 1 + "번째 장소 빼기"}
                        onPress={() =>
                          setStops(stops.filter((_, n) => n !== i))
                        }
                        style={book.action}
                      >
                        <Text style={styles.hint}>빼기</Text>
                      </Pressable>
                    </View>
                  )}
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
                    placeholder={
                      (area ? area + " " : "") + "파스타, 방탈출, 전시"
                    }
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
                  {!!f.phone && (
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={f.name + " 전화하기"}
                      onPress={() =>
                        void Linking.openURL(
                          "tel:" + f.phone.replace(/[^0-9+]/g, ""),
                        )
                      }
                      style={book.icon}
                    >
                      <SymbolView
                        name={{ ios: "phone", android: "call" }}
                        size={22}
                        tintColor={color.green}
                      />
                    </Pressable>
                  )}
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
                  <Text style={[styles.bold, { marginTop: 6 }]}>
                    {area} 추천
                  </Text>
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
              !target ||
              stale ||
              deleted ||
              (!isDirty && !!base) ||
              !title.trim() ||
              !filled.length ||
              !/^\d{4}-\d{2}-\d{2}$/.test(day)
            }
            onPress={() => void run(save)}
          />
        </>
      )}
      {!!current?.log.length && (
        <Card>
          <Disclosure
            label="함께 고친 기록"
            expanded={historyOpen}
            onPress={() => setHistoryOpen(!historyOpen)}
          />
          {historyOpen &&
            current.log.map((l) => (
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
      {editing && base && (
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

const book = StyleSheet.create({
  icon: {
    width: 44,
    height: 44,
    alignItems: "center",
    justifyContent: "center",
  },
  actions: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  action: {
    minHeight: 44,
    minWidth: 44,
    alignItems: "center",
    justifyContent: "center",
  },
  paper: {
    ...styles.card,
    backgroundColor: color.cream,
    paddingTop: 28,
    gap: 10,
  },
  rings: {
    position: "absolute",
    left: 20,
    right: 20,
    top: 8,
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
  date: { fontFamily: hand, fontSize: 22, color: color.green },
  people: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    flexWrap: "wrap",
  },
  timeline: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderColor: color.line,
    paddingTop: 14,
  },
  proposal: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderColor: color.line,
    paddingTop: 12,
    gap: 8,
  },
});
