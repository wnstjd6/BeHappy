import { useEffect } from "react";
import * as Notifications from "expo-notifications";
import { useRoom } from "./data";
import { predict, startsOf } from "./cycle.ts";
import { shift } from "./milestones.ts";

// Local, on-device reminders two days ahead at 9 a.m.; the server never sees the dates.
export function CycleReminder() {
  const { data } = useRoom();
  const plan = data
    ? data.cycles
        .map((c) => {
          const p = predict(startsOf(c.data), data.today);
          if (!p) return null;
          const name = data.members.find((m) => m.id === c.member)?.name;
          const mine = c.member === data.me;
          return {
            id: mine ? "cycle-mine" : "cycle-partner",
            day: shift(p.next, -2),
            title: mine
              ? "이틀 뒤쯤 시작할 것 같아요"
              : `곧 ${name}님 그날이에요`,
            body: mine
              ? "미리 챙겨 두세요."
              : "이틀 뒤쯤이에요. 따뜻하게 챙겨 주세요.",
          };
        })
        .filter((r) => r !== null)
    : [];
  const key = JSON.stringify(plan);
  useEffect(() => {
    void (async () => {
      // Never asks here; only schedules when alerts are already allowed.
      if (!(await Notifications.getPermissionsAsync()).granted) return;
      for (const id of ["cycle-mine", "cycle-partner"])
        await Notifications.cancelScheduledNotificationAsync(id);
      for (const r of JSON.parse(key) as typeof plan) {
        const [y, m, d] = r.day.split("-").map(Number);
        const at = new Date(y, m - 1, d, 9);
        if (at <= new Date()) continue;
        await Notifications.scheduleNotificationAsync({
          identifier: r.id,
          content: { title: r.title, body: r.body, data: { path: "/cycle" } },
          trigger: {
            type: Notifications.SchedulableTriggerInputTypes.DATE,
            date: at,
          },
        });
      }
    })().catch(() => {});
  }, [key]);
  return null;
}
