import { RoomPhoto } from "./room-photo";
import React, { useState } from "react";
import {
  Pressable,
  ScrollView,
  StyleSheet,
  useWindowDimensions,
  View,
} from "react-native";
import { Text } from "./typography";
import { router } from "expo-router";
import { SymbolView } from "expo-symbols";
import {
  asDate,
  dateKey,
  keyForWrite,
  memberName,
  useRoom,
  type Photo,
  type Space,
  type Review,
} from "./data";
import {
  Button,
  Card,
  Entry,
  H,
  Hint,
  Sheet,
  color,
  styles,
  useSubmit,
  radius,
  Stars,
} from "./ui";
import { AttachedPhoto } from "./attach-photo";

function openDay(day: string) {
  router.navigate({ pathname: "/calendar", params: { day } });
}

export function WeekBlock({ data }: { data: Space }) {
  const { token } = useRoom();
  const { fontScale } = useWindowDimensions();
  const start = asDate(data.today);
  start.setDate(start.getDate() - ((start.getDay() + 6) % 7));
  const album = new Map<string, { cover: Photo; count: number }>();
  for (const photo of data.photos) {
    const entry = album.get(photo.day);
    if (entry) entry.count += 1;
    else album.set(photo.day, { cover: photo, count: 1 });
  }
  const marked = new Set([
    ...data.dates.map((d) => d.day),
    ...data.itineraries.map((i) => i.day),
    ...data.letters.map((l) => l.opensOn),
    ...data.questions.filter((q) => q.count > 0).map((q) => q.day),
  ]);
  return (
    <View style={[styles.card, record.week]}>
      <View style={styles.row}>
        <H>커플 캘린더</H>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="커플 캘린더 전체 보기"
          onPress={() => openDay(data.today)}
          style={record.all}
        >
          <Text style={record.link}>전체 보기</Text>
          <SymbolView
            name={{ ios: "chevron.right", android: "chevron_right" }}
            size={12}
            tintColor={color.green}
          />
        </Pressable>
      </View>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={record.weekStrip}
        contentContainerStyle={record.days}
      >
        {["월", "화", "수", "목", "금", "토", "일"].map((weekday, i) => {
          const date = new Date(start);
          date.setDate(start.getDate() + i);
          const key = dateKey(date),
            current = key === data.today;
          const photos = album.get(key);
          const recorded = marked.has(key);
          const size = Math.max(44, Math.ceil(20 * fontScale + 12));
          return (
            <Pressable
              key={key}
              accessibilityRole="button"
              accessibilityLabel={
                key +
                (current ? " 오늘" : "") +
                (photos
                  ? " 사진 " + photos.count + "장"
                  : recorded
                    ? " 기록 있음"
                    : " 기록 보기")
              }
              onPress={() => openDay(key)}
              style={({ pressed }) => [
                record.day,
                { minWidth: size },
                pressed && { opacity: 0.76 },
              ]}
            >
              <Text style={[styles.hint, current && record.todayText]}>
                {weekday}
              </Text>
              <View
                style={[
                  record.tile,
                  { minHeight: size },
                  current && record.today,
                  current && photos && record.todayPhoto,
                ]}
              >
                {photos && (
                  <>
                    <RoomPhoto
                      accessible={false}
                      id={photos.cover.id}
                      token={token}
                      small
                      resizeMode="cover"
                      style={record.thumbnail}
                    />
                    <View style={record.shade} />
                  </>
                )}
                <Text
                  style={[
                    record.number,
                    current && record.todayText,
                    photos && record.photoNumber,
                  ]}
                >
                  {date.getDate()}
                </Text>
                {!photos && recorded && <View style={record.dot} />}
              </View>
            </Pressable>
          );
        })}
      </ScrollView>
    </View>
  );
}

function average(data: Space, dateId: string) {
  const stars = data.reviews
    .filter((r) => r.dateId === dateId && r.stars > 0)
    .map((r) => r.stars);
  return stars.length ? stars.reduce((a, b) => a + b, 0) / stars.length : 0;
}

