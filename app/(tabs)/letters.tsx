import React, { useState } from "react";
import { Image, Pressable, StyleSheet, Text, View } from "react-native";
import { asDate, memberName, useRoom, type Letter } from "../../src/data";
import {
  Button,
  H,
  Hint,
  Screen,
  Title,
  color,
  hand,
  radius,
  styles,
} from "../../src/ui";
import { Compose } from "../../src/moments";
import { OpenLetter } from "../../src/open-letter";
import { Envelope } from "../../src/envelope";

const day = (key: string) =>
  asDate(key).toLocaleDateString("ko-KR", { month: "long", day: "numeric" });

export default function Letters() {
  const { data } = useRoom();
  const [mode, setMode] = useState<"night" | "special" | null>(null),
    [selected, setSelected] = useState<Letter | null>(null);
  if (!data) return null;
  return (
    <Screen>
      <Title>우리 편지함</Title>
      <Envelope
        note={
          "To. " + (data.members.find((m) => m.id !== data.me)?.name ?? "너")
        }
        label="밤 편지지 꺼내기"
        onPress={() => setMode("night")}
      />
      <Button title="밤 편지 쓰기" onPress={() => setMode("night")} />
      <Button
        secondary
        title="기념일에 열 편지 쓰기"
        onPress={() => setMode("special")}
      />
      <H>주고받은 편지</H>
      {!data.letters.length && (
        <View style={box.empty}>
          <Image
            source={require("../../assets/bunny-piggy-waiting.png")}
            accessibilityLabel="첫 봉투를 기다리는 토끼와 돼지"
            style={box.waiting}
            resizeMode="contain"
          />
          <Hint>처음 건넨 편지가 여기에 남아요.</Hint>
        </View>
      )}
      {data.letters.map((l) => {
        const from = memberName(data, l.author);
        // Sealed until its day: only the envelope and the opening date show.
        if (l.opensOn > data.today)
          return (
            <View key={l.id} style={{ gap: 6 }}>
              <Text style={box.from}>From. {from}</Text>
              <Envelope
                height={112}
                stamp={day(l.opensOn) + "에 열어요"}
                title={l.title}
                label={`${from}의 봉인된 편지, ${day(l.opensOn)}에 열려요`}
                onPress={
                  l.author === data.me ? () => setSelected(l) : undefined
                }
              />
            </View>
          );
        return (
          <Pressable
            key={l.id}
            accessibilityRole="button"
            accessibilityLabel={`${from}의 편지, ${day(l.opensOn)}`}
            onPress={() => setSelected(l)}
            style={({ pressed }) => [box.letter, pressed && { opacity: 0.8 }]}
          >
            <View style={styles.row}>
              <Text style={box.from}>From. {from}</Text>
              <Text style={box.from}>{day(l.opensOn)}</Text>
            </View>
            {!!l.title && <Text style={styles.bold}>{l.title}</Text>}
            <Text numberOfLines={3} style={box.preview}>
              {l.body}
            </Text>
          </Pressable>
        );
      })}
      {mode && (
        <Compose scheduled={mode === "special"} close={() => setMode(null)} />
      )}
      {selected && (
        <OpenLetter letter={selected} close={() => setSelected(null)} />
      )}
    </Screen>
  );
}

const box = StyleSheet.create({
  empty: { alignItems: "center", gap: 8, paddingVertical: 8 },
  waiting: { width: 240, height: 204 },
  from: { fontFamily: hand, fontSize: 20, color: color.ink },
  letter: {
    backgroundColor: color.cream,
    borderRadius: radius.card,
    borderWidth: 1,
    borderColor: color.line,
    padding: 16,
    gap: 6,
  },
  preview: { fontSize: 16, lineHeight: 26, color: color.ink },
});
