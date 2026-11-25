import React, { useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { Text } from "./typography";
import { router } from "expo-router";
import { SymbolView } from "expo-symbols";
import { asDate, memberName, useRoom, type Question } from "./data";
import {
  Button,
  Entry,
  H,
  Hint,
  P,
  Sheet,
  color,
  hand,
  radius,
  styles,
  useSubmit,
} from "./ui";

export function QuestionCard({
  question,
  inline = false,
}: {
  question: Question;
  // In the pager the answers sit on the card instead of behind a sheet.
  inline?: boolean;
}) {
  const { data, write } = useRoom(),
    [open, setOpen] = useState(false),
    [draft, setDraft] = useState(""),
    { busy, run } = useSubmit();
  const own = question.answers.find((x) => x.author === data!.me);
  const current = data!.today === question.day;
  const previous = data!.questions.find((item) => item.day < question.day);
  const date = asDate(question.day).toLocaleDateString("ko-KR", {
    month: "long",
    day: "numeric",
    weekday: "short",
  });
  const action =
    inline && own
      ? "내 답 고치기"
      : question.unlocked
        ? "서로의 답 읽기"
        : own
          ? "내 답 보기"
          : "내 답 남기기";
  function openAnswer() {
    setDraft(own?.body ?? "");
    setOpen(true);
  }
  return (
    <View style={styles.card}>
      <View style={note.header}>
        <SymbolView
          name={{ ios: "text.bubble", android: "chat_bubble_outline" }}
          size={17}
          tintColor={color.green}
        />
        <Text style={note.label}>
          {current ? "오늘의 질문" : "그날의 질문"}
        </Text>
        <Text style={note.date}>{date}</Text>
      </View>
      <H>{question.prompt}</H>
      {(!question.unlocked || inline) && (
        <Hint>
          {question.unlocked
            ? "서로의 답변이 열렸어요."
            : own
              ? "내 답을 남겼어요. 상대가 답하면 함께 열려요."
              : "둘 다 답하면 서로의 답을 볼 수 있어요."}
        </Hint>
      )}
      {inline &&
        question.answers.map((a) => (
          <View key={a.author} style={{ gap: 4 }}>
            <Text style={styles.bold}>{memberName(data!, a.author)}</Text>
            <P>{a.body}</P>
          </View>
        ))}
      {inline ? (
        (!own || current) && (
          <Button secondary title={action} onPress={openAnswer} />
        )
      ) : (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={action}
          onPress={openAnswer}
          style={({ pressed }) => [note.action, pressed && { opacity: 0.76 }]}
        >
          <SymbolView
            name={
              question.unlocked
                ? { ios: "text.bubble", android: "chat_bubble_outline" }
                : { ios: "pencil", android: "edit" }
            }
            size={16}
            tintColor={color.green}
          />
          <Text style={note.actionText}>{action}</Text>
        </Pressable>
      )}
      {((current && data!.streak > 0) || (!inline && previous)) && (
        <View style={note.footer}>
          {current && data!.streak > 0 && (
            <Text style={styles.hint}>
              함께 답한 날 · {data!.streak > 1 ? "연속 " : ""}
              {data!.streak}일
            </Text>
          )}
          {!inline && previous && (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="지난 질문 보기"
              style={note.history}
              onPress={() =>
                router.push({
                  pathname: "/questions",
                  params: { day: previous.day },
                })
              }
            >
              <Text style={note.link}>지난 질문</Text>
              <SymbolView
                name={{ ios: "chevron.right", android: "chevron_right" }}
                size={12}
                tintColor={color.muted}
              />
            </Pressable>
          )}
        </View>
      )}
      {open && (
        <Sheet
          title="우리의 하루 질문"
          onClose={() => {
            if (!busy) setOpen(false);
          }}
        >
          <Hint>{date}</Hint>
          <H>{question.prompt}</H>
          {question.answers.map((a) => (
            <View key={a.author} style={{ gap: 6 }}>
              <Text style={styles.bold}>{memberName(data!, a.author)}</Text>
              <P>{a.body}</P>
            </View>
          ))}
          {!question.unlocked && (
            <Hint>두 답변이 모두 모이면 상대의 답변도 열립니다.</Hint>
          )}
          {(current || !own) && (
            <>
              <Entry
                accessibilityLabel="이 질문에 대한 내 답"
                multiline
                placeholder="나의 이야기를 적어 보세요."
                value={draft}
                onChangeText={setDraft}
                maxLength={1200}
              />
              <Button
                disabled={busy || !draft.trim()}
                title={own ? "내 답 수정하기" : "내 답 저장하기"}
                onPress={() =>
                  void run(async () => {
                    await write(
                      "/answers",
                      { day: question.day, answer: draft },
                      "PUT",
                    );
                    setOpen(false);
                  })
                }
              />
            </>
          )}
        </Sheet>
      )}
    </View>
  );
}

const note = StyleSheet.create({
  header: {
    flexDirection: "row",
    alignItems: "center",
    flexWrap: "wrap",
    columnGap: 7,
    rowGap: 2,
  },
  label: { fontSize: 14, fontWeight: "600", color: color.green },
  date: {
    marginLeft: "auto",
    fontFamily: hand,
    fontSize: 20,
    color: color.muted,
  },
  action: {
    minHeight: 46,
    paddingHorizontal: 14,
    paddingVertical: 10,
    gap: 7,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: color.mint,
    borderRadius: radius.control,
  },
  actionText: {
    ...styles.bold,
    color: color.green,
    flexShrink: 1,
    textAlign: "center",
  },
  footer: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    columnGap: 8,
    marginVertical: -5,
  },
  history: {
    minHeight: 44,
    minWidth: 44,
    marginLeft: "auto",
    flexDirection: "row",
    alignItems: "center",
    gap: 3,
  },
  link: { fontSize: 14, color: color.muted, fontWeight: "500" },
});
