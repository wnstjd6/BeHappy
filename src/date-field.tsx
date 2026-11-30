import React, { useState } from "react";
import { Platform, Pressable, View } from "react-native";
import DateTimePicker from "@react-native-community/datetimepicker";
import { Text } from "./typography";
import { Button, color, styles } from "./ui";

// Days stay "YYYY-MM-DD" strings; build local dates so no time zone shifts them.
const toDate = (day: string) => {
  const [y, m, d] = day.split("-").map(Number);
  return new Date(y, m - 1, d);
};
const toDay = (date: Date) =>
  [date.getFullYear(), date.getMonth() + 1, date.getDate()]
    .map((v) => String(v).padStart(2, "0"))
    .join("-");
const week = "일월화수목금토";
export const spoken = (day: string) => {
  const date = toDate(day);
  return `${date.getFullYear()}년 ${date.getMonth() + 1}월 ${date.getDate()}일 (${week[date.getDay()]})`;
};

// Tap to open the system picker: a wheel for far-off days like birthdays,
// a calendar for days around now.
export function DateField({
  label,
  value,
  onChange,
  min,
  max,
  wheel,
  start,
  placeholder = "날짜 고르기",
}: {
  label?: string;
  value: string;
  onChange: (day: string) => void;
  min?: string;
  max?: string;
  wheel?: boolean;
  // Where an empty field's picker opens, e.g. a birthday decades back.
  start?: string;
  placeholder?: string;
}) {
  const [open, setOpen] = useState(false);
  const shown = /^\d{4}-\d{2}-\d{2}$/.test(value) ? value : "";
  return (
    <View style={{ gap: 6 }}>
      {!!label && <Text style={styles.bold}>{label}</Text>}
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={
          (label ?? "날짜") + ", " + (shown ? spoken(shown) : placeholder)
        }
        accessibilityHint="눌러서 날짜를 골라요"
        onPress={() => setOpen(!open)}
        style={[styles.input, { justifyContent: "center" }]}
      >
        <Text style={{ fontSize: 16, color: shown ? color.ink : color.muted }}>
          {shown ? spoken(shown) : placeholder}
        </Text>
      </Pressable>
      {open && (
        <DateTimePicker
          value={toDate(shown || start || max || toDay(new Date()))}
          mode="date"
          display={
            Platform.OS === "ios" ? (wheel ? "spinner" : "inline") : "default"
          }
          locale="ko-KR"
          accentColor={color.green}
          themeVariant="light"
          minimumDate={min ? toDate(min) : undefined}
          maximumDate={max ? toDate(max) : undefined}
          onDismiss={() => setOpen(false)}
          onValueChange={(_, date) => {
            // Android shows a dialog that closes itself; iOS stays inline.
            if (Platform.OS !== "ios") setOpen(false);
            onChange(toDay(date));
          }}
        />
      )}
    </View>
  );
}

// "14:30" strings; the wheel opens on a tap, and an optional time can be cleared.
export function TimeField({
  label,
  value,
  onChange,
  placeholder = "시간 고르기 (선택)",
}: {
  label: string;
  value: string;
  onChange: (time: string) => void;
  placeholder?: string;
}) {
  const [open, setOpen] = useState(false);
  const shown = /^([01]\d|2[0-3]):[0-5]\d$/.test(value) ? value : "";
  const at = new Date();
  if (shown)
    at.setHours(Number(shown.slice(0, 2)), Number(shown.slice(3)), 0, 0);
  else at.setHours(12, 0, 0, 0);
  const selectTime = (date: Date) => {
    const hour = String(date.getHours()).padStart(2, "0");
    const minute = String(date.getMinutes()).padStart(2, "0");
    onChange(hour + ":" + minute);
  };
  return (
    <View style={{ gap: 6 }}>
      <View style={{ flexDirection: "row", gap: 8 }}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={label + ", " + (shown || placeholder)}
          accessibilityHint="눌러서 시간을 골라요"
          onPress={() => setOpen(!open)}
          style={[styles.input, { flex: 1, justifyContent: "center" }]}
        >
          <Text
            style={{ fontSize: 16, color: shown ? color.ink : color.muted }}
          >
            {shown || placeholder}
          </Text>
        </Pressable>
        {!!shown && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={label + " 빼기"}
            onPress={() => {
              setOpen(false);
              onChange("");
            }}
            style={{
              minWidth: 64,
              minHeight: 48,
              justifyContent: "center",
              alignItems: "center",
            }}
          >
            <Text style={{ fontSize: 15, color: color.muted }}>빼기</Text>
          </Pressable>
        )}
      </View>
      {open && (
        <>
          <DateTimePicker
            value={at}
            mode="time"
            display={Platform.OS === "ios" ? "spinner" : "default"}
            locale="ko-KR"
            themeVariant="light"
            onDismiss={() => setOpen(false)}
            onValueChange={(_, date) => {
              if (Platform.OS !== "ios") setOpen(false);
              selectTime(date);
            }}
          />
          {Platform.OS === "ios" && (
            <Button
              secondary
              title="시간 선택 완료"
              onPress={() => {
                selectTime(at);
                setOpen(false);
              }}
            />
          )}
        </>
      )}
    </View>
  );
}
