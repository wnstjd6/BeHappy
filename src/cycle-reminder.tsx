import { useEffect, useRef } from "react";
import * as Notifications from "expo-notifications";
import { request, useRoom } from "./data";
import { cycleSummary, predict, recordOf, sharedForecast } from "./cycle.ts";
import { shift } from "./milestones.ts";

// Local, on-device reminders two days ahead at 9 a.m.; the server never sees the dates.
export function CycleReminder() {
  const { data, token } = useRoom();
  const own = data?.cycles.find((c) => c.member === data.me);
  const forecast =
    data && own?.share && own.summary
      ? cycleSummary(recordOf(own.data), data.today)
      : null;
  const previous = own?.previous;
  useEffect(() => {
    if (forecast && previous && forecast !== own?.summary) {
      void request("/cycle/summary", token, "PUT", {
        summary: forecast,
        previous,
      }).catch(() => {});
    }
  }, [forecast, previous, own?.summary, token]);
  const jobs = useRef(Promise.resolve());
  const plan = data
    ? data.cycles
        .map((c) => {
          const mine = c.member === data.me;
          const p = mine
            ? predict(recordOf(c.data), data.today)
            : sharedForecast(c.summary, data.today);
          if (!p) return null;
          return {
            id: mine ? "cycle-mine" : "cycle-partner",
            day: shift(p.from, -2),
            title: "BeHappy",
            body: "오늘 챙길 일이 있어요.",
          };
        })
        .filter((r) => r !== null)
    : [];
  const key = JSON.stringify(plan);
  useEffect(() => {
    let current = true;
    jobs.current = jobs.current
      .then(async () => {
        // Never asks here; only schedules when alerts are already allowed.
        if (!(await Notifications.getPermissionsAsync()).granted) return;
        for (const id of ["cycle-mine", "cycle-partner"])
          await Notifications.cancelScheduledNotificationAsync(id);
        for (const r of JSON.parse(key) as typeof plan) {
          const [y, m, d] = r.day.split("-").map(Number);
          const at = new Date(y, m - 1, d, 9);
          if (!current || at <= new Date()) continue;
          await Notifications.scheduleNotificationAsync({
            identifier: r.id,
            content: { title: r.title, body: r.body, data: { path: "/cycle" } },
            trigger: {
              type: Notifications.SchedulableTriggerInputTypes.DATE,
              date: at,
            },
          });
        }
      })
      .catch(() => {});
    return () => {
      current = false;
    };
  }, [key]);
  return null;
}
