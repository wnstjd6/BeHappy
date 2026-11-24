import React, { useEffect, useRef, useState } from "react";
import {
  AccessibilityInfo,
  Animated,
  Easing,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { SymbolView } from "expo-symbols";
import { dateKey, memberName, useRoom } from "./data";
import { cuisines, mealKeywords, recommendMeals } from "./meals";
import {
  Button,
  Card,
  Entry,
  H,
  Hint,
  Sheet,
  color,
  hand,
  styles,
  useSubmit,
  radius,
} from "./ui";

const shortcuts = ["매운 음식", "면", "튀김", "해산물"];

export function MealPicker() {
  const { data } = useRoom();
  const day = data?.today ?? dateKey(new Date());
  return (
    <Card>
      <View style={mealStyles.heading}>
        <SymbolView
          name={{ ios: "fork.knife", android: "restaurant" }}
          size={23}
          tintColor={color.green}
        />
        <H>오늘 뭐 먹을까요?</H>
      </View>
      <MealSheet key={day} day={day} />
    </Card>
  );
}

function MealSheet({ day }: { day: string }) {
  const { data, write } = useRoom();
  const { busy, run } = useSubmit();
  const [draft, setDraft] = useState<string | null>(null);
  const [offset, setOffset] = useState(0);
  const [want, setWant] = useState<string[]>([]);
  // The note only flips after the first pick, when a choice changes it.
  const picked = useRef(false);
  useEffect(() => {
    picked.current = true;
  });
  const own =
    data?.mealPreferences.find((p) => p.author === data.me)?.avoid ?? "";
  const partner = data?.mealPreferences.find((p) => p.author !== data.me);
  const input = draft ?? own;
  const { meals, unrecognized } = recommendMeals(
    [input, partner?.avoid ?? ""],
    want,
  );
  const dayNumber = Math.floor(Date.parse(day + "T12:00:00Z") / 86400000);
  const pick = meals.length ? meals[(dayNumber + offset) % meals.length] : null;
  const entries = mealKeywords(input);

  function change(text: string) {
    setDraft(text);
    setOffset(0);
  }

  return (
    <>
      <Text style={styles.bold}>오늘 안 당기는 건?</Text>
      <Entry
        accessibilityLabel="오늘 안 당기는 음식"
        placeholder="예를 들면 매운 음식, 돈가스"
        maxLength={120}
        value={input}
        onChangeText={change}
        editable={!busy}
        returnKeyType="done"
      />
      <View style={mealStyles.chips}>
        {shortcuts.map((tag) => {
          const checked = entries.includes(tag);
          const next = (
            checked ? entries.filter((s) => s !== tag) : [...entries, tag]
          ).join(", ");
          const disabled = busy || next.length > 120;
          return (
            <Pressable
              key={tag}
              accessibilityRole="checkbox"
              accessibilityLabel={tag}
              accessibilityState={{ checked, disabled }}
              disabled={disabled}
              onPress={() => change(next)}
              style={[mealStyles.chip, checked && mealStyles.checked]}
            >
              <Text style={[styles.hint, checked && mealStyles.checkedText]}>
                {checked ? "✓ " : ""}
                {tag}
              </Text>
            </Pressable>
          );
        })}
      </View>
      <Text style={styles.bold}>당기는 종류</Text>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={{ gap: 8 }}
      >
        {cuisines.map((c) => {
          const checked = want.includes(c);
          return (
            <Pressable
              key={c}
              accessibilityRole="checkbox"
              accessibilityLabel={c}
              accessibilityState={{ checked }}
              onPress={() => {
                setWant(checked ? want.filter((w) => w !== c) : [...want, c]);
                setOffset(0);
              }}
              style={[mealStyles.chip, checked && mealStyles.checked]}
            >
              <Text style={[styles.hint, checked && mealStyles.checkedText]}>
                {checked ? "✓ " : ""}
                {c}
              </Text>
            </Pressable>
          );
        })}
      </ScrollView>
      {data && input.trim() !== own && (
        <Button
          secondary
          title={
            busy
              ? "저장하는 중…"
              : input.trim()
                ? "내 선택을 상대와 공유하기"
                : "내 제외 조건 지우기"
          }
          disabled={busy}
          onPress={() =>
            void run(async () => {
              await write(
                "/meal-preference",
                { day, avoid: input.trim() },
                "PUT",
              );
              setDraft(input.trim());
            })
          }
        />
      )}
      {data && partner && (
        <Hint>
          {memberName(data, partner.author)}님이 오늘 빼고 싶은 음식 ·{" "}
          {partner.avoid}
        </Hint>
      )}
      {unrecognized.length > 0 && (
        <Hint>메뉴 목록에서 찾지 못한 표현 · {unrecognized.join(", ")}</Hint>
      )}
      <View style={{ gap: 10 }}>
        {pick ? (
          <>
            <MenuNote key={pick.name} flip={picked.current}>
              <Text style={mealStyles.stamp}>{pick.cuisine}</Text>
              <Text style={mealStyles.menu}>{pick.name}</Text>
            </MenuNote>
            {meals.length > 1 ? (
              <Button
                secondary
                title="다른 메뉴 보기"
                onPress={() => setOffset((n) => n + 1)}
              />
            ) : (
              <Hint>두 분의 조건에 맞는 메뉴가 한 가지예요.</Hint>
            )}
          </>
        ) : (
          <>
            <H>오늘은 조건에 맞는 메뉴가 없어요</H>
            <Hint>
              {want.length
                ? "당기는 종류를 더 고르거나 제외 조건을 줄여 보세요."
                : "다시 먹어도 괜찮은 음식이 있다면 위에서 제외 조건을 줄여 보세요."}
            </Hint>
          </>
        )}
      </View>
    </>
  );
}

function MenuNote({
  flip,
  children,
}: {
  flip: boolean;
  children: React.ReactNode;
}) {
  const v = useRef(new Animated.Value(flip ? 0 : 1)).current;
  useEffect(() => {
    if (!flip) return;
    void AccessibilityInfo.isReduceMotionEnabled().then((still) =>
      still
        ? v.setValue(1)
        : Animated.timing(v, {
            toValue: 1,
            duration: 280,
            easing: Easing.out(Easing.cubic),
            useNativeDriver: true,
          }).start(),
    );
  }, []);
  return (
    <Animated.View
      style={[
        mealStyles.note,
        {
          opacity: v,
          transform: [
            {
              translateX: v.interpolate({
                inputRange: [0, 1],
                outputRange: [36, 0],
              }),
            },
            {
              rotate: v.interpolate({
                inputRange: [0, 1],
                outputRange: ["5deg", "-1deg"],
              }),
            },
          ],
        },
      ]}
    >
      {children}
    </Animated.View>
  );
}

const mealStyles = StyleSheet.create({
  note: {
    backgroundColor: color.cream,
    borderRadius: radius.photo,
    borderWidth: 1,
    borderColor: color.line,
    paddingHorizontal: 16,
    paddingVertical: 14,
    gap: 2,
  },
  stamp: { fontFamily: hand, fontSize: 21, color: color.green },
  menu: { fontSize: 28, fontWeight: "800", color: color.ink },
  heading: { flexDirection: "row", alignItems: "center", gap: 10 },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  chip: {
    borderRadius: radius.control,
    borderWidth: 1,
    borderColor: color.line,
    backgroundColor: color.paper,
    paddingHorizontal: 14,
    minHeight: 44,
    justifyContent: "center",
  },
  checked: { backgroundColor: color.green },
  checkedText: { color: color.paper, fontWeight: "600" },
});
