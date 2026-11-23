import { Stack } from "expo-router";
import { Provider, useRoom } from "../src/data";
import { SpaceIconProvider } from "../src/space-icon";

function Navigation() {
  const { data } = useRoom();
  return (
    <Stack screenOptions={{ headerShown: false }}>
      <Stack.Protected guard={Boolean(data)}>
        <Stack.Screen name="(tabs)" />
        <Stack.Screen
          name="dictionary"
          options={{
            headerShown: true,
            title: "우리 사전",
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
      <SpaceIconProvider>
        <Navigation />
      </SpaceIconProvider>
    </Provider>
  );
}
