import React, { useRef, useState } from "react";
import { Alert, Pressable, ScrollView, View } from "react-native";
import { Text } from "../src/typography";
import { useLocalSearchParams } from "expo-router";
import { keyForWrite, memberName, useRoom, type Space } from "../src/data";
import {
  Button,
  Card,
  Entry,
  Hint,
  Screen,
  H,
  Sheet,
  Stars,
  color,
  radius,
  styles,
  useSubmit,
} from "../src/ui";
import { DateField } from "../src/date-field";
import { AttachPhoto, AttachedPhoto } from "../src/attach-photo";

export default function Foods() {
  const { data } = useRoom();
  if (!data) return null;
  return <FoodLog data={data} />;
}

function FoodLog({ data }: { data: Space }) {
  // A search hit opens with ?id= and scrolls to that record once.
  const { id } = useLocalSearchParams<{ id?: string }>(),
    scroll = useRef<ScrollView>(null),
    scrolled = useRef(false);
  const { write } = useRoom(),
    { busy, run } = useSubmit();
  const [adding, setAdding] = useState(false);
  const [name, setName] = useState(""),
    [note, setNote] = useState(""),
    [stars, setStars] = useState(0),
    [day, setDay] = useState(data.today),
    [photo, setPhoto] = useState<string | null>(null),
    [request, setRequest] = useState(keyForWrite);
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
    <Screen scrollRef={scroll}>
      <View style={[styles.row, { flexWrap: "wrap", gap: 8 }]}>
        <H>다녀온 곳 {data.foods.length}곳</H>
        <Button title="맛집 기록하기" onPress={() => setAdding(true)} />
      </View>
      {!data.foods.length && (
        <Hint>다음에 또 가고 싶은 첫 가게를 남겨 보세요.</Hint>
      )}
      {adding && (
        <Sheet
          title="맛집 기록하기"
          onClose={() => {
            if (!busy) setAdding(false);
          }}
        >
          <Entry
            label="가게 이름"
            accessibilityLabel="가게 이름"
            placeholder="예: 을지로 노가리집"
            maxLength={40}
            value={name}
            onChangeText={setName}
            editable={!busy}
          />
          <Text style={styles.bold}>별점</Text>
          <Stars value={stars} onChange={setStars} size={28} />
          <Entry
            accessibilityLabel="한 줄 평"
            placeholder="한 줄 평 (선택)"
            maxLength={100}
            value={note}
            onChangeText={setNote}
            editable={!busy}
          />
          <DateField
            label="다녀온 날"
            value={day}
            onChange={setDay}
            max={data.today}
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
                setDay(data.today);
                setAdding(false);
                setRequest(keyForWrite());
              })
            }
          />
        </Sheet>
      )}
      {data.foods.map((f) => (
        <View
          key={f.id}
          style={
            f.id === id && {
              borderRadius: radius.card + 2,
              borderWidth: 2,
              borderColor: color.green,
            }
          }
          onLayout={(e) => {
            if (f.id !== id || scrolled.current) return;
            scrolled.current = true;
            scroll.current?.scrollTo({ y: e.nativeEvent.layout.y - 16 });
          }}
        >
          <Card>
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
                <Text style={[styles.bold, { color: color.muted }]}>삭제</Text>
              </Pressable>
            </View>
            <Stars value={f.stars} size={14} />
            {!!f.note && <Text style={styles.text}>{f.note}</Text>}
            {f.photo && <AttachedPhoto id={f.photo} label={f.name + " 사진"} />}
          </Card>
        </View>
      ))}
    </Screen>
  );
}
