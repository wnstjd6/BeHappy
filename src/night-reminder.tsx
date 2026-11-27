import React, { useEffect, useState } from "react";
import { Platform, Pressable, View } from "react-native";
import * as Notifications from "expo-notifications";
import { Button, Disclosure, Entry, Hint, styles, useSubmit } from "./ui";
import { Text } from "./typography";

const days = ["일", "월", "화", "수", "목", "금", "토"];
const prefix = "behappy-night-";
const scheduled = async () =>
  (await Notifications.getAllScheduledNotificationsAsync()).filter((n) =>
    n.identifier.startsWith(prefix),
  );
export function NightReminder() {
  const [expanded, setExpanded] = useState(false),
    [selected, select] = useState<number[]>([1, 2, 3, 4, 5, 6, 7]),
    [time, setTime] = useState("22:00"),
    [enabled, setEnabled] = useState(false);
  const { busy, run } = useSubmit();
  useEffect(() => {
    let current = true;
    void scheduled()
      .then((items) => {
        if (!current || !items.length) return;
        setEnabled(true);
        select(
          items
            .map((i) => Number(i.content.data?.weekday))
            .filter((d) => d >= 1 && d <= 7),
        );
        setTime(String(items[0].content.data?.time ?? "22:00"));
      })
      .catch(() => {});
    return () => {
      current = false;
    };
  }, []);
  async function save(off = false) {
    const old = await scheduled();
    if (off) {
      for (const n of old)
        await Notifications.cancelScheduledNotificationAsync(n.identifier);
      setEnabled(false);
      return;
    }
    if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(time) || !selected.length)
      throw Error("요일과 시간을 확인해 주세요.");
    if (Platform.OS === "android")
      await Notifications.setNotificationChannelAsync("night", {
        name: "밤편지 시간",
        importance: Notifications.AndroidImportance.DEFAULT,
      });
    if (!(await Notifications.requestPermissionsAsync()).granted)
      throw Error("휴대폰 설정에서 알림을 허용해 주세요.");
    const [hour, minute] = time.split(":").map(Number);
    const keep = selected.map((d) => prefix + d + "-" + hour + "-" + minute);
    const added: string[] = [];
    try {
      for (const [i, weekday] of selected.entries()) {
        if (old.some((n) => n.identifier === keep[i])) continue;
        added.push(
          await Notifications.scheduleNotificationAsync({
            identifier: keep[i],
            content: {
              title: "밤편지 시간이에요",
              body: "오늘 전하고 싶은 말이 있나요?",
              data: { path: "/?write=letter", time, weekday },
            },
            trigger: {
              type: Notifications.SchedulableTriggerInputTypes.WEEKLY,
              weekday,
              hour,
              minute,
              channelId: "night",
            },
          }),
        );
      }
    } catch (e) {
      await Promise.all(
        added.map((id) => Notifications.cancelScheduledNotificationAsync(id)),
      );
      throw e;
    }
    for (const n of old)
      if (!keep.includes(n.identifier))
        await Notifications.cancelScheduledNotificationAsync(n.identifier);
    setEnabled(true);
    setExpanded(false);
  }
  return (
    <View>
      <Disclosure
        label={"내 밤편지 시간 · " + (enabled ? "켜짐" : "꺼짐")}
        expanded={expanded}
        onPress={() => setExpanded(!expanded)}
      />
      {expanded && (
        <View style={{ gap: 8 }}>
          <Hint>선택한 요일에 이 휴대폰에서만 알려줘요.</Hint>
          <View style={[styles.row, { flexWrap: "wrap" }]}>
            {days.map((d, i) => (
              <Pressable
                key={d}
                accessibilityRole="checkbox"
                accessibilityState={{ checked: selected.includes(i + 1) }}
                accessibilityLabel={d + "요일"}
                onPress={() =>
                  select((old) =>
                    old.includes(i + 1)
                      ? old.filter((n) => n !== i + 1)
                      : [...old, i + 1],
                  )
                }
                style={{
                  minWidth: 44,
                  minHeight: 44,
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                <Text style={styles.text}>
                  {selected.includes(i + 1) ? "✓ " : ""}
                  {d}
                </Text>
              </Pressable>
            ))}
          </View>
          <Entry
            label="알림 시간"
            placeholder="22:00"
            value={time}
            onChangeText={setTime}
            maxLength={5}
          />
          <Button
            title="이 시간에 알려줘요"
            disabled={busy}
            onPress={() => void run(() => save())}
          />
          {enabled && (
            <Button
              secondary
              title="밤편지 알림 끄기"
              disabled={busy}
              onPress={() => void run(() => save(true))}
            />
          )}
        </View>
      )}
    </View>
  );
}
