import React, { useState } from "react";
import { Alert, Pressable, StyleSheet, Switch, View } from "react-native";
import { Text } from "../src/typography";
import { router } from "expo-router";
import { useRoom } from "../src/data";
import { deviceKey, isProtected } from "../src/private-content";
import { DateField, spoken } from "../src/date-field";
import {
  cycleSummary,
  sharedForecast,
  predict,
  recordOf,
  type CycleRecord,
} from "../src/cycle.ts";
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
  const { data, write, token } = useRoom();
  const [other, setOther] = useState("");
  // Only someone who chooses to track sees the record buttons; no gender is assumed.
  const [opted, setOpted] = useState(false);
  const { busy, run } = useSubmit();
  if (!data) return null;
  const mine = data.cycles.find((c) => c.member === data.me);
  const theirs = data.cycles.find((c) => c.member !== data.me);
  const partner = data.members.find((m) => m.id !== data.me)?.name ?? "상대";
  const record = recordOf(mine?.data);
  const { starts } = record;
  const share = !!mine?.share;
  const p = predict(record, data.today);
  const save = (next: Partial<CycleRecord>, nextShare = share) =>
    run(() => {
      const updated = {
        starts: [...(next.starts ?? starts)].sort(),
        ends: [...(next.ends ?? record.ends)].sort(),
      };
      if (nextShare && !data.privacy?.cycleSummary)
        throw Error("서버 업데이트 후 공유를 켤 수 있어요.");
      const summary = nextShare ? cycleSummary(updated, data.today) : null;
      return write(
        "/cycle",
        { data: JSON.stringify(updated), share: !!summary, summary },
        "PUT",
      );
    });
  const t = sharedForecast(theirs?.summary, data.today);
  const tracking = opted || !!mine;
  // An encrypted room needs this phone's key before anything can be saved.
  const locked =
    isProtected(token) && !(deviceKey(token) && data.privacy?.fingerprint);
  const short = (d: string) =>
    `${Number(d.slice(5, 7))}월 ${Number(d.slice(8))}일`;
  const when = (x: { from: string; to: string; next: string }) =>
    x.from === x.to ? spoken(x.next) : `${short(x.from)} ~ ${short(x.to)}쯤`;
  return (
    <Screen>
      {t && (
        <Card>
          <H>{partner}님</H>
          <Text style={styles.text}>
            {t.during
              ? `지금 그날이에요. 따뜻하게 챙겨 주세요.`
              : t.days <= 3
                ? `곧 그날이에요 (${t.days ? "D−" + t.days : "오늘"}). 미리 챙겨 주세요.`
                : `다음 예정일은 ${when(t)}이에요.`}
          </Text>
        </Card>
      )}
      {tracking ? (
        <>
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
                  보통 {p.periodLength}일쯤 이어져요. 다음은 {when(p)}.
                </Text>
              </>
            ) : (
              <>
                <Text style={ui.heroLabel}>다음 예정일까지</Text>
                <Text style={ui.heroBig}>
                  {p.days ? "D−" + p.days : "오늘"}
                </Text>
                <Text style={styles.text}>{when(p)}</Text>
                <Text style={styles.text}>
                  평균 주기 {p.length}일, 생리 {p.periodLength}일
                </Text>
              </>
            )}
          </View>
          {p?.irregular && (
            <Hint>
              주기가 일주일 넘게 들쑥날쑥해서 예상 범위를 넓게 잡았어요.
              정확도가 낮을 수 있어요.
            </Hint>
          )}
          {locked && (
            <Card>
              <Text style={styles.bold}>
                이 기기는 아직 암호화 열쇠가 연결되지 않았어요
              </Text>
              <Hint>열쇠를 연결해야 기록을 저장할 수 있어요.</Hint>
              <Button
                title="열쇠 연결하러 가기"
                onPress={() => router.push("/settings")}
              />
            </Card>
          )}
          {!locked && !!p?.during && (
            <Button
              secondary
              title="오늘 끝났어요"
              disabled={busy}
              onPress={() => void save({ ends: [...record.ends, data.today] })}
            />
          )}
          {!locked && starts.at(-1) !== data.today && (
            <Button
              title="오늘 시작했어요"
              disabled={busy}
              onPress={() => void save({ starts: [...starts, data.today] })}
            />
          )}
          {!locked && (
            <DateField
              label="다른 날 시작했다면"
              value={other}
              onChange={setOther}
              max={data.today}
              wheel
              placeholder="시작한 날 고르기"
            />
          )}
          {!locked && !!other && (
            <Button
              secondary
              title={spoken(other) + " 넣기"}
              disabled={busy || starts.includes(other)}
              onPress={() => {
                setOther("");
                void save({ starts: [...starts, other] });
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
                disabled={busy || (!share && (locked || !starts.length))}
                trackColor={{ true: color.green }}
                onValueChange={(v) => {
                  if (v) void save({}, true);
                  else if (data.privacy?.cycleSummary)
                    void run(() => write("/cycle/summary", {}, "DELETE"));
                  else if (!locked) void save({}, false);
                  else Alert.alert("공유를 끄려면 서버 업데이트가 필요해요.");
                }}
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
                          onPress: () =>
                            void save({
                              starts: starts.filter((s) => s !== d),
                            }),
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
        </>
      ) : (
        <>
          {!t && (
            <Hint>
              생리 주기를 기록하는 사람이 알려 주면 여기서 예정일을 볼 수
              있어요.
            </Hint>
          )}
          <Button
            secondary
            title="내 주기 기록하기"
            onPress={() => setOpted(true)}
          />
        </>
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
