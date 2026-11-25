import React, { useState } from "react";
import { Alert, StyleSheet, View } from "react-native";
import { Text } from "../src/typography";
import { SymbolView } from "expo-symbols";
import { keyForWrite, memberName, useRoom, type Expression } from "../src/data";
import {
  Button,
  Card,
  Entry,
  H,
  Hint,
  P,
  Screen,
  Sheet,
  color,
  styles,
  useSubmit,
  radius,
} from "../src/ui";

type Words = Pick<Expression, "term" | "meaning" | "origin" | "example">;
const blank: Words = { term: "", meaning: "", origin: "", example: "" };
const fields: {
  key: keyof Words;
  label: string;
  example: string;
  limit: number;
}[] = [
  { key: "term", label: "우리 표현", example: "예시 · 충전콩", limit: 60 },
  {
    key: "meaning",
    label: "우리끼리의 뜻",
    example: "꼭 안아 달라는 우리만의 신호",
    limit: 400,
  },
  {
    key: "origin",
    label: "처음 쓰게 된 순간 (선택)",
    example: "비 오는 날 버스를 기다리다가…",
    limit: 400,
  },
  {
    key: "example",
    label: "이렇게 써요 (선택)",
    example: "오늘 충전콩 한 번 할까요?",
    limit: 240,
  },
];

function EditExpression({
  entry,
  close,
}: {
  entry: Expression | null;
  close: () => void;
}) {
  const { data, write } = useRoom();
  const [base, setBase] = useState(entry);
  const [draft, setDraft] = useState<Words>(entry || blank);
  const [request] = useState(keyForWrite);
  const { busy, run } = useSubmit();
  const current = base
    ? data?.expressions.find((v) => v.id === base.id)
    : undefined;
  const stale = !!base && base.revision !== current?.revision;
  async function save() {
    if (base)
      await write(
        "/expressions/" + base.id,
        { ...draft, revision: base.revision },
        "PUT",
      );
    else await write("/expressions", { ...draft, request });
    close();
  }
  function confirmRemoval() {
    if (!base) return;
    Alert.alert(
      "‘" + base.term + "’을 사전에서 지울까요?",
      "두 사람의 사전에서 함께 지워져요.",
      [
        { text: "취소", style: "cancel" },
        {
          text: "지우기",
          style: "destructive",
          onPress: () =>
            void run(async () => {
              await write(
                "/expressions/" + base.id,
                { revision: base.revision },
                "DELETE",
              );
              close();
            }),
        },
      ],
    );
  }
  return (
    <Sheet
      title={base ? "표현 다듬기" : "우리 표현 담기"}
      onClose={() => {
        if (!busy) close();
      }}
    >
      {stale && (
        <Card>
          <Hint>
            {current
              ? "상대가 이 표현을 다듬었어요. 바뀐 내용을 보고 이어서 적어 주세요."
              : "이 표현은 사전에서 삭제되었어요."}
          </Hint>
          {current && (
            <Button
              secondary
              title="최신 표현 불러오기"
              onPress={() => {
                setBase(current);
                setDraft(current);
              }}
            />
          )}
        </Card>
      )}
      {fields.map((field) => (
        <View key={field.key} style={{ gap: 6 }}>
          <Text style={styles.bold}>{field.label}</Text>
          <Entry
            accessibilityLabel={field.label}
            value={draft[field.key]}
            placeholder={field.example}
            maxLength={field.limit}
            editable={!busy && !stale}
            onChangeText={(text) =>
              setDraft((old) => ({ ...old, [field.key]: text }))
            }
            multiline={field.key !== "term"}
            style={field.key === "term" ? undefined : { minHeight: 72 }}
          />
        </View>
      ))}
      <Button
        title={base ? "바뀐 표현 저장" : "사전에 담기"}
        disabled={busy || stale || !draft.term.trim() || !draft.meaning.trim()}
        onPress={() => void run(save)}
      />
      {base && (
        <Button
          secondary
          title="이 표현 지우기"
          disabled={busy || stale}
          onPress={confirmRemoval}
        />
      )}
    </Sheet>
  );
}

function searchable(value: string) {
  return value.normalize("NFC").toLocaleLowerCase();
}

export default function Dictionary() {
  const { data } = useRoom();
  const [search, setSearch] = useState("");
  const [editing, setEditing] = useState<Expression | "new" | null>(null);
  if (!data) return null;
  const query = searchable(search.trim());
  const entries = data.expressions.filter((entry) =>
    fields.some((field) => searchable(entry[field.key]).includes(query)),
  );
  return (
    <Screen>
      <View style={book.cover}>
        <SymbolView
          name={{ ios: "text.book.closed", android: "menu_book" }}
          size={32}
          tintColor={color.green}
        />
        <H>우리만 알아듣는 말</H>
        <Hint>
          {data.expressions.length
            ? "둘이 모은 표현 " + data.expressions.length + "개"
            : "처음 붙여 준 별명도, 어쩌다 입에 붙은 말도 여기에 담아 주세요."}
        </Hint>
        <Button title="표현 추가하기" onPress={() => setEditing("new")} />
      </View>
      {!!data.expressions.length && (
        <Entry
          accessibilityLabel="우리 사전 검색"
          placeholder="표현이나 뜻으로 찾기"
          clearButtonMode="while-editing"
          value={search}
          onChangeText={setSearch}
        />
      )}
      {!!query && !entries.length && (
        <Hint>‘{search.trim()}’에 맞는 표현이 없어요.</Hint>
      )}
      {entries.map((entry) => (
        <Card key={entry.id}>
          <Hint>
            {memberName(data, entry.author)} · {entry.day}
          </Hint>
          <H>{entry.term}</H>
          <P>{entry.meaning}</P>
          {!!entry.origin && (
            <View style={{ gap: 4 }}>
              <Hint>처음 쓰게 된 순간</Hint>
              <P>{entry.origin}</P>
            </View>
          )}
          {!!entry.example && (
            <View style={book.quote}>
              <P>“{entry.example}”</P>
            </View>
          )}
          <Button
            secondary
            title="표현 다듬기"
            onPress={() => setEditing(entry)}
          />
        </Card>
      ))}
      {editing && (
        <EditExpression
          entry={editing === "new" ? null : editing}
          close={() => setEditing(null)}
        />
      )}
    </Screen>
  );
}
const book = StyleSheet.create({
  cover: {
    padding: 22,
    gap: 10,
    borderRadius: radius.card,
    borderWidth: 1,
    borderColor: color.line,
    backgroundColor: color.paper,
  },
  quote: {
    borderLeftWidth: 3,
    borderColor: color.line,
    paddingLeft: 12,
    paddingVertical: 3,
  },
});
