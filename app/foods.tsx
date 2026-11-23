import React, { useState } from "react";
import { Alert, Pressable, Text, View } from "react-native";
import { keyForWrite, memberName, useRoom, type Space } from "../src/data";
import {
  Button,
  Card,
  Entry,
  Hint,
  Screen,
  Stars,
  color,
  styles,
  useSubmit,
} from "../src/ui";
import { AttachPhoto, AttachedPhoto } from "../src/attach-photo";

export default function Foods() {
  const { data } = useRoom();
  if (!data) return null;
  return <FoodLog data={data} />;
}

function FoodLog({ data }: { data: Space }) {
  const { write } = useRoom(),
    { busy, run } = useSubmit();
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
    <Screen>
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
              <Text style={[styles.bold, { color: color.muted }]}>삭제</Text>
            </Pressable>
          </View>
          <Stars value={f.stars} size={14} />
          {!!f.note && <Text style={styles.text}>{f.note}</Text>}
          {f.photo && <AttachedPhoto id={f.photo} label={f.name + " 사진"} />}
        </Card>
      ))}
    </Screen>
  );
}
