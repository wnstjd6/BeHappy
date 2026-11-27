import { RoomPhoto } from "../../src/room-photo";
import React, { useEffect, useMemo, useState } from "react";
import { Pressable, StyleSheet, useWindowDimensions, View } from "react-native";
import { Text } from "../../src/typography";
import { ReviewLine } from "../../src/home-records";
import { router, useLocalSearchParams } from "expo-router";
import { SymbolView } from "expo-symbols";
import {
  asDate,
  dateKey,
  dayDiff,
  useRoom,
  type DateLog,
  type Letter,
  type Photo,
} from "../../src/data";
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
  Stars,
} from "../../src/ui";
import { searchRecords } from "../../src/search";
import { EditDate } from "../../src/edit-date";
import { AttachPhoto } from "../../src/attach-photo";
import { AddMark } from "../../src/add-mark";
import { OpenLetter } from "../../src/open-letter";
import { PhotoDetail, Upload } from "../../src/moments";
import { Bubbles, DayLog } from "../../src/day-log";

import { LetterRow } from "../../src/letter-row";
import { groupRecords } from "../../src/group-records";
function Review({ item, close }: { item: DateLog; close: () => void }) {
  const { data, write } = useRoom(),
    { busy, run } = useSubmit();
  const existing = data!.reviews.find(
    (x) => x.dateId === item.id && x.author === data!.me,
  );
  const [again, setAgain] = useState<boolean | null>(
      existing ? !!existing.again : null,
    ),
    [note, setNote] = useState(existing?.note || ""),
    [stars, setStars] = useState(existing?.stars ?? 0),
    [photo, setPhoto] = useState(existing?.photo ?? null);
  return (
    <Sheet
      title="데이트 한 줄 평"
      onClose={() => {
        if (!busy) close();
      }}
    >
      <H>{item.first}</H>
      <Hint>별점을 매겨 주세요.</Hint>
      <Stars value={stars} onChange={setStars} size={26} />
      <Hint>다시 가고 싶은 곳인가요?</Hint>
      <View
        style={[styles.row, { justifyContent: "flex-start", flexWrap: "wrap" }]}
      >
        <Button
          secondary={again !== true}
          title="또 갈래요"
          onPress={() => setAgain(true)}
        />
        <Button
          secondary={again !== false}
          title="한 번이면 충분"
          onPress={() => setAgain(false)}
        />
      </View>
      <Entry
        multiline
        placeholder="기억하고 싶은 점"
        accessibilityLabel="한 줄 평"
        value={note}
        onChangeText={setNote}
        maxLength={400}
      />
      <AttachPhoto kind="review" value={photo} onChange={setPhoto} />
      <Button
        title="내 평가 저장"
        disabled={busy || again === null || !stars}
        onPress={() =>
          void run(async () => {
            await write(
              "/dates/" + item.id + "/review",
              { again, note, stars, photo },
              "PUT",
            );
            close();
          })
        }
      />
    </Sheet>
  );
}
export default function Calendar() {
  const { fontScale, width } = useWindowDimensions();
  const cell = [cal.cell, { height: Math.max(70, 55 * fontScale) }];
  const narrowDate = (Math.min(width, 640) - 40) / 7 / fontScale < 39;
  const { data, token } = useRoom();
  const params = useLocalSearchParams<{ day?: string; review?: string }>();
  const [selected, setSelected] = useState(data!.today),
    [month, setMonth] = useState(data!.today.slice(0, 7)),
    [pic, setPic] = useState<Photo | null>(null),
    [letter, setLetter] = useState<Letter | null>(null),
    [log, setLog] = useState<DateLog | null>(null),
    [upload, setUpload] = useState(false),
    [query, setQuery] = useState(""),
    [fixing, setFixing] = useState<DateLog | null>(null),
    [marking, setMarking] = useState(false);
  useEffect(() => {
    if (params.day && /^\d{4}-\d{2}-\d{2}$/.test(params.day)) {
      setQuery("");
      setSelected(params.day);
      setMonth(params.day.slice(0, 7));
      router.setParams({ day: "" });
    }
  }, [params.day]);
  // Coming back from "다녀왔어요": open the rating sheet right away.
  const reviewing = data!.dates.find((d) => d.id === params.review);
  useEffect(() => {
    if (reviewing) {
      setLog(reviewing);
      router.setParams({ review: undefined });
    }
  }, [reviewing?.id]);
  const photos = useMemo(
    () => groupRecords(data!.photos, (p) => p.day),
    [data!.photos],
  );
  const letters = useMemo(
    () => groupRecords(data!.letters, (l) => l.opensOn),
    [data!.letters],
  );
  const start = asDate(month + "-01"),
    count = new Date(start.getFullYear(), start.getMonth() + 1, 0).getDate(),
    offset = start.getDay();
  const days = Array.from(
    { length: Math.ceil((offset + count) / 7) * 7 },
    (_, i) =>
      i < offset || i >= offset + count
        ? null
        : month + "-" + String(i - offset + 1).padStart(2, "0"),
  );
  const entries = data!.dates.filter((x) => x.day === selected),
    question = data!.questions.find((x) => x.day === selected),
    // Only what was actually left that day shows on its page.
    answered = question && question.count > 0 ? question : undefined,
    dayPhotos = photos.get(selected) || [],
    dayLetters = letters.get(selected) ?? [],
    empty =
      !dayPhotos.length &&
      !dayLetters.length &&
      !answered &&
      !entries.length &&
      !data!.itineraries.some((i) => i.day === selected);
  const marked = new Set([
    ...letters.keys(),
    ...data!.dates.map((d) => d.day),
    ...data!.itineraries.map((i) => i.day),
    ...data!.questions.filter((q) => q.count > 0).map((q) => q.day),
  ]);
  // Every anniversary in the shown month, past or future, not only the next few.
  const events = new Map<string, string>();
  for (const d of days) {
    if (!d) continue;
    const titles = data!.marks
      .filter((m) =>
        m.yearly ? m.day.slice(5) === d.slice(5) && d >= m.day : m.day === d,
      )
      .map((m) => m.title);
    if (d > data!.since) {
      const n = dayDiff(d, data!.since) + 1,
        years = Number(d.slice(0, 4)) - Number(data!.since.slice(0, 4));
      if (d.slice(5) === data!.since.slice(5))
        titles.unshift(`우리 ${years}주년`);
      if (n % 100 === 0) titles.unshift(`우리 ${n}일`);
    } else if (d === data!.since) titles.unshift("처음 만난 날");
    if (titles.length) events.set(d, titles.join(", "));
  }
  const hits = useMemo(() => searchRecords(data!, query), [data, query]);
  const shift = (n: number) => {
    const day = dateKey(
      new Date(start.getFullYear(), start.getMonth() + n, 1, 12),
    );
    setMonth(day.slice(0, 7));
    setSelected(day);
  };
  return (
    <Screen>
      <View style={styles.row}>
        <Title>우리 캘린더</Title>
        <Button
          secondary
          title="돌아보기"
          onPress={() => router.push("/recap")}
        />
      </View>
      <Entry
        accessibilityLabel="기록 검색"
        placeholder="사진, 장소, 질문, 우리 말로 찾기"
        clearButtonMode="while-editing"
        returnKeyType="search"
        value={query}
        onChangeText={setQuery}
      />
      {query.trim() ? (
        <>
          <Hint>
            {hits.length
              ? `‘${query.trim()}’ 기록 ${hits.length}개`
              : `‘${query.trim()}’이(가) 들어간 기록이 없어요.`}
          </Hint>
          {hits.map((hit) => (
            <Pressable
              key={hit.key}
              accessibilityRole="button"
              accessibilityLabel={hit.kind + " " + hit.day + " " + hit.text}
              onPress={() => {
                setQuery("");
                if (hit.route) return router.push(hit.route);
                setSelected(hit.day);
                setMonth(hit.day.slice(0, 7));
              }}
            >
              <Card>
                <Hint>
                  {hit.kind}, {hit.day}
                </Hint>
                <Text numberOfLines={2} style={styles.text}>
                  {hit.text}
                </Text>
              </Card>
            </Pressable>
          ))}
        </>
      ) : (
        <>
          <View style={styles.row}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="이전 달"
              hitSlop={8}
              onPress={() => shift(-1)}
              style={cal.arrow}
            >
              <SymbolView
                name={{ ios: "chevron.left", android: "chevron_left" }}
                size={18}
                tintColor={color.ink}
              />
            </Pressable>
            <H>
              {start.getFullYear()}년 {start.getMonth() + 1}월
            </H>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="다음 달"
              hitSlop={8}
              onPress={() => shift(1)}
              style={cal.arrow}
            >
              <SymbolView
                name={{ ios: "chevron.right", android: "chevron_right" }}
                size={18}
                tintColor={color.ink}
              />
            </Pressable>
          </View>
          <View style={cal.month}>
            {["일", "월", "화", "수", "목", "금", "토"].map((w) => (
              <Text key={w} style={cal.weekday}>
                {w}
              </Text>
            ))}
            {days.map((d, i) => {
              if (!d) return <View key={i} style={cell} />;
              const dayPhotos = photos.get(d) || [],
                chosen = selected === d,
                today = d === data!.today;
              return (
                <Pressable
                  accessibilityRole="button"
                  accessibilityState={{ selected: chosen }}
                  accessibilityLabel={
                    d +
                    (events.has(d) ? " " + events.get(d) : "") +
                    (today ? " 오늘" : "") +
                    (dayPhotos.length
                      ? " 사진 " + dayPhotos.length + "장"
                      : marked.has(d)
                        ? " 기록 있음"
                        : "")
                  }
                  key={i}
                  onPress={() => setSelected(d)}
                  style={cell}
                >
                  <View style={[cal.box, chosen && cal.boxChosen]}>
                    {dayPhotos.length > 0 && (
                      // A day with photos fills its cell with the cover, plus how many more.
                      <RoomPhoto
                        id={dayPhotos[0].id}
                        token={token}
                        small
                        style={StyleSheet.absoluteFill}
                      />
                    )}
                    <View
                      style={[
                        cal.label,
                        dayPhotos.length > 0 && cal.labelOnPhoto,
                        narrowDate && {
                          paddingHorizontal: 0,
                          alignSelf: "center",
                        },
                      ]}
                    >
                      <Text
                        maxFontSizeMultiplier={Math.max(
                          1,
                          (Math.min(width, 640) - 40) / 7 / 25,
                        )}
                        style={[
                          cal.numberText,
                          today && { color: color.green },
                        ]}
                      >
                        {Number(d.slice(-2))}
                      </Text>
                      {today && !narrowDate && <View style={cal.todayDot} />}
                    </View>
                    {dayPhotos.length > 1 && (
                      <Text style={cal.more}>+{dayPhotos.length - 1}</Text>
                    )}
                    {!dayPhotos.length && marked.has(d) && (
                      <View style={cal.dot} />
                    )}
                    {events.has(d) && (
                      <View style={cal.heart}>
                        <SymbolView
                          name={{ ios: "heart.fill", android: "favorite" }}
                          size={10}
                          tintColor={color.heart}
                        />
                      </View>
                    )}
                  </View>
                </Pressable>
              );
            })}
          </View>
          <Card>
            <View style={styles.row}>
              <View style={{ flex: 1, gap: 2 }}>
                <H>
                  {asDate(selected).toLocaleDateString("ko-KR", {
                    month: "long",
                    day: "numeric",
                    weekday: "long",
                  })}
                </H>
                {selected >= data!.since && (
                  <Text style={styles.text}>
                    {events.get(selected) ??
                      "만난 지 " +
                        (dayDiff(selected, data!.since) + 1) +
                        "일째"}
                  </Text>
                )}
              </View>
              {selected !== data!.today && (
                <Button
                  secondary
                  title="오늘로"
                  onPress={() => {
                    setSelected(data!.today);
                    setMonth(data!.today.slice(0, 7));
                  }}
                />
              )}
            </View>
            {dayPhotos.length > 0 && (
              <DayLog photos={dayPhotos} open={setPic} />
            )}
            {dayLetters.map((item) => (
              <LetterRow
                key={item.id}
                letter={item}
                onPress={() => setLetter(item)}
              />
            ))}
            {answered && <Bubbles question={answered} />}
            {selected <= data!.today &&
              (empty ? (
                <>
                  <Text style={styles.text}>이날의 첫 장면을 남겨 볼까요?</Text>
                  <Button title="사진 추가" onPress={() => setUpload(true)} />
                </>
              ) : (
                <Button
                  secondary
                  title="사진 더 남기기"
                  onPress={() => setUpload(true)}
                />
              ))}
            <Pressable
              accessibilityRole="button"
              onPress={() => setMarking(true)}
              style={{
                minHeight: 44,
                justifyContent: "center",
                alignSelf: "flex-start",
              }}
            >
              <Text style={[styles.bold, { color: color.green }]}>
                + 이날을 기념일로
              </Text>
            </Pressable>
          </Card>
          {data!.itineraries
            .filter((i) => i.day === selected)
            .map((i) => (
              <Card key={i.id}>
                <H>{i.title}</H>
                {i.stops.map((s, n) => (
                  <Text key={n} style={styles.text}>
                    {s.time ? s.time + "  " : ""}
                    {s.place}
                  </Text>
                ))}
                <Button
                  secondary
                  title="코스 보기"
                  onPress={() =>
                    router.push({
                      pathname: "/itinerary",
                      params: { id: i.id },
                    })
                  }
                />
              </Card>
            ))}
          {entries.map((entry) => (
            <Card key={entry.id}>
              <View style={styles.row}>
                <View style={{ flex: 1 }}>
                  <H>{entry.first}</H>
                </View>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="이 데이트 기록 고치기"
                  onPress={() => setFixing(entry)}
                  style={{ minHeight: 44, justifyContent: "center" }}
                >
                  <Text style={[styles.bold, { color: color.green }]}>
                    고치기
                  </Text>
                </Pressable>
              </View>
              {!!entry.second && (
                <Text style={styles.text}>이어서 {entry.second}</Text>
              )}
              {data!.reviews
                .filter((v) => v.dateId === entry.id)
                .map((v) => (
                  <ReviewLine key={v.author} data={data!} review={v} />
                ))}
              <Button
                secondary
                title="내 평가 남기기"
                onPress={() => setLog(entry)}
              />
            </Card>
          ))}
          {pic && <PhotoDetail photo={pic} close={() => setPic(null)} />}
          {letter && (
            <OpenLetter letter={letter} close={() => setLetter(null)} />
          )}
          {log && <Review item={log} close={() => setLog(null)} />}
          {fixing && <EditDate item={fixing} close={() => setFixing(null)} />}
          {upload && <Upload day={selected} close={() => setUpload(false)} />}
          {marking && (
            <AddMark day={selected} close={() => setMarking(false)} />
          )}
          <Button
            secondary
            title="우리 사전 열기"
            onPress={() => router.push("/dictionary")}
          />
        </>
      )}
    </Screen>
  );
}

