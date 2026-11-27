import { Platform, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { NativeTabs } from "expo-router/unstable-native-tabs";
import { color } from "../../src/ui";
import { unread, useRoom } from "../../src/data";
import { CycleReminder } from "../../src/cycle-reminder";

// Icons are SF Symbols pre-rendered a bit smaller by scripts/tab-icons.swift.
export default function TabsLayout() {
  const { data } = useRoom();
  const { top } = useSafeAreaInsets();
  const fresh = data
    ? data.letters.filter((l) => unread(l, data.me)).length
    : 0;
  return (
    <>
      <CycleReminder />
      <NativeTabs tintColor={color.green}>
        <NativeTabs.Trigger name="index">
          <NativeTabs.Trigger.Label>오늘</NativeTabs.Trigger.Label>
          <NativeTabs.Trigger.Icon
            src={{
              default: require("../../assets/tabs/house.png"),
              selected: require("../../assets/tabs/house-fill.png"),
            }}
            renderingMode="template"
            md="home"
          />
        </NativeTabs.Trigger>
        <NativeTabs.Trigger name="date">
          <NativeTabs.Trigger.Label>데이트</NativeTabs.Trigger.Label>
          <NativeTabs.Trigger.Icon
            src={{
              default: require("../../assets/tabs/map.png"),
              selected: require("../../assets/tabs/map-fill.png"),
            }}
            renderingMode="template"
            md="map"
          />
        </NativeTabs.Trigger>
        <NativeTabs.Trigger name="calendar">
          <NativeTabs.Trigger.Label>기록</NativeTabs.Trigger.Label>
          <NativeTabs.Trigger.Icon
            src={require("../../assets/tabs/calendar.png")}
            renderingMode="template"
            md="calendar_month"
          />
        </NativeTabs.Trigger>
        <NativeTabs.Trigger name="letters">
          <NativeTabs.Trigger.Label>편지함</NativeTabs.Trigger.Label>
          {fresh > 0 && (
            <NativeTabs.Trigger.Badge>{String(fresh)}</NativeTabs.Trigger.Badge>
          )}
          <NativeTabs.Trigger.Icon
            src={{
              default: require("../../assets/tabs/envelope.png"),
              selected: require("../../assets/tabs/envelope-open-fill.png"),
            }}
            renderingMode="template"
            md="mail"
          />
        </NativeTabs.Trigger>
        <NativeTabs.Trigger name="settings">
          <NativeTabs.Trigger.Label>설정</NativeTabs.Trigger.Label>
          <NativeTabs.Trigger.Icon
            src={{
              default: require("../../assets/tabs/gearshape.png"),
              selected: require("../../assets/tabs/gearshape-fill.png"),
            }}
            renderingMode="template"
            md="settings"
          />
        </NativeTabs.Trigger>
      </NativeTabs>
      {Platform.OS === "ios" && top > 0 && (
        <View
          pointerEvents="none"
          accessible={false}
          style={{
            position: "absolute",
            top: 0,
            left: 0,
            right: 0,
            height: top,
            backgroundColor: color.canvas,
          }}
        />
      )}
    </>
  );
}
