import React, { useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { Text } from "./typography";
import { SymbolView } from "expo-symbols";
import { Steps } from "./steps";
import { router } from "expo-router";
import { keyForWrite, useRoom } from "./data";
import {
  Button,
  Card,
  H,
  Hint,
  color,
  hand,
  radius,
  styles,
  useSubmit,
} from "./ui";
import courses from "./courses.json";

export type Course = (typeof courses)[number];

export function randomCourse() {
  return courses[Math.floor(Math.random() * courses.length)];
}

export function useSendPlan() {
  const { write } = useRoom();
  return (course: Course) =>
    write("/plans", { ...course, request: keyForWrite() });
}

// Today's plan between the two: an answer for the partner, a wait for the sender.
export function PlanStatus() {
  const { data, write } = useRoom();
  const { busy, run } = useSubmit();
  if (!data) return null;
  const partner = data.members.find((m) => m.id !== data.me)?.name ?? "상대";
  const plan = data.plans.find(
    (p) => p.status === "pending" || p.status === "accepted",
  );
  if (!plan) return null;
  const steps = (
    <>
      {!!plan.area && <Hint>{plan.area}</Hint>}
      <Text style={styles.bold}>1　{plan.first}</Text>
      {!!plan.second && <Text style={styles.bold}>2　{plan.second}</Text>}
    </>
  );
  if (plan.status === "accepted") {
    const finish = (went: boolean) =>
      void run(async () => {
        const result = await write(
          "/plans/" + plan.id + "/done",
          { went },
          "PUT",
        );
        if (went)
          router.navigate({
            pathname: "/calendar",
            params: { day: result.day, review: result.dateId },
          });
      });
    return (
      <Card>
        <H>{plan.day === data.today ? "오늘 만나요" : plan.day + " 약속"}</H>
        {steps}
        <Button
          title="다녀왔어요"
          disabled={busy}
          onPress={() => finish(true)}
        />
        <Pressable
          accessibilityRole="button"
          disabled={busy}
          onPress={() => finish(false)}
          style={{
            minHeight: 44,
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <Text style={[styles.bold, { color: color.green }]}>못 갔어요</Text>
        </Pressable>
      </Card>
    );
  }
  if (plan.author === data.me)
    return (
      <Card>
        <H>{partner}님 답을 기다리는 중</H>
        {steps}
      </Card>
    );
  const answer = (accept: boolean) =>
    void run(() => write("/plans/" + plan.id, { accept }, "PUT"));
  return (
    <Card>
      <H>{partner}님이 오늘 보자고 해요</H>
      {steps}
      <Button title="좋아" disabled={busy} onPress={() => answer(true)} />
      <Button
        secondary
        title="다음에"
        disabled={busy}
        onPress={() => answer(false)}
      />
    </Card>
  );
}

export function PlanCard() {
  const { data } = useRoom();
  const send = useSendPlan();
  const { busy, run } = useSubmit();
  const [course, setCourse] = useState(randomCourse);
  if (!data) return null;
  if (data.plans.some((p) => p.status === "pending" || p.status === "accepted"))
    return <PlanStatus />;
  return (
    <View style={[styles.card, invite.card]}>
      <View style={styles.row}>
        <H>오늘 볼래?</H>
        <Text style={invite.area}>{course.area}</Text>
      </View>
      <Steps>
        {[course.first, course.second].map((stop) => (
          <Text key={stop} style={styles.text}>
            {stop}
          </Text>
        ))}
      </Steps>
      <View style={[styles.row, { gap: 8 }]}>
        <View style={{ flex: 1 }}>
          <Button
            title="이 코스로 보내기"
            disabled={busy}
            onPress={() => void run(async () => void (await send(course)))}
          />
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="다른 코스"
          onPress={() => setCourse(randomCourse())}
          style={invite.shuffle}
        >
          <SymbolView
            name={{ ios: "shuffle", android: "shuffle" }}
            size={18}
            tintColor={color.ink}
          />
        </Pressable>
      </View>
    </View>
  );
}

const invite = StyleSheet.create({
  // Dashed edge makes it read as a little invitation, not a letter.
  card: { borderStyle: "dashed", borderColor: color.green },
  area: {
    fontFamily: hand,
    fontSize: 22,
    color: color.green,
    transform: [{ rotate: "-3deg" }],
  },
  shuffle: {
    width: 48,
    height: 48,
    borderRadius: radius.control,
    borderWidth: 1,
    borderColor: color.line,
    backgroundColor: color.paper,
    alignItems: "center",
    justifyContent: "center",
  },
});
