import { clearStaleExports } from "../src/export";
import { migrateLocalDrafts } from "../src/draft-storage";
import { useEffect } from "react";
import { Stack, router } from "expo-router";
import { useFonts } from "expo-font";
import * as Notifications from "expo-notifications";
import { Provider, useRoom } from "../src/data";
import { SpaceIconProvider } from "../src/space-icon";
import { TypographyProvider } from "../src/typography";
import { Alert, LogBox } from "react-native";

// RN's native animation module reports the last value of animations that were
// torn down (switching members remounts every tab); harmless dev-only notice.
LogBox.ignoreLogs(["Sending `onAnimatedValueUpdate` with no listeners"]);

// Alerts given no buttons show iOS's English "OK"; every such call gets "확인".
const systemAlert = Alert.alert;
Alert.alert = (title, message, buttons, options) =>
  systemAlert(title, message, buttons ?? [{ text: "확인" }], options);

function Navigation() {
  useEffect(() => {
    void migrateLocalDrafts().catch(() => {});
    try {
      clearStaleExports();
    } catch {
      /* Retry on the next launch. */
    }
  }, []);
  const { data } = useRoom();
  // Falls back to the system font until loaded; nothing blocks on it.
  useFonts({
    NanumPenScript: require("../assets/fonts/NanumPenScript-Regular.ttf"),
  });
  const opened = Notifications.useLastNotificationResponse();
  const connected = Boolean(data);
  useEffect(() => {
    const path = opened?.notification.request.content.data?.path;
    if (
      connected &&
      typeof path === "string" &&
      /^\/(?:|date|letters|quiz|recap|anniversaries|calendar|cycle)(?:\?(?:day=\d{4}-\d{2}-\d{2}|write=letter))?$/.test(
        path,
      )
    ) {
      router.navigate(path as any);
      Notifications.clearLastNotificationResponse();
    }
  }, [opened, connected]);
  return (
    <Stack screenOptions={{ headerShown: false }}>
      <Stack.Protected guard={Boolean(data)}>
        <Stack.Screen name="(tabs)" />
        <Stack.Screen
          name="foods"
          options={{
            headerShown: true,
            title: "맛집 기록장",
            headerBackButtonDisplayMode: "minimal",
          }}
        />
        <Stack.Screen
          name="questions"
          options={{
            headerShown: true,
            title: "우리의 질문",
            headerBackButtonDisplayMode: "minimal",
          }}
        />
        <Stack.Screen
          name="cycle"
          options={{
            headerShown: true,
            title: "생리 주기",
            headerBackButtonDisplayMode: "minimal",
          }}
        />
        <Stack.Screen
          name="likes"
          options={{
            headerShown: true,
            title: "좋아하는 것 메모",
            headerBackButtonDisplayMode: "minimal",
          }}
        />
        <Stack.Screen
          name="dictionary"
          options={{
            headerShown: true,
            title: "우리 사전",
            headerBackButtonDisplayMode: "minimal",
          }}
        />
        <Stack.Screen
          name="date-map"
          options={{
            headerShown: true,
            title: "우리 데이트",
            headerBackButtonDisplayMode: "minimal",
          }}
        />
        <Stack.Screen
          name="itinerary"
          options={{
            headerShown: true,
            title: "데이트 코스 짜기",
            headerBackButtonDisplayMode: "minimal",
          }}
        />
        <Stack.Screen
          name="recap"
          options={{
            headerShown: true,
            title: "돌아보기",
            headerBackButtonDisplayMode: "minimal",
          }}
        />
        <Stack.Screen
          name="quiz"
          options={{
            headerShown: true,
            title: "서로 얼마나 알까",
            headerBackButtonDisplayMode: "minimal",
          }}
        />
        <Stack.Screen
          name="anniversaries"
          options={{
            headerShown: true,
            title: "기념일",
            headerBackButtonDisplayMode: "minimal",
          }}
        />
      </Stack.Protected>
      <Stack.Protected guard={!data}>
        <Stack.Screen name="connect" />
      </Stack.Protected>
    </Stack>
  );
}

export default function Layout() {
  return (
    <Provider>
      <TypographyProvider>
        <SpaceIconProvider>
          <Navigation />
        </SpaceIconProvider>
      </TypographyProvider>
    </Provider>
  );
}