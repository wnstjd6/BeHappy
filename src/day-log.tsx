import React from "react";
import {
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { photoSource, useRoom, type Photo, type Question } from "./data";
import { color, hand, radius, styles } from "./ui";

// A small initial badge: green for me, coral for my partner, everywhere.
export function Who({ id }: { id: string }) {
  const { data } = useRoom();
  const name = data!.members.find((m) => m.id === id)?.name ?? "?";
  return (
    <View
      style={[
        log.badge,
        { backgroundColor: id === data!.me ? color.green : color.heart },
      ]}
    >
      <Text style={log.badgeText}>{name.slice(0, 1)}</Text>
    </View>
  );
}

// One day's photos, split by who lived it, then by record (photos shared together).
export function DayLog({
  photos,
  open,
}: {
  photos: Photo[];
  open: (p: Photo) => void;
}) {
  const { data, token } = useRoom();
  const people = [...data!.members]
    .sort((a, b) => Number(a.id === data!.me) - Number(b.id === data!.me))
    .filter((m) => photos.some((p) => p.author === m.id));
  return (
    <>
      {people.map((m) => {
        const mine = photos.filter((p) => p.author === m.id);
        const posts = [...new Set(mine.map((p) => p.post))].map((post) =>
          mine
            .filter((p) => p.post === post)
            .sort((a, b) => a.createdAt.localeCompare(b.createdAt)),
        );
        return (
          <View key={m.id} style={log.person}>
            <View
              style={[styles.row, { justifyContent: "flex-start", gap: 8 }]}
            >
              <Who id={m.id} />
              <Text style={styles.bold}>
                {m.id === data!.me ? "나의 일상" : m.name + "의 일상"}
              </Text>
              <Text style={styles.hint}>{mine.length}장</Text>
            </View>
            {posts.map((set) => (
              <View key={set[0].post} style={{ gap: 6 }}>
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  snapToInterval={log.photo.width + 8}
                  decelerationRate="fast"
                  contentContainerStyle={{ gap: 8 }}
                >
                  {set.map((p, n) => (
                    <Pressable
                      key={p.id}
                      accessibilityRole="button"
                      accessibilityLabel={`${m.name}의 사진 ${n + 1} / ${set.length}`}
                      onPress={() => open(p)}
                    >
                      <Image
                        source={photoSource(p.id, token)}
                        style={log.photo}
                      />
                    </Pressable>
                  ))}
                </ScrollView>
                {!!set[0].caption && (
                  <Text style={styles.text}>{set[0].caption}</Text>
                )}
                {!!set[0].place && (
                  <Text style={log.place}>{set[0].place}</Text>
                )}
              </View>
            ))}
          </View>
        );
      })}
    </>
  );
}

// A question both answered, shown as the two people's speech bubbles.
export function Bubbles({ question }: { question: Question }) {
  const { data } = useRoom();
  return (
    <View style={{ gap: 8 }}>
      <Text style={styles.bold}>{question.prompt}</Text>
      {question.answers.map((a) => {
        const mine = a.author === data!.me;
        return (
          <View
            key={a.author}
            style={[log.bubble, mine ? log.bubbleMine : log.bubbleTheirs]}
          >
            <Text style={log.who}>
              {mine ? "나" : data!.members.find((m) => m.id === a.author)?.name}
            </Text>
            <Text style={styles.text}>{a.body}</Text>
          </View>
        );
      })}
      {!question.unlocked && (
        <Text style={styles.hint}>상대가 답하면 함께 열려요.</Text>
      )}
    </View>
  );
}

const log = StyleSheet.create({
  bubble: {
    maxWidth: "86%",
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 16,
    gap: 2,
  },
  bubbleMine: {
    alignSelf: "flex-end",
    backgroundColor: color.mint,
    borderBottomRightRadius: 4,
  },
  bubbleTheirs: {
    alignSelf: "flex-start",
    backgroundColor: color.cream,
    borderBottomLeftRadius: 4,
  },
  who: { fontFamily: hand, fontSize: 18, color: color.ink },
  person: { gap: 10 },
  badge: {
    width: 26,
    height: 26,
    borderRadius: 13,
    alignItems: "center",
    justifyContent: "center",
  },
  badgeText: { color: color.paper, fontWeight: "700", fontSize: 13 },
  photo: {
    width: 200,
    height: 250,
    borderRadius: radius.photo,
    backgroundColor: color.faint,
  },
  place: { fontFamily: hand, fontSize: 20, color: color.muted },
});
