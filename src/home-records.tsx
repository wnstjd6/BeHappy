import React, { useState } from "react";
import { Alert, Pressable, StyleSheet, Text, View } from "react-native";
import { router } from "expo-router";
import { SymbolView } from "expo-symbols";
import {
  asDate,
  dateKey,
  keyForWrite,
  memberName,
  useRoom,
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
import { AttachPhoto, AttachedPhoto } from "./attach-photo";

function openDay(day: string) {
  router.navigate({ pathname: "/calendar", params: { day } });
}

export function WeekBlock({ data }: { data: Space }) {
  const today = asDate(data.today);
  const start = new Date(today);
  start.setDate(today.getDate() - ((today.getDay() + 6) % 7));
  const marked = new Set([
    ...data.photos.map((p) => p.day),
    ...data.dates.map((d) => d.day),
    ...data.letters.map((l) => l.opensOn),
    ...data.questions.filter((q) => q.count > 0).map((q) => q.day),
  ]);
  return (
    <Card>
      <H>커플 캘린더</H>
      <View style={{ flexDirection: "row" }}>
        {["월", "화", "수", "목", "금", "토", "일"].map((weekday, i) => {
          const date = new Date(start);
          date.setDate(start.getDate() + i);
          const key = dateKey(date),
            current = key === data.today;
          return (
            <Pressable
              key={key}
              accessibilityRole="button"
              accessibilityLabel={
                key + (marked.has(key) ? " 기록 있음" : " 기록 보기")
              }
              onPress={() => openDay(key)}
              style={[record.day, current && record.today]}
            >
              <Text style={styles.hint}>{weekday}</Text>
              <Text style={styles.bold}>{date.getDate()}</Text>
              <View
                style={[
                  record.dot,
                  {
                    backgroundColor: marked.has(key)
                      ? color.green
                      : "transparent",
                  },
                ]}
              />
            </Pressable>
          );
        })}
      </View>
      <Button
        secondary
        title="월간 기록 보기"
        onPress={() => openDay(data.today)}
      />
    </Card>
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
      <View style={[styles.row, { justifyContent: "flex-start" }]}>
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
              <View style={[styles.row, { justifyContent: "flex-start" }]}>
                <Stars value={Math.round(average(data, latest.id))} />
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
  const { write } = useRoom(),
    { busy, run } = useSubmit();
  const [open, setOpen] = useState(false),
    [name, setName] = useState(""),
    [note, setNote] = useState(""),
    [stars, setStars] = useState(0),
    [day, setDay] = useState(data.today),
    [photo, setPhoto] = useState<string | null>(null),
    [request, setRequest] = useState(keyForWrite);
  const latest = data.foods[0];
  function remove(id: string, title: string) {
    Alert.alert(title + " 기록을 지울까요?", undefined, [
      { text: "취소", style: "cancel" },
      {
        text: "삭제",
        style: "destructive",
        onPress: () => void run(() => write("/foods/" + id, {}, "DELETE")),
      },
    ]);
  }
  return (
    <>
      <Card>
        <H>맛집 기록장</H>
        {latest ? (
          <View style={[styles.row, { justifyContent: "flex-start" }]}>
            <Text style={styles.bold}>{latest.name}</Text>
            <Stars value={latest.stars} size={14} />
          </View>
        ) : (
          <Hint>둘이 먹은 집을 별점과 한 줄 평으로 남겨 보세요.</Hint>
        )}
        <Button
          secondary
          title="맛집 기록장 열기"
          onPress={() => setOpen(true)}
        />
      </Card>
      {open && (
        <Sheet title="맛집 기록장" onClose={() => !busy && setOpen(false)}>
          <Entry
            accessibilityLabel="가게 이름"
            placeholder="예: 을지로 노가리집"
            maxLength={40}
            value={name}
            onChangeText={setName}
            editable={!busy}
          />
          <Stars value={stars} onChange={setStars} size={28} />
          <Entry
            accessibilityLabel="한 줄 평"
            placeholder="한 줄 평 (선택)"
            maxLength={100}
            value={note}
            onChangeText={setNote}
            editable={!busy}
          />
          <Entry
            accessibilityLabel="다녀온 날짜"
            placeholder={data.today}
            keyboardType="numbers-and-punctuation"
            maxLength={10}
            value={day}
            onChangeText={setDay}
            editable={!busy}
          />
          <AttachPhoto kind="food" value={photo} onChange={setPhoto} />
          <Button
            title="맛집 저장"
            disabled={
              busy || !name.trim() || !stars || !/^\d{4}-\d{2}-\d{2}$/.test(day)
            }
            onPress={() =>
              void run(async () => {
                await write("/foods", {
                  name,
                  note,
                  stars,
                  day,
                  photo,
                  request,
                });
                setName("");
                setPhoto(null);
                setNote("");
                setStars(0);
                setRequest(keyForWrite());
              })
            }
          />
          {data.foods.map((f) => (
            <Card key={f.id}>
              <View style={styles.row}>
                <View style={{ flex: 1, gap: 2 }}>
                  <Text style={styles.bold}>{f.name}</Text>
                  <Hint>
                    {f.day} {memberName(data, f.author)}
                  </Hint>
                </View>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={f.name + " 기록 삭제"}
                  disabled={busy}
                  onPress={() => remove(f.id, f.name)}
                  style={{ minHeight: 44, justifyContent: "center" }}
                >
                  <Text style={[styles.bold, { color: color.muted }]}>
                    삭제
                  </Text>
                </Pressable>
              </View>
              <Stars value={f.stars} size={14} />
              {!!f.note && <Text style={styles.text}>{f.note}</Text>}
              {f.photo && (
                <AttachedPhoto id={f.photo} label={f.name + " 사진"} />
              )}
            </Card>
          ))}
        </Sheet>
      )}
    </>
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
  day: {
    flex: 1,
    minHeight: 62,
    alignItems: "center",
    justifyContent: "center",
    gap: 2,
    borderRadius: radius.control,
    borderWidth: 1,
    borderColor: "transparent",
  },
  today: { borderColor: color.green },
  dot: { width: 4, height: 4, borderRadius: 2 },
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
