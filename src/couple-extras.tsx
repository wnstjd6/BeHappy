import React, { useState } from "react";
import { View, Pressable } from "react-native";
import { router } from "expo-router";
import { Text } from "./typography";
import { useRoom, memberName, type Letter } from "./data";
import { Button, Disclosure, Entry, Hint, styles, useSubmit } from "./ui";

export function ComfortChoice() {
  const { data, write } = useRoom();
  const [expanded, setExpanded] = useState(false);
  const { busy, run } = useSubmit();
  if (!data) return null;
  const mine = data.comforts?.find((c) => c.member === data.me)?.choice;
  return (
    <View>
      <Disclosure
        label={mine ? "내가 바라는 위로 · " + mine : "오늘은 이렇게 위로해 줘"}
        expanded={expanded}
        onPress={() => setExpanded(!expanded)}
      />
      {expanded && !data.comforts && (
        <Hint>서버가 업데이트되면 오늘 바라는 위로를 고를 수 있어요.</Hint>
      )}
      {expanded && data.comforts && (
        <View style={{ gap: 6 }}>
          <Hint>오늘만 상대의 편지 쓰는 화면에 보여요.</Hint>
          {[
            "그냥 들어줘",
            "같이 웃고 싶어",
            "힘나는 말 한마디",
            ...(mine ? ["지우기"] : []),
          ].map((choice) => (
            <Button
              key={choice}
              secondary={choice !== mine}
              title={choice}
              disabled={busy}
              onPress={() =>
                void run(async () => {
                  await write(
                    "/comfort",
                    {
                      choice: choice === "지우기" ? "" : choice,
                      day: data.today,
                    },
                    "PUT",
                  );
                  setExpanded(false);
                })
              }
            />
          ))}
        </View>
      )}
    </View>
  );
}

export function PlacePicks() {
  const { data, write } = useRoom();
  const [expanded, setExpanded] = useState(false),
    [place, setPlace] = useState("");
  const { busy, run } = useSubmit();
  if (!data) return null;
  const both = data.picks.length === 2,
    mine = data.picks.find((p) => p.member === data.me);
  return (
    <View>
      <Disclosure
        label="각자 한 곳"
        expanded={expanded}
        onPress={() => setExpanded(!expanded)}
      />
      {expanded && (
        <View style={{ gap: 8 }}>
          <Hint>
            {both
              ? "둘이 고른 곳을 공개해요."
              : "둘 다 고르면 서로의 장소가 보여요."}
          </Hint>
          {data.picks.map((p) => (
            <Text key={p.member} style={styles.text}>
              {memberName(data, p.member)} · {p.place ?? "장소를 골랐어요"}
            </Text>
          ))}
          <Entry
            label="내가 가고 싶은 곳"
            maxLength={80}
            placeholder={mine?.place ?? "가게나 장소 이름"}
            value={place}
            onChangeText={setPlace}
          />
          <Button
            secondary
            title={mine ? "내 장소 바꾸기" : "내 장소 담기"}
            disabled={busy || !place.trim()}
            onPress={() =>
              void run(async () => {
                await write("/place-picks", { place }, "PUT");
                setPlace("");
              })
            }
          />
          {both && (
            <Button
              title="두 곳으로 코스 만들기"
              disabled={busy}
              onPress={() =>
                void run(async () => {
                  const { id } = await write("/place-picks/course", {});
                  router.push({ pathname: "/itinerary", params: { id } });
                })
              }
            />
          )}
        </View>
      )}
    </View>
  );
}

