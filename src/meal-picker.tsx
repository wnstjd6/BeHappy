import React, { useState } from "react";
import { Pressable, ScrollView, StyleSheet, View } from "react-native";
import { Text } from "./typography";
import { SymbolView } from "expo-symbols";
import { dateKey, memberName, useRoom } from "./data";
import { MealGame } from "./meal-game";
import { cuisines, mealKeywords, recommendMeals } from "./meals";
import {
  Button,
  Disclosure,
  Entry,
  H,
  Hint,
  color,
  styles,
  useSubmit,
  radius,
} from "./ui";

const shortcuts = ["매운 음식", "면", "튀김", "해산물"];

export function MealPicker() {
  const { data } = useRoom();
  const day = data?.today ?? dateKey(new Date());
  return (
    <View style={mealStyles.section}>
      <View style={mealStyles.heading}>
        <SymbolView
          name={{ ios: "fork.knife", android: "restaurant" }}
          size={23}
          tintColor={color.green}
        />
        <H>오늘 뭐 먹을까요?</H>
      </View>
      <MealSuggestion key={day} day={day} />
    </View>
  );
}

function MealSuggestion({ day }: { day: string }) {
  const { data, write } = useRoom();
  const { busy, run } = useSubmit();
  const [draft, setDraft] = useState<string | null>(null);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [want, setWant] = useState<string[]>([]);
  const own =
    data?.mealPreferences.find((p) => p.author === data.me)?.avoid ?? "";
  const partner = data?.mealPreferences.find((p) => p.author !== data.me);
  const input = draft ?? own;
  const { meals, unrecognized } = recommendMeals(
    [input, partner?.avoid ?? ""],
    want,
  );
  const names = meals.map((meal) => meal.name);
  const entries = mealKeywords(input);

  function change(text: string) {
    setDraft(text);
  }

  return (
    <>
      <View style={mealStyles.preferences}>
        <Disclosure
          label="안 당기는 음식 · 먹고 싶은 종류"
          expanded={filtersOpen}
          onPress={() => setFiltersOpen(!filtersOpen)}
        />
        {filtersOpen && (
          <View style={{ gap: 10 }}>
            <Entry
              label="오늘 안 당기는 건?"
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
                    <Text
                      style={[styles.hint, checked && mealStyles.checkedText]}
                    >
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
                      setWant(
                        checked ? want.filter((w) => w !== c) : [...want, c],
                      );
                    }}
                    style={[mealStyles.chip, checked && mealStyles.checked]}
                  >
                    <Text
                      style={[styles.hint, checked && mealStyles.checkedText]}
                    >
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
          </View>
        )}
        {!filtersOpen && (input.trim() || want.length > 0) ? (
          <Hint>
            {[
              input.trim() && `제외 · ${input.trim()}`,
              want.length > 0 && `먹고 싶은 종류 · ${want.join(", ")}`,
            ]
              .filter(Boolean)
              .join("  /  ")}
          </Hint>
        ) : null}
        {data && partner && (
          <Hint>
            {memberName(data, partner.author)}님이 오늘 빼고 싶은 음식 ·{" "}
            {partner.avoid}
          </Hint>
        )}
        {unrecognized.length > 0 && (
          <Hint>메뉴 목록에서 찾지 못한 표현 · {unrecognized.join(", ")}</Hint>
        )}
      </View>
      <MealGame names={names} />
    </>
  );
}

const mealStyles = StyleSheet.create({
  section: { gap: 10, paddingVertical: 6 },
  preferences: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderColor: color.line,
    gap: 6,
  },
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
