import React, { useState } from "react";
import { Text } from "react-native";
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
  styles,
  useSubmit,
} from "../../src/ui";
const ideas = [
  ["동네 카페", "가까운 공원 산책"],
  ["따뜻한 점심", "동네 서점 구경"],
  ["작은 빵집", "마음에 드는 골목에서 사진 찍기"],
  ["디저트 가게", "소품 가게 둘러보기"],
];
export default function Dates() {
  const { data, write } = useRoom(),
    { busy, run } = useSubmit();
  const [cursor, setCursor] = useState(0),
    [edit, setEdit] = useState(false),
    [first, setFirst] = useState(""),
    [second, setSecond] = useState(""),
    [request, setRequest] = useState("");
  if (!data) return null;
  const saved = data.photos.filter((p) => p.saved && p.place),
    fallback = ideas[cursor % ideas.length];
  const place = saved.length ? saved[cursor % saved.length].place : fallback[0];
  return (
    <Screen>
      <Title>일단 만나</Title>
      <Hint>
        {saved.length
          ? "‘같이 가자’에 담은 장소에서 시작해요."
          : "아직 찜한 장소가 없어요. 아래 아이디어로 시작해 보세요."}
      </Hint>
      <Card green>
        <H>오늘의 데이트 코스</H>
        <Text style={styles.bold}>1　{place}</Text>
        <Text style={styles.bold}>2　{fallback[1]}</Text>
        <Button
          secondary
          title="다른 코스 보기"
          onPress={() => setCursor(cursor + 1)}
        />
      </Card>
      <Button
        title="이 코스로 데이트 기록하기"
        onPress={() => {
          setFirst(place);
          setSecond(fallback[1]);
          setRequest(keyForWrite());
          setEdit(true);
        }}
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
                await write("/dates", { first, second, request });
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
