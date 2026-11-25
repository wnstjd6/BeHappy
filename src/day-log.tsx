import React, { useState } from "react";
import {
  Alert,
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  useWindowDimensions,
  View,
} from "react-native";
import { Text } from "./typography";
import { photoSource, useRoom, type Photo, type Question } from "./data";
import {
  Button,
  Entry,
  Sheet,
  color,
  hand,
  radius,
  styles,
  useSubmit,
} from "./ui";

// A small initial badge: green for me, coral for my partner, everywhere.
export function Who({ id }: { id: string }) {
  const { data } = useRoom();
  const { fontScale } = useWindowDimensions();
  const diameter = Math.max(26, Math.ceil(17 * fontScale + 6));
  const name = data!.members.find((m) => m.id === id)?.name ?? "?";
  return (
    <View
      style={[
        log.badge,
        { width: diameter, height: diameter, borderRadius: diameter / 2 },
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
  const [editing, setEditing] = useState<Photo | null>(null);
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
            {/* All of one person's photos in a single sideways strip; each record's
                line sits under its first photo. */}
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              snapToInterval={log.photo.width + 10}
              decelerationRate="fast"
              contentContainerStyle={{ gap: 10 }}
            >
              {posts.flatMap((set) =>
                set.map((p, n) => (
                  <View key={p.id} style={{ width: log.photo.width, gap: 6 }}>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={`${m.name}의 사진${set.length > 1 ? ` ${n + 1} / ${set.length}` : ""}`}
                      onPress={() => open(p)}
                    >
                      <Image
                        source={photoSource(p.id, token)}
                        style={log.photo}
                      />
                      {set.length > 1 && (
                        <Text style={log.count}>
                          {n + 1}/{set.length}
                        </Text>
                      )}
                    </Pressable>
                    {n === 0 && (
                      <View style={[styles.row, { alignItems: "flex-start" }]}>
                        <View style={{ flex: 1, gap: 2 }}>
                          {!!p.caption && (
                            <Text style={styles.text} numberOfLines={3}>
                              {p.caption}
                            </Text>
                          )}
                          {!!p.place && (
                            <Text style={log.place}>{p.place}</Text>
                          )}
                        </View>
                        {m.id === data!.me && (
                          <Pressable
                            accessibilityRole="button"
                            accessibilityLabel="이 기록 고치기"
                            onPress={() => setEditing(p)}
                            style={log.edit}
                          >
                            <Text style={[styles.bold, { color: color.green }]}>
                              고치기
                            </Text>
                          </Pressable>
                        )}
                      </View>
                    )}
                  </View>
                )),
              )}
            </ScrollView>
          </View>
        );
      })}
      {editing && (
        <EditRecord record={editing} close={() => setEditing(null)} />
      )}
    </>
  );
}

// Rewrite the line and place of one of my daily records, or take it back.
function EditRecord({ record, close }: { record: Photo; close: () => void }) {
  const { write } = useRoom(),
    { busy, run } = useSubmit();
  const [caption, setCaption] = useState(record.caption),
    [place, setPlace] = useState(record.place);
  const path = "/posts/" + record.post;
  return (
    <Sheet title="일상 기록 고치기" onClose={() => !busy && close()}>
      <Entry
        multiline
        accessibilityLabel="이날의 한 줄"
        placeholder="이날은 어땠어요? (선택)"
        value={caption}
        onChangeText={setCaption}
        maxLength={200}
      />
      <Entry
        accessibilityLabel="장소"
        placeholder="어디였나요? (선택)"
        value={place}
        onChangeText={setPlace}
        maxLength={80}
      />
      <Button
        title="고친 기록 저장"
        disabled={busy}
        onPress={() =>
          void run(async () => {
            await write(path, { caption, place }, "PUT");
            close();
          })
        }
      />
      <Pressable
        accessibilityRole="button"
        disabled={busy}
        onPress={() =>
          Alert.alert("이 기록을 지울까요?", "사진도 함께 사라져요.", [
            { text: "취소", style: "cancel" },
            {
              text: "지우기",
              style: "destructive",
              onPress: () =>
                void run(async () => {
                  await write(path, {}, "DELETE");
                  close();
                }),
            },
          ])
        }
        style={{
          minHeight: 44,
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        <Text style={[styles.bold, { color: color.muted }]}>
          이 기록 지우기
        </Text>
      </Pressable>
    </Sheet>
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
    alignItems: "center",
    justifyContent: "center",
  },
  badgeText: { color: color.paper, fontWeight: "700", fontSize: 13 },
  edit: {
    minHeight: 44,
    minWidth: 52,
    alignItems: "flex-end",
    justifyContent: "center",
  },
  count: {
    position: "absolute",
    right: 8,
    top: 8,
    paddingHorizontal: 7,
    borderRadius: 9,
    overflow: "hidden",
    backgroundColor: color.scrim,
    color: color.paper,
    fontSize: 12,
    fontWeight: "700",
  },
  photo: {
    width: 200,
    height: 250,
    borderRadius: radius.photo,
    backgroundColor: color.faint,
  },
  place: { fontFamily: hand, fontSize: 20, color: color.muted },
});
