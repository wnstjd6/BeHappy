import React from "react";
import { StyleSheet, Text, View } from "react-native";
import { asDate, memberName, useRoom, type Letter } from "./data";
import { Pic, Sheet, color, hand, radius, styles } from "./ui";

// Reading stays calm: the same cream sheet, no motion.
export function OpenLetter({
  letter,
  close,
}: {
  letter: Letter;
  close: () => void;
}) {
  const { data } = useRoom();
  const current = data!.letters.find((l) => l.id === letter.id) ?? letter;
  const p = data!.photos.find((v) => v.id === current.photo);
  const day = asDate(current.opensOn).toLocaleDateString("ko-KR", {
    month: "long",
    day: "numeric",
  });
  return (
    <Sheet title="우리의 편지" onClose={close}>
      {p && <Pic photo={p} style={{ aspectRatio: 1.6 }} />}
      <View style={read.paper}>
        <View style={styles.row}>
          <Text style={read.meta}>
            From. {memberName(data!, current.author)}
          </Text>
          <Text style={read.meta}>{day}</Text>
        </View>
        <Text selectable style={read.body}>
          {current.body ?? day + "에 봉투가 열려요."}
        </Text>
      </View>
    </Sheet>
  );
}

const read = StyleSheet.create({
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