export function ReviewLine({ data, review }: { data: Space; review: Review }) {
  return (
    <View style={{ gap: 2 }}>
      <View
        style={[styles.row, { justifyContent: "flex-start", flexWrap: "wrap" }]}
      >
        <Text style={styles.bold}>{memberName(data, review.author)}</Text>
        {review.stars > 0 && <Stars value={review.stars} size={14} />}
        <Text style={styles.text}>
          {review.again ? "또 갈래요" : "한 번이면 충분"}
        </Text>
      </View>
      {!!review.note && <Text style={styles.text}>{review.note}</Text>}
      {review.photo && (
        <AttachedPhoto
          id={review.photo}
          label={memberName(data, review.author) + "의 평가 사진"}
        />
      )}
    </View>
  );
}

export function PlacesBlock({ data }: { data: Space }) {
  const [open, setOpen] = useState(false);
  const reviewed = data.dates.filter((d) =>
    data.reviews.some((r) => r.dateId === d.id),
  );
  const latest = reviewed[0];
  return (
    <>
      <Card>
        <H>데이트 장소 평가</H>
        {latest ? (
          <>
            <Text style={styles.bold}>{latest.first}</Text>
            {average(data, latest.id) > 0 && (
              <View
                style={[
                  styles.row,
                  { justifyContent: "flex-start", flexWrap: "wrap" },
                ]}
              >
                <Stars value={average(data, latest.id)} />
                <Text style={styles.text}>
                  {average(data, latest.id).toFixed(1)}
                </Text>
              </View>
            )}
          </>
        ) : (
          <Hint>다녀온 데이트에 별점과 한 줄 평을 남기면 여기 모여요.</Hint>
        )}
        <Button
          secondary
          title="평가 모두 보기"
          onPress={() => setOpen(true)}
        />
      </Card>
      {open && (
        <Sheet title="데이트 장소 평가" onClose={() => setOpen(false)}>
          {!data.dates.length && (
            <>
              <Hint>
                방문한 첫 장소를 데이트로 기록한 뒤 각자 평가할 수 있어요.
              </Hint>
              <Button
                title="데이트 기록하러 가기"
                onPress={() => {
                  setOpen(false);
                  router.navigate("/date");
                }}
              />
            </>
          )}
          {data.dates.map((d) => (
            <Card key={d.id}>
              <Hint>{d.day}</Hint>
              <H>{d.first}</H>
              {data.reviews
                .filter((r) => r.dateId === d.id)
                .map((r) => (
                  <ReviewLine key={r.author} data={data} review={r} />
                ))}
              <Button
                secondary
                title="이날의 기록과 평가 열기"
                onPress={() => {
                  setOpen(false);
                  openDay(d.day);
                }}
              />
            </Card>
          ))}
        </Sheet>
      )}
    </>
  );
}

export function FoodsBlock({ data }: { data: Space }) {
  const latest = data.foods[0];
  return (
    <Card>
      <H>맛집 기록장</H>
      {latest ? (
        <View
          style={[
            styles.row,
            { justifyContent: "flex-start", flexWrap: "wrap" },
          ]}
        >
          <Text style={styles.bold}>{latest.name}</Text>
          <Stars value={latest.stars} size={14} />
        </View>
      ) : (
        <Hint>둘이 먹은 집을 별점과 한 줄 평으로 남겨 보세요.</Hint>
      )}
      <Button
        secondary
        title="맛집 기록장 열기"
        onPress={() => router.push("/foods")}
      />
    </Card>
  );
}

