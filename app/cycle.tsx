import React, { useState } from "react";
import { Alert, Pressable, StyleSheet, Switch, View } from "react-native";
import { Text } from "../src/typography";
import { useRoom } from "../src/data";
import { DateField, spoken } from "../src/date-field";
import { predict, startsOf } from "../src/cycle.ts";
import {
  Button,
  Card,
  H,
  Hint,
  Screen,
  color,
  radius,
  styles,
  useSubmit,
} from "../src/ui";

export default function Cycle() {
  const { data, write } = useRoom();
  const [other, setOther] = useState("");
  const { busy, run } = useSubmit();
  if (!data) return null;
  const mine = data.cycles.find((c) => c.member === data.me);
  const theirs = data.cycles.find((c) => c.member !== data.me);
  const partner = data.members.find((m) => m.id !== data.me)?.name ?? "상대";
  const starts = startsOf(mine?.data);
  const share = !!mine?.share;
  const p = predict(starts, data.today);
  const save = (next: string[], nextShare = share) =>
    run(() =>
      write(
        "/cycle",
        { data: JSON.stringify({ starts: next.sort() }), share: nextShare },
        "PUT",
      ),
    );
  const t = theirs && predict(startsOf(theirs.data), data.today);
  return (
    <Screen>
      <View style={ui.hero}>
        {!p ? (
          <>
            <Text style={ui.heroTitle}>아직 기록이 없어요</Text>
            <Text style={styles.text}>
              시작한 날을 넣으면 다음 예정일을 계산해 드려요.
            </Text>
          </>
        ) : p.during ? (
          <>
            <Text style={ui.heroLabel}>지금</Text>
            <Text style={ui.heroBig}>{p.during}일째</Text>
            <Text style={styles.text}>
              다음 예정일은 {spoken(p.next)}이에요.
            </Text>
          </>
        ) : (
          <>
            <Text style={ui.heroLabel}>다음 예정일까지</Text>
            <Text style={ui.heroBig}>{p.days ? "D−" + p.days : "오늘"}</Text>
            <Text style={styles.text}>
              {spoken(p.next)}, 평균 주기 {p.length}일
            </Text>
          </>
        )}
      </View>
      {starts.at(-1) !== data.today && (
        <Button
          title="오늘 시작했어요"
          disabled={busy}
          onPress={() => void save([...starts, data.today])}
        />
      )}
      <DateField
        label="다른 날 시작했다면"
        value={other}
        onChange={setOther}
        max={data.today}
        wheel
        placeholder="시작한 날 고르기"
      />
      {!!other && (
        <Button
          secondary
          title={spoken(other) + " 넣기"}
          disabled={busy || starts.includes(other)}
          onPress={() => {
            setOther("");
            void save([...starts, other]);
          }}
        />
      )}
      <Card>
        <View style={styles.row}>
          <View style={{ flex: 1, gap: 2 }}>
            <Text style={styles.bold}>{partner}님에게 알리기</Text>
            <Hint>
              켜면 {partner}님이 예정일과 그날을 알 수 있어요. 기록한 날짜
              목록은 보이지 않아요.
            </Hint>
          </View>
          <Switch
            accessibilityLabel={partner + "님에게 알리기"}
            value={share}
            disabled={busy || !starts.length}
            trackColor={{ true: color.green }}
            onValueChange={(v) => void save(starts, v)}
          />
        </View>
      </Card>
      {starts.length > 0 && (
        <Card>
          <H>기록한 날</H>
          {[...starts]
            .reverse()
            .slice(0, 6)
            .map((d, i) => (
              <Pressable
                key={d}
                accessibilityRole="button"
                accessibilityLabel={spoken(d) + " 기록 지우기"}
                onPress={() =>
                  Alert.alert(spoken(d) + " 기록을 지울까요?", undefined, [
                    { text: "취소", style: "cancel" },
                    {
                      text: "지우기",
                      style: "destructive",
                      onPress: () => void save(starts.filter((s) => s !== d)),
                    },
                  ])
                }
                style={[ui.row, i > 0 && ui.rule]}
              >
                <Text style={[styles.text, { flex: 1 }]}>{spoken(d)}</Text>
                <Hint>눌러서 지우기</Hint>
              </Pressable>
            ))}
        </Card>
      )}
      {t && (
        <Card>
          <H>{partner}님</H>
          <Text style={styles.text}>
            {t.during
              ? `지금 그날이에요 (${t.during}일째). 따뜻하게 챙겨 주세요.`
              : t.days <= 3
                ? `곧 그날이에요 (${t.days ? "D−" + t.days : "오늘"}). 미리 챙겨 주세요.`
                : `다음 예정일까지 ${t.days}일 남았어요.`}
          </Text>
        </Card>
      )}
      <Hint>
        기록은 이 기기에서 암호화돼서 서버도 읽을 수 없어요. 지난 기록의
        평균으로 계산한 예상이라 피임이나 의료 판단에는 쓰지 마세요.
      </Hint>
    </Screen>
  );
}

const ui = StyleSheet.create({
  hero: {
    backgroundColor: color.peach,
    borderRadius: radius.card,
    padding: 20,
    gap: 2,
  },
  heroLabel: { fontSize: 15, color: color.ink, fontWeight: "600" },
  heroBig: { fontSize: 40, fontWeight: "700", color: color.ink },
  heroTitle: { fontSize: 20, fontWeight: "700", color: color.ink },
  row: { minHeight: 48, flexDirection: "row", alignItems: "center", gap: 8 },
  rule: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: color.line,
  },
});