const cal = StyleSheet.create({
  arrow: {
    width: 44,
    height: 44,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: radius.control,
    borderWidth: 1,
    borderColor: color.line,
    backgroundColor: color.paper,
  },
  month: {
    flexDirection: "row",
    flexWrap: "wrap",
    backgroundColor: color.paper,
    borderRadius: radius.card,
    borderWidth: 1,
    borderColor: color.line,
    paddingVertical: 10,
  },
  weekday: {
    width: "14.2857%",
    textAlign: "center",
    color: color.muted,
    fontSize: 14,
    paddingBottom: 6,
  },
  cell: { width: "14.2857%", padding: 2 },
  // Selected day: the whole cell gets a dark green frame; today: a small green dot.
  box: {
    flex: 1,
    width: "100%",
    borderRadius: radius.photo,
    overflow: "hidden",
    alignItems: "center",
    paddingTop: 6,
    gap: 4,
    borderWidth: 2.5,
    borderColor: "transparent",
  },
  boxChosen: { borderColor: color.green },
  label: { flexDirection: "row", alignItems: "center", gap: 3 },
  labelOnPhoto: {
    position: "absolute",
    top: 3,
    paddingHorizontal: 3,
    minHeight: 22,
    borderRadius: 11,
    backgroundColor: color.paper,
  },
  numberText: { fontSize: 15, color: color.ink, fontWeight: "700" },
  todayDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: color.green,
  },
  heart: { position: "absolute", top: 2, right: 3 },
  more: {
    position: "absolute",
    right: 3,
    bottom: 3,
    paddingHorizontal: 5,
    borderRadius: 8,
    overflow: "hidden",
    backgroundColor: color.scrim,
    color: color.paper,
    fontSize: 12,
    fontWeight: "700",
  },
  peas: { flexDirection: "row", height: 24, alignItems: "center" },
  pea: {
    width: 24,
    height: 24,
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: color.paper,
  },
  dot: { width: 6, height: 6, borderRadius: 3, backgroundColor: color.green },
});