export function BookmarkPicker({ letter }: { letter: Letter }) {
  const { data, write } = useRoom(),
    { busy, run } = useSubmit();
  const [expanded, setExpanded] = useState(false),
    [quote, setQuote] = useState("");
  if (!data || letter.author === data.me || letter.body === null) return null;
  if (!data.bookmarks || (letter.hand && !data.supportsHandBookmarks))
    return <Hint>서버가 업데이트되면 이 편지에 갈피를 꽂을 수 있어요.</Hint>;
  const body = letter.body;
  const saved = data.bookmarks.filter((b) => b.letter === letter.id);
  const wholeSaved = saved.some((b) => b.kind === "hand");
  const wholeButton = (
    <Button
      secondary
      title={wholeSaved ? "편지 한 통 갈피 빼기" : "손편지 한 통 간직하기"}
      disabled={busy}
      onPress={() =>
        void run(() =>
          write(
            "/letters/" + letter.id + "/bookmark",
            { kind: "hand" },
            wholeSaved ? "DELETE" : "PUT",
          ),
        )
      }
    />
  );
  if (!body) return letter.hand || wholeSaved ? wholeButton : null;
  const choices = [
    ...new Set(
      (body.match(/[^.!?。\n]+(?:[.!?。]+|$)|[^.!?。\n]+/g) ?? [])
        .map((s) => s.trim())
        .filter(Boolean),
    ),
  ];
  return (
    <View>
      {(!!letter.hand || wholeSaved) && wholeButton}
      <Disclosure
        label="이 편지에 갈피 꽂기"
        expanded={expanded}
        onPress={() => setExpanded(!expanded)}
      />
      {expanded && (
        <View style={{ gap: 8 }}>
          {choices.slice(0, 6).map((s) => (
            <Pressable
              key={s}
              accessibilityRole="button"
              accessibilityState={{ selected: s === quote }}
              onPress={() => setQuote(s)}
              style={{ minHeight: 44, justifyContent: "center" }}
            >
              <Text
                numberOfLines={2}
                style={s === quote ? styles.bold : styles.text}
              >
                {s}
              </Text>
            </Pressable>
          ))}
          <Entry
            label="간직할 구절"
            value={quote}
            onChangeText={setQuote}
            placeholder="원문에서 한 구절을 골라 주세요."
          />
          <Button
            title="내 편지갈피에 담기"
            disabled={
              busy ||
              !quote.trim() ||
              !body.includes(quote.trim()) ||
              saved.some((b) => b.quote === quote.trim())
            }
            onPress={() =>
              void run(async () => {
                await write(
                  "/letters/" + letter.id + "/bookmark",
                  { quote: quote.trim() },
                  "PUT",
                );
                setExpanded(false);
              })
            }
          />
          {saved
            .filter((b) => b.kind !== "hand")
            .map((b) => (
              <Button
                key={b.quote}
                secondary
                title={"갈피 빼기 · " + b.quote.slice(0, 18)}
                disabled={busy}
                onPress={() =>
                  void run(() =>
                    write(
                      "/letters/" + letter.id + "/bookmark",
                      { quote: b.quote },
                      "DELETE",
                    ),
                  )
                }
              />
            ))}
        </View>
      )}
    </View>
  );
}
export function Bookmarks({ open }: { open: (l: Letter) => void }) {
  const { data } = useRoom(),
    [expanded, setExpanded] = useState(false);
  if (!data) return null;
  const items = data.bookmarks ?? [];
  return (
    <View>
      <Disclosure
        label={items.length ? "내 편지갈피 · " + items.length : "내 편지갈피"}
        expanded={expanded}
        onPress={() => setExpanded(!expanded)}
      />
      {expanded && !items.length && (
        <Hint>
          받은 편지에서 마음에 드는 문장을 고르거나, 손편지를 한 통째 간직해
          보세요.
        </Hint>
      )}
      {expanded &&
        items.map((b) => {
          const letter = data.letters.find((l) => l.id === b.letter);
          if (!letter) return null;
          return (
            <Button
              key={b.letter + b.quote}
              secondary
              title={
                b.kind === "hand"
                  ? (letter.hand ? "손편지 · " : "편지 · ") +
                    (letter.title || letter.opensOn)
                  : b.quote
              }
              onPress={() => open(letter)}
            />
          );
        })}
    </View>
  );
}
