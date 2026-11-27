import React, { useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { MealWheel } from "./meal-wheel";
import { MealLadder } from "./meal-ladder";
import { drawMealOptions, minChoices, maxChoices } from "./meals";
import { Text } from "./typography";
import { color, Entry, Hint, radius, styles } from "./ui";

function SwitchPair({
  labels,
  second,
  select,
}: {
  labels: [string, string];
  second: boolean;
  select: (value: boolean) => void;
}) {
  return (
    <View style={s.switch}>
      {labels.map((label, i) => {
        const active = second === (i === 1);
        return (
          <Pressable
            key={label}
            accessibilityRole="button"
            accessibilityState={{ selected: active }}
            onPress={() => select(i === 1)}
            style={[s.segment, active && s.active]}
          >
            <Text
              style={[styles.bold, s.center, active && { color: color.green }]}
            >
              {label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

export function MealGame({ names }: { names: string[] }) {
  const [chosen, setCount] = useState(4);
  const [manual, setManual] = useState(false);
  const [ladder, setLadder] = useState(false);
  // More than five lanes make the ladder too dense to follow on a phone.
  const max = ladder ? 5 : maxChoices;
  const count = Math.min(chosen, max);
  const [values, setValues] = useState<string[]>(() =>
    Array(maxChoices).fill(""),
  );
  const options = values.slice(0, count).map((v) => v.trim());
  const filled = options.every(Boolean);
  const distinct = new Set(options).size === count;

  return (
    <View style={s.group}>
      <View style={[styles.row, { flexWrap: "wrap" }]}>
        <Text style={styles.bold}>메뉴 후보</Text>
        <View style={s.stepper}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="후보 한 개 줄이기"
            accessibilityState={{ disabled: count <= minChoices }}
            disabled={count <= minChoices}
            style={s.step}
            onPress={() => setCount(Math.max(minChoices, count - 1))}
          >
            <Text style={[styles.heading, count <= minChoices && s.dim]}>
              −
            </Text>
          </Pressable>
          <Text accessibilityLabel={"후보 " + count + "개"} style={styles.bold}>
            {count}개
          </Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="후보 한 개 늘리기"
            accessibilityState={{ disabled: count >= max }}
            disabled={count >= max}
            style={s.step}
            onPress={() => setCount(Math.min(max, count + 1))}
          >
            <Text style={[styles.heading, count >= max && s.dim]}>＋</Text>
          </Pressable>
        </View>
      </View>
      <SwitchPair
        labels={["추천 메뉴", "직접 입력"]}
        second={manual}
        select={setManual}
      />
      {manual && (
        <View style={{ gap: 6 }}>
          {values.slice(0, count).map((value, i) => (
            <View key={i} style={s.inputRow}>
              <Text style={s.number}>{i + 1}</Text>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Entry
                  accessibilityLabel={`후보 ${i + 1} 이름`}
                  placeholder={`후보 ${i + 1} 입력`}
                  value={value}
                  maxLength={30}
                  returnKeyType="done"
                  onChangeText={(text) =>
                    setValues((old) => old.map((v, j) => (j === i ? text : v)))
                  }
                />
              </View>
            </View>
          ))}
        </View>
      )}
      {manual ? (
        <>
          <SwitchPair
            labels={["룰렛", "사다리"]}
            second={ladder}
            select={setLadder}
          />
          {filled && distinct ? (
            <Play
              key={JSON.stringify(options)}
              options={options}
              ladder={ladder}
            />
          ) : (
            <Hint>
              {filled
                ? "후보 이름을 서로 다르게 적어 주세요."
                : `후보 ${count}개를 채우면 시작할 수 있어요.`}
            </Hint>
          )}
        </>
      ) : (
        <SuggestedRound
          key={JSON.stringify(names)}
          names={names}
          count={count}
          ladder={ladder}
          select={setLadder}
        />
      )}
    </View>
  );
}

function SuggestedRound({
  names,
  count,
  ladder,
  select,
}: {
  names: string[];
  count: number;
  ladder: boolean;
  select: (value: boolean) => void;
}) {
  // One ordered pool; changing the count adds or drops from its end only.
  const [pool, setPool] = useState(() => drawMealOptions(names, maxChoices));
  const options = pool.slice(0, count);
  return (
    <>
      {options.length > 0 && (
        <View style={s.list}>
          {options.map((value, i) => (
            <Text key={value} style={styles.text}>
              {i + 1}. {value}
            </Text>
          ))}
        </View>
      )}
      {names.length > count && (
        <Pressable
          accessibilityRole="button"
          style={s.replace}
          onPress={() => setPool(drawMealOptions(names, maxChoices, options))}
        >
          <Text style={[styles.bold, { color: color.green }]}>후보 바꾸기</Text>
        </Pressable>
      )}
      <SwitchPair labels={["룰렛", "사다리"]} second={ladder} select={select} />
      {options.length === count ? (
        <Play key={JSON.stringify(options)} options={options} ladder={ladder} />
      ) : (
        <Hint>
          {options.length
            ? `조건에 맞는 메뉴는 ${options.length}개예요. `
            : "조건에 맞는 메뉴가 없어요. "}
          조건을 바꾸거나 후보를 직접 입력해 주세요.
        </Hint>
      )}
    </>
  );
}

function Play({ options, ladder }: { options: string[]; ladder: boolean }) {
  return ladder ? (
    <MealLadder options={options} />
  ) : (
    <MealWheel options={options} />
  );
}

const s = StyleSheet.create({
  group: { gap: 10 },
  switch: {
    flexDirection: "row",
    gap: 3,
    padding: 3,
    borderRadius: radius.control,
    backgroundColor: color.faint,
  },
  segment: {
    flex: 1,
    minHeight: 44,
    justifyContent: "center",
    paddingHorizontal: 6,
    paddingVertical: 4,
    borderRadius: radius.photo,
  },
  active: { backgroundColor: color.paper },
  center: { textAlign: "center" },
  stepper: { flexDirection: "row", alignItems: "center", gap: 5 },
  step: {
    width: 44,
    minHeight: 44,
    alignItems: "center",
    justifyContent: "center",
  },
  dim: { color: color.line },
  list: { flexDirection: "row", flexWrap: "wrap", columnGap: 16, rowGap: 4 },
  replace: {
    alignSelf: "flex-end",
    minHeight: 44,
    justifyContent: "center",
    paddingHorizontal: 4,
  },
  inputRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  number: {
    color: color.green,
    fontSize: 15,
    fontWeight: "600",
    minWidth: 18,
    textAlign: "center",
  },
});
