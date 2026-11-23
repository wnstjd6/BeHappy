import React, { useEffect, useMemo, useState } from "react";
import {
  Alert,
  Image,
  Platform,
  Pressable,
  Share,
  Text,
  View,
} from "react-native";
import { File, Paths } from "expo-file-system";
import { router, useLocalSearchParams } from "expo-router";
import {
  asDate,
  dateKey,
  memberName,
  photoSource,
  useRoom,
  type DateLog,
  type Letter,
  type Photo,
  type Space,
} from "../../src/data";
import {
  Button,
  Card,
  Entry,
  Gallery,
  H,
  Hint,
  P,
  Screen,
  Sheet,
  Title,
  color,
  styles,
  useSubmit,
} from "../../src/ui";
import { OpenLetter } from "../../src/open-letter";
import { PhotoDetail, Upload } from "../../src/moments";

// shortcut: photos go out as captions and dates only; add image files when backups need them.
function exportRecords(data: Space) {
  const { title, since, letters, questions, dates, reviews, expressions } =
    data;
  const text = JSON.stringify(
    {
      exportedAt: new Date().toISOString(),
      title,
      since,
      letters,
      questions,
      dates,
      reviews,
      expressions,
      wishes: data.wishes,
      marks: data.marks,
      photos: data.photos,
    },
    (key, value) =>
      key === "author" && typeof value === "string"
        ? memberName(data, value)
        : value,
    2,
  );
  if (Platform.OS !== "ios") return Share.share({ message: text });
  const file = new File(Paths.cache, `BeHappy-${data.today}.json`);
  file.write(text);
  return Share.share({ url: file.uri });
}
import { QuestionCard } from "../../src/question";
function Review({ item, close }: { item: DateLog; close: () => void }) {
  const { data, write } = useRoom(),
    { busy, run } = useSubmit();
  const existing = data!.reviews.find(
    (x) => x.dateId === item.id && x.author === data!.me,
  );
  const [again, setAgain] = useState<boolean | null>(
      existing ? !!existing.again : null,
    ),
    [note, setNote] = useState(existing?.note || "");
  return (
    <Sheet
      title="데이트 한 줄 평"
      onClose={() => {
        if (!busy) close();
      }}
    >
      <H>{item.first}</H>
      <Hint>다시 가고 싶은 곳인가요?</Hint>
      <View style={styles.row}>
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
        accessibilityLabel="맛집 한 줄 평"
        value={note}
        onChangeText={setNote}
        maxLength={400}
      />
      <Button
        title="내 평가 저장"
        disabled={busy || again === null}
        onPress={() =>
          void run(async () => {
            await write(
              "/dates/" + item.id + "/review",
              { again, note },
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
  const { data, token } = useRoom();
  const params = useLocalSearchParams<{ day?: string }>();
  const [selected, setSelected] = useState(data!.today),
    [month, setMonth] = useState(data!.today.slice(0, 7)),
    [pic, setPic] = useState<Photo | null>(null),
    [letter, setLetter] = useState<Letter | null>(null),
    [log, setLog] = useState<DateLog | null>(null),
    [upload, setUpload] = useState(false);
  useEffect(() => {
    if (params.day && /^\d{4}-\d{2}-\d{2}$/.test(params.day)) {
      setSelected(params.day);
      setMonth(params.day.slice(0, 7));
    }
  }, [params.day]);
  const photos = useMemo(() => {
    const groups = new Map<string, Photo[]>();
    for (const p of data!.photos) {
      if (!groups.has(p.day)) groups.set(p.day, []);
      groups.get(p.day)!.push(p);
    }
    return groups;
  }, [data!.photos]);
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
    letters = data!.letters.filter((x) => x.opensOn === selected),
    question = data!.questions.find((x) => x.day === selected);
  const marked = new Set([
    ...data!.letters.map((l) => l.opensOn),
    ...data!.dates.map((d) => d.day),
    ...data!.questions.filter((q) => q.count > 0).map((q) => q.day),
  ]);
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
        <View style={{ flex: 1 }}>
          <Title>커플 캘린더</Title>
        </View>
        <Button
          secondary
          title="우리 사전"
          onPress={() => router.push("/dictionary")}
        />
      </View>
      <View style={styles.row}>
        <Button secondary title="‹ 이전" onPress={() => shift(-1)} />
        <H>
          {start.getFullYear()}년 {start.getMonth() + 1}월
        </H>
        <Button secondary title="다음 ›" onPress={() => shift(1)} />
      </View>
      <View style={{ flexDirection: "row", flexWrap: "wrap" }}>
        {["일", "월", "화", "수", "목", "금", "토"].map((w) => (
          <Text
            key={w}
            style={{
              width: "14.2857%",
              textAlign: "center",
              color: color.muted,
              paddingBottom: 8,
            }}
          >
            {w}
          </Text>
        ))}
        {days.map((d, i) => {
          if (!d) return <View key={i} style={{ width: "14.2857%" }} />;
          const dayPhotos = photos.get(d) || [],
            covers = data!.members
              .map((m) => dayPhotos.find((photo) => photo.author === m.id))
              .filter((photo): photo is Photo => !!photo),
            chosen = selected === d;
          return (
            <Pressable
              accessibilityRole="button"
              accessibilityState={{ selected: chosen }}
              accessibilityLabel={d + " 사진 " + dayPhotos.length + "장"}
              key={i}
              onPress={() => setSelected(d)}
              style={{
                width: "14.2857%",
                minHeight: 53,
                alignItems: "center",
                padding: 2,
              }}
            >
              <View
                style={{
                  width: "100%",
                  height: 49,
                  alignItems: "center",
                  justifyContent: "center",
                  backgroundColor: chosen ? color.mint : color.paper,
                  borderRadius: 10,
                  borderColor: chosen ? color.green : "transparent",
                  borderWidth: 1,
                  overflow: "hidden",
                }}
              >
                {covers.length > 0 && (
                  <View
                    style={{
                      position: "absolute",
                      inset: 0,
                      flexDirection: "row",
                    }}
                  >
                    {covers.map((photo) => (
                      <Image
                        key={photo.id}
                        source={photoSource(photo.id, token)}
                        style={{ flex: 1, height: "100%" }}
                      />
                    ))}
                  </View>
                )}
                <Text
                  style={{
                    fontWeight: d === data!.today ? "800" : "500",
                    color: covers.length ? "white" : color.ink,
                    backgroundColor: covers.length
                      ? "#26362BA8"
                      : "transparent",
                    borderRadius: 6,
                    paddingHorizontal: 4,
                  }}
                >
                  {Number(d.slice(-2))}
                </Text>
                {marked.has(d) && (
                  <View
                    style={{
                      width: 5,
                      height: 5,
                      borderRadius: 3,
                      backgroundColor: covers.length ? "white" : color.green,
                      position: "absolute",
                      bottom: 3,
                    }}
                  />
                )}
              </View>
            </Pressable>
          );
        })}
      </View>
      <View style={styles.row}>
        <H>
          {asDate(selected).toLocaleDateString("ko-KR", {
            month: "long",
            day: "numeric",
          })}
          의 기록
        </H>
        <Button
          secondary
          title="오늘"
          onPress={() => {
            setSelected(data!.today);
            setMonth(data!.today.slice(0, 7));
          }}
        />
      </View>
      {(photos.get(selected) || []).length ? (
        <Gallery photos={photos.get(selected)!} open={setPic} />
      ) : (
        <Hint>이날 올린 사진이 아직 없어요.</Hint>
      )}
      {selected === data!.today && (
        <Button
          secondary
          title="오늘 사진 남기기"
          onPress={() => setUpload(true)}
        />
      )}
      {entries.map((entry) => (
        <Card key={entry.id}>
          <H>{entry.first}</H>
          {!!entry.second && <Hint>이어서 · {entry.second}</Hint>}
          {data!.reviews
            .filter((v) => v.dateId === entry.id)
            .map((v) => (
              <P key={v.author}>
                {memberName(data!, v.author)} ·{" "}
                {v.again ? "또 갈래요" : "한 번이면 충분"}
                {v.note ? " · " + v.note : ""}
              </P>
            ))}
          <Button
            secondary
            title="내 평가 남기기"
            onPress={() => setLog(entry)}
          />
        </Card>
      ))}
      {letters.map((l) => (
        <Button
          secondary
          key={l.id}
          title={memberName(data!, l.author) + "의 편지 읽기"}
          onPress={() => setLetter(l)}
        />
      ))}
      {question && <QuestionCard key={question.day} question={question} />}
      {pic && <PhotoDetail photo={pic} close={() => setPic(null)} />}
      {letter && <OpenLetter letter={letter} close={() => setLetter(null)} />}
      {log && <Review item={log} close={() => setLog(null)} />}
      {upload && <Upload close={() => setUpload(false)} />}
      <Button
        secondary
        title="우리 기록 내보내기"
        onPress={() =>
          void exportRecords(data!).catch((e: Error) =>
            Alert.alert("내보내지 못했어요", e.message),
          )
        }
      />
    </Screen>
  );
}
