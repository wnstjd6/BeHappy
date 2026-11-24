import React, { useState } from "react";
import { Alert, Image, Pressable, StyleSheet, Text, View } from "react-native";
import { asDate, memberName, photoSource, useRoom, type Letter } from "./data";
import {
  Button,
  Pic,
  Sheet,
  color,
  hand,
  radius,
  styles,
  useSubmit,
} from "./ui";
import { Compose } from "./moments";

// Reading stays calm: the same cream sheet, no motion.
export function OpenLetter({
  letter,
  close,
}: {
  letter: Letter;
  close: () => void;
}) {
  const { data, write, token } = useRoom(),
    { busy, run } = useSubmit(),
    [editing, setEditing] = useState(false);
  const current = data!.letters.find((l) => l.id === letter.id) ?? letter;
  const mine = current.author === data!.me;
  if (editing && current.body !== null)
    return <Compose editing={current} close={() => setEditing(false)} />;
  function remove() {
    Alert.alert("이 편지를 지울까요?", "두 사람 모두에게서 사라져요.", [
      { text: "취소", style: "cancel" },
      {
        text: "지우기",
        style: "destructive",
        onPress: () =>
          void run(async () => {
            await write("/letters/" + current.id, {}, "DELETE");
            close();
          }),
      },
    ]);
  }
  const day = asDate(current.opensOn).toLocaleDateString("ko-KR", {
    month: "long",
    day: "numeric",
  });
  return (
    <Sheet title="우리의 편지" onClose={close}>
      {current.photo && (
        <Image
          source={photoSource(current.photo, token)}
          accessibilityLabel="편지에 담긴 사진"
          resizeMode="cover"
          style={read.photo}
        />
      )}
      <View style={read.paper}>
        <View style={styles.row}>
          <Text style={read.meta}>
            From. {memberName(data!, current.author)}
          </Text>
          <Text style={read.meta}>{day}</Text>
        </View>
        {!!current.title && <Text style={styles.bold}>{current.title}</Text>}
        <Text selectable style={read.body}>
          {current.body ?? day + "에 봉투가 열려요."}
        </Text>
      </View>
      {mine && (
        <>
          <Button
            secondary
            title="고치기"
            disabled={busy}
            onPress={() => setEditing(true)}
          />
          <Pressable
            accessibilityRole="button"
            disabled={busy}
            onPress={remove}
            style={{
              minHeight: 44,
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <Text style={[styles.bold, { color: color.muted }]}>
              이 편지 지우기
            </Text>
          </Pressable>
        </>
      )}
    </Sheet>
  );
}

const read = StyleSheet.create({
  photo: {
    width: "100%",
    aspectRatio: 1.4,
    borderRadius: radius.photo,
    backgroundColor: color.faint,
  },
  paper: {
    backgroundColor: color.cream,
    borderRadius: radius.card,
    borderWidth: 1,
    borderColor: color.line,
    paddingHorizontal: 20,
    paddingTop: 16,
    paddingBottom: 28,
    gap: 14,
  },
  meta: { fontFamily: hand, fontSize: 21, color: color.ink },
  body: { fontSize: 17, lineHeight: 30, color: color.ink },
});
