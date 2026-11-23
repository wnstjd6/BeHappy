import React, { useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text } from "react-native";
import { router } from "expo-router";
import { keyForWrite, useRoom } from "../../src/data";
import { Conversation } from "../../src/conversation";
import { MealPicker } from "../../src/meal-picker";
import {
  Button,
  Card,
  Entry,
  H,
  Hint,
  Screen,
  Sheet,
  Title,
  color,
  radius,
  styles,
  useSubmit,
} from "../../src/ui";
import courses from "../../src/courses.json";
import { PlanStatus, useSendPlan } from "../../src/plan";

const areas = [...new Set(courses.map((c) => c.area))];
export default function Dates() {
  const { data, write } = useRoom(),
    { busy, run } = useSubmit(),
    send = useSendPlan();
  const [cursor, setCursor] = useState(() =>
      Math.floor(Math.random() * courses.length),
    ),
    [area, setArea] = useState<string | null>(null),
    [edit, setEdit] = useState(false),
    [first, setFirst] = useState(""),
    [second, setSecond] = useState(""),
    [request, setRequest] = useState("");
  if (!data) return null;
  const upcoming = data.itineraries.filter((i) => i.day >= data.today);
  const saved = data.photos.filter((p) => p.saved && p.place),
    list = area ? courses.filter((c) => c.area === area) : courses,
    course = list[cursor % list.length],
    fromSaved = !area && saved.length > 0;
  const place = fromSaved ? saved[cursor % saved.length].place : course.first;
  return (
    <Screen>
      <Title>일단 만나</Title>
      <PlanStatus />
      <Hint>
        {fromSaved
          ? "‘같이 가자’에 담은 장소에서 시작해요."
          : "가고 싶은 지역을 골라 코스를 넘겨 보세요."}
      </Hint>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={{ gap: 8 }}
      >
        {[null, ...areas].map((a) => (
          <Pressable
            key={a ?? "all"}
            accessibilityRole="radio"
            accessibilityState={{ checked: area === a }}
            onPress={() => {
              setArea(a);
              setCursor(0);
            }}
            style={[chip.base, area === a && chip.on]}
          >
            <Text style={[styles.bold, area === a && { color: color.paper }]}>
              {a ?? "전체"}
            </Text>
          </Pressable>
        ))}
      </ScrollView>
      <Card>
        <H>오늘의 데이트 코스</H>
        {!fromSaved && <Hint>{course.area}</Hint>}
        <Text style={styles.bold}>1　{place}</Text>
        <Text style={styles.bold}>2　{course.second}</Text>
        <Button
          secondary
          title="다른 코스 보기"
          onPress={() => setCursor(cursor + 1)}
        />
      </Card>
      <Button
        title="이 코스로 오늘 볼래?"
        disabled={busy}
        onPress={() =>
          void run(async () => {
            await send({
              area: fromSaved ? "" : course.area,
              first: place,
              second: course.second,
            });
          })
        }
      />
      <Button
        secondary
        title="바로 데이트 기록하기"
        onPress={() => {
          setFirst(place);
          setSecond(course.second);
          setRequest(keyForWrite());
          setEdit(true);
        }}
      />
      <Card>
        <H>함께 짜는 코스</H>
        {upcoming.length ? (
          upcoming.map((i) => (
            <Pressable
              key={i.id}
              accessibilityRole="button"
              accessibilityLabel={i.day + " " + i.title + " 코스 보기"}
              onPress={() =>
                router.push({ pathname: "/itinerary", params: { id: i.id } })
              }
              style={{ minHeight: 44, justifyContent: "center", gap: 2 }}
            >
              <Text style={styles.bold}>{i.title}</Text>
              <Text style={styles.text}>
                {i.day}, {i.stops.length}곳
              </Text>
            </Pressable>
          ))
        ) : (
          <Hint>
            계획하고 싶은 날엔 시간과 장소를 미리 짜 두고 둘이 같이 봐요.
          </Hint>
        )}
        <Button
          secondary
          title="코스 짜기"
          onPress={() => router.push("/itinerary")}
        />
      </Card>
      <Button
        secondary
        title={`우리 데이트 지도 (${data.dates.length})`}
        onPress={() => router.push("/date-map")}
      />
      <MealPicker />
      <Conversation
        first={data.members.find((m) => m.id === data.me)?.name}
        second={data.members.find((m) => m.id !== data.me)?.name}
      />
      {edit && (
        <Sheet
          title="데이트 기록"
          onClose={() => {
            if (!busy) setEdit(false);
          }}
        >
          <Hint>실제로 방문한 장소 이름으로 바꿔 저장할 수 있어요.</Hint>
          <Entry
            accessibilityLabel="첫 장소"
            value={first}
            onChangeText={setFirst}
            maxLength={80}
          />
          <Entry
            accessibilityLabel="다음 장소"
            value={second}
            onChangeText={setSecond}
            maxLength={80}
          />
          <Button
            title="오늘 기록에 저장"
            disabled={busy || !first.trim()}
            onPress={() =>
              void run(async () => {
                await write("/dates", {
                  first,
                  second,
                  request,
                  area: fromSaved ? "" : course.area,
                });
                setEdit(false);
                router.navigate({
                  pathname: "/calendar",
                  params: { day: data.today },
                });
              })
            }
          />
        </Sheet>
      )}
    </Screen>
  );
}

const chip = StyleSheet.create({
  base: {
    minHeight: 44,
    paddingHorizontal: 14,
    justifyContent: "center",
    borderRadius: radius.control,
    borderWidth: 1,
    borderColor: color.line,
    backgroundColor: color.paper,
  },
  on: { backgroundColor: color.green, borderColor: color.green },
});