export function WishesBlock({ data }: { data: Space }) {
  const { write } = useRoom(),
    { busy, run } = useSubmit();
  const [open, setOpen] = useState(false),
    [title, setTitle] = useState(""),
    [request, setRequest] = useState(keyForWrite);
  const pending = data.wishes.filter((w) => !w.done);
  return (
    <>
      <Card>
        <H>둘의 버킷리스트</H>
        <Hint>
          {data.wishes.length
            ? "함께 이룬 소원 " +
              (data.wishes.length - pending.length) +
              " / " +
              data.wishes.length
            : "언젠가 같이 해 보고 싶은 일을 담아 두세요."}
        </Hint>
        {pending.slice(0, 2).map((w) => (
          <Text key={w.id} style={styles.bold}>
            {w.title}
          </Text>
        ))}
        <Button
          secondary
          title="버킷리스트 열기"
          onPress={() => setOpen(true)}
        />
      </Card>
      {open && (
        <Sheet
          title="둘의 버킷리스트"
          onClose={() => {
            if (!busy) setOpen(false);
          }}
        >
          <Entry
            accessibilityLabel="함께 하고 싶은 일"
            placeholder="예시 · 아무 역에 내려서 산책하기"
            value={title}
            onChangeText={(t) => {
              setTitle(t);
              setRequest(keyForWrite());
            }}
            maxLength={100}
            editable={!busy}
          />
          <Button
            title="소원 담기"
            disabled={busy || !title.trim()}
            onPress={() =>
              void run(async () => {
                await write("/wishes", { title, request });
                setTitle("");
                setRequest(keyForWrite());
              })
            }
          />
          {data.wishes.map((w) => (
            <Pressable
              key={w.id}
              accessibilityRole="checkbox"
              accessibilityState={{ checked: !!w.done, disabled: busy }}
              accessibilityLabel={w.title}
              disabled={busy}
              onPress={() =>
                void run(async () => {
                  await write("/wishes/" + w.id, { done: !w.done }, "PUT");
                })
              }
              style={record.wish}
            >
              <SymbolView
                name={
                  w.done
                    ? { ios: "checkmark.circle.fill", android: "check_circle" }
                    : { ios: "circle", android: "radio_button_unchecked" }
                }
                size={23}
                tintColor={color.green}
              />
              <Text
                style={[
                  styles.text,
                  { flex: 1 },
                  !!w.done && {
                    textDecorationLine: "line-through",
                    color: color.muted,
                  },
                ]}
              >
                {w.title}
              </Text>
            </Pressable>
          ))}
        </Sheet>
      )}
    </>
  );
}
const record = StyleSheet.create({
  week: { gap: 8, paddingTop: 10, paddingBottom: 14 },
  all: {
    minHeight: 44,
    flexDirection: "row",
    gap: 3,
    alignItems: "center",
    justifyContent: "flex-end",
  },
  link: { fontSize: 14, fontWeight: "600", color: color.green },
  weekStrip: { marginHorizontal: -7 },
  days: { flexGrow: 1, columnGap: 2 },
  day: { flex: 1, alignItems: "center", gap: 4 },
  tile: {
    width: "100%",
    borderRadius: radius.photo,
    overflow: "hidden",
    alignItems: "center",
    justifyContent: "center",
  },
  today: { backgroundColor: color.mint },
  todayPhoto: { borderWidth: 2, borderColor: color.green },
  todayText: { color: color.green, fontWeight: "700" },
  number: { fontSize: 17, fontWeight: "600", color: color.ink },
  thumbnail: { position: "absolute", width: "100%", height: "100%" },
  shade: {
    ...StyleSheet.absoluteFill,
    backgroundColor: "rgba(17,29,18,0.42)",
  },
  photoNumber: {
    color: color.paper,
    fontWeight: "700",
    textShadowColor: "rgba(0,0,0,0.7)",
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 2,
  },
  dot: {
    position: "absolute",
    bottom: 3,
    width: 4,
    height: 4,
    borderRadius: 2,
    backgroundColor: color.green,
  },
  wish: {
    flexDirection: "row",
    gap: 12,
    alignItems: "center",
    backgroundColor: color.paper,
    borderRadius: radius.control,
    padding: 14,
    minHeight: 50,
  },
});
