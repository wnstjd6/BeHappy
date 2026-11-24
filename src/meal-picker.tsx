import React, { useEffect, useRef, useState } from "react";
import {
  AccessibilityInfo,
  Animated,
  Easing,
  Pressable,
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
  const [open, setOpen] = useState(false);
  const day = data?.today ?? dateKey(new Date());
  return (
    <>
      <Card>
        <View style={mealStyles.heading}>
          <SymbolView
            name={{ ios: "fork.knife", android: "restaurant" }}
            size={23}
            tintColor={color.green}
          />
          <H>오늘 뭐 먹을까요?</H>
        </View>
        <Hint>둘 중 한 명이라도 오늘 안 당기는 음식은 빼고 골라요.</Hint>
        <Button
          secondary
          title="식사 추천 열기"
          onPress={() => setOpen(true)}
        />
      </Card>
      {open && <MealSheet key={day} day={day} onClose={() => setOpen(false)} />}
    </>
  );
}

function MealSheet({ day, onClose }: { day: string; onClose: () => void }) {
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
    <Sheet
      title="식사 추천"
      onClose={() => {
        if (!busy) onClose();
      }}
    >
      <H>뭐가 당겨요?</H>
      <View style={mealStyles.chips}>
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
      </View>
      <H>오늘 안 당기는 건 뭐예요?</H>
      <Hint>
        {data
          ? "내가 빼고 싶은 음식이나 맛을 쉼표로 나눠 적어 주세요."
          : "두 분이 빼고 싶은 음식이나 맛을 쉼표로 나눠 적어 주세요. 지금은 이 기기에서 골라요."}
      </Hint>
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
      <Card>
        {pick ? (
          <>
            <MenuNote key={pick.name} flip={picked.current}>
              <Text style={mealStyles.stamp}>{pick.cuisine}</Text>
              <H>{pick.name}</H>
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
      </Card>
    </Sheet>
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
