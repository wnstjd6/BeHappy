import React, { useEffect, useState } from "react";
import {
  Alert,
  Image,
  Linking,
  Platform,
  Pressable,
  Share,
  View,
} from "react-native";
import { Text } from "./typography";
import { requireOptionalNativeModule } from "expo";
import * as Picker from "expo-image-picker";
import { Button, Card, H, Hint, Sheet, color, useSubmit, radius } from "./ui";
import { SpaceIcon, useSpaceIcon } from "./space-icon";
import { useRoom } from "./data";

const choices = [
  {
    name: "AppIcon",
    label: "연두 편지",
    image: require("../assets/icons/letter.png"),
  },
  {
    name: "NightIcon",
    label: "달빛",
    image: require("../assets/icons/night.png"),
  },
  {
    name: "PhotoIcon",
    label: "두 컷",
    image: require("../assets/icons/photos.png"),
  },
] as const;
type IconName = (typeof choices)[number]["name"];
const native = requireOptionalNativeModule<{
  current(): Promise<IconName>;
  select(name: IconName): Promise<IconName>;
  pinPhoto?(uri: string, title: string): Promise<"updated" | "requested">;
}>("BeHappyIcons");

export function HomeIconPicker() {
  const [open, setOpen] = useState(false);
  const [selected, setSelected] = useState<IconName | null>(null);
  const { photo, save } = useSpaceIcon();
  const { data } = useRoom();
  const { busy, run } = useSubmit();
  async function pickPhoto() {
    const result = await Picker.launchImageLibraryAsync({
      mediaTypes: ["images"],
      allowsEditing: true,
      aspect: [1, 1],
      quality: 0.8,
    });
    if (!result.canceled) await save(result.assets[0].uri);
  }
  useEffect(() => {
    let active = true;
    if (open && native)
      native
        .current()
        .then((value) => {
          if (active) setSelected(value);
        })
        .catch(() => {});
    return () => {
      active = false;
    };
  }, [open]);

  return (
    <>
      <Button secondary title="앱 아이콘 변경" onPress={() => setOpen(true)} />
      {open && (
        <Sheet
          title="앱 아이콘 변경"
          onClose={() => {
            if (!busy) setOpen(false);
          }}
        >
          {(Platform.OS === "ios" || Platform.OS === "android") && (
            <>
              <Card>
                <View
                  style={{
                    flexDirection: "row",
                    alignItems: "center",
                    gap: 14,
                  }}
                >
                  <SpaceIcon size={58} />
                  <View style={{ flex: 1, gap: 4 }}>
                    <H>우리 사진 아이콘</H>
                    <Hint>
                      오늘 탭 표지에 표시돼요. 앱 아이콘은 바뀌지 않아요.
                    </Hint>
                  </View>
                </View>
                <Button
                  title={
                    photo
                      ? "갤러리에서 다른 사진 고르기"
                      : "갤러리에서 사진 고르기"
                  }
                  disabled={busy}
                  onPress={() => void run(pickPhoto)}
                />
                {photo && (
                  <Button
                    secondary
                    title="토끼와 돼지 그림으로 되돌리기"
                    disabled={busy}
                    onPress={() => void run(() => save(null))}
                  />
                )}
              </Card>
              <Card>
                <H>홈 화면에 사진 바로가기</H>
                {Platform.OS === "ios" ? (
                  <>
                    <Hint>
                      단축어에서 ‘앱 열기’를 추가하고 BeHappy를 고르세요. ‘홈
                      화면에 추가’에서 아이콘을 누르고 ‘사진 선택’으로 원하는
                      사진을 고르면 돼요.
                    </Hint>
                    <Button
                      secondary
                      title="단축어 만들기"
                      disabled={busy}
                      onPress={() =>
                        void run(async () => {
                          try {
                            await Linking.openURL(
                              "shortcuts://create-shortcut",
                            );
                          } catch {
                            throw Error(
                              "이 기기에서 단축어를 열 수 없어요. iPhone에 단축어 앱이 설치되어 있는지 확인해 주세요.",
                            );
                          }
                        })
                      }
                    />
                    {photo && (
                      <>
                        <Hint>
                          위에서 자른 사진을 그대로 쓰려면 파일에 저장한 뒤
                          단축어에서 ‘파일 선택’을 누르세요.
                        </Hint>
                        <Button
                          secondary
                          title="자른 사진 내보내기"
                          disabled={busy}
                          onPress={() =>
                            void run(async () => {
                              await Share.share({ url: photo });
                            })
                          }
                        />
                      </>
                    )}
                  </>
                ) : (
                  <>
                    <Hint>
                      {!native?.pinPhoto
                        ? "사진 바로가기는 BeHappy의 최신 Android 설치 버전에서 사용할 수 있어요."
                        : photo
                          ? "선택한 사진으로 BeHappy를 여는 바로가기를 만들어요."
                          : "먼저 위에서 사진을 골라 주세요."}
                    </Hint>
                    <Button
                      secondary
                      title="이 사진으로 바로가기 만들기"
                      disabled={!photo || !native?.pinPhoto || busy}
                      onPress={() =>
                        void run(async () => {
                          if (!photo || !native?.pinPhoto) return;
                          const result = await native.pinPhoto(
                            photo,
                            data?.title || "BeHappy",
                          );
                          if (result === "updated")
                            Alert.alert("홈 화면의 바로가기 사진을 바꿨어요.");
                        })
                      }
                    />
                  </>
                )}
              </Card>
            </>
          )}
          <H>기본 앱 아이콘</H>
          <Hint>
            {native
              ? "이 기기에 표시할 BeHappy 아이콘을 골라 주세요."
              : "설치된 BeHappy 앱에서 홈 화면 아이콘을 바꿀 수 있어요."}
          </Hint>
          <View style={{ flexDirection: "row", gap: 8 }}>
            {choices.map((item) => (
              <Pressable
                key={item.name}
                accessibilityRole="button"
                accessibilityLabel={item.label}
                accessibilityState={{
                  selected: selected === item.name,
                  disabled: !native || busy,
                }}
                disabled={!native || busy || selected === item.name}
                onPress={() =>
                  void run(async () => {
                    if (native) setSelected(await native.select(item.name));
                  })
                }
                style={{
                  flex: 1,
                  alignItems: "center",
                  gap: 9,
                  paddingVertical: 12,
                  borderRadius: radius.control,
                  borderWidth: 2,
                  borderColor:
                    selected === item.name ? color.green : "transparent",
                }}
              >
                <Image
                  source={item.image}
                  style={{ width: 62, height: 62, borderRadius: radius.photo }}
                />
                <Text
                  style={{
                    color: color.ink,
                    fontWeight: selected === item.name ? "700" : "400",
                  }}
                >
                  {item.label}
                </Text>
              </Pressable>
            ))}
          </View>
        </Sheet>
      )}
    </>
  );
}
