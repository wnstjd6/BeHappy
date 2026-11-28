import React, { useCallback, useEffect, useRef, useState } from "react";
import { useFocusEffect } from "expo-router";
import { AppState, View } from "react-native";
import * as SecureStore from "expo-secure-store";
import { useRoom } from "./data";
import {
  confirmKeyAccess,
  deviceKey,
  keepKey,
  newPrivateKey,
} from "./private-content";
import { Button, Card, Entry, H, Hint, styles, useSubmit } from "./ui";
import { Text } from "./typography";
import { KeyQr, KeyScanner } from "./key-qr";

export function PrivacySettings() {
  const { data, token, write } = useRoom();
  const [reveal, setReveal] = useState(false);
  const focused = useRef(false);
  const epoch = useRef(0);
  const pendingRevealUntil = useRef(0);
  useFocusEffect(
    useCallback(() => {
      focused.current = true;
      return () => {
        focused.current = false;
        epoch.current++;
        pendingRevealUntil.current = 0;
        setReveal(false);
      };
    }, []),
  );
  useEffect(() => {
    if (!reveal) return;
    const timer = setTimeout(() => setReveal(false), 30_000);
    return () => clearTimeout(timer);
  }, [reveal]);
  const [entered, setEntered] = useState("");
  const [scanning, setScanning] = useState(false);
  // Whether this person confirmed keeping a copy; asked again on each new device.
  const savedKey = data?.privacy
    ? `keySaved.${data.privacy.room}.${data.me}`
    : "";
  const [savedFor, setSavedFor] = useState("");
  useEffect(() => {
    if (!savedKey) return;
    let current = true;
    void SecureStore.getItemAsync(savedKey)
      .then((value) => {
        if (current && value === "1") setSavedFor(savedKey);
      })
      .catch(() => {
        // If the keychain is locked, leave the backup reminder visible.
      });
    return () => {
      current = false;
    };
  }, [savedKey]);
  const { busy, run } = useSubmit();
  useEffect(() => {
    const s = AppState.addEventListener("change", (v) => {
      if (
        v === "active" &&
        focused.current &&
        pendingRevealUntil.current > Date.now()
      ) {
        pendingRevealUntil.current = 0;
        setReveal(true);
      }
      if (v === "background") {
        epoch.current++;
        pendingRevealUntil.current = 0;
      }
      if (v !== "active") {
        setReveal(false);
        setEntered("");
        setScanning(false);
      }
    });
    return () => s.remove();
  }, []);
  if (!data?.privacy) return null;
  const connected = !!data.privacy.fingerprint && !!deviceKey(token);
  async function install(key: string) {
    const fingerprint = await keepKey(token, key);
    await write("/room/privacy", { fingerprint }, "PUT");
    setEntered("");
  }
  return (
    <Card>
      <H>둘만의 암호화 열쇠</H>
      {connected ? (
        <>
          <Hint>이 기기에서 편지와 사진을 열 수 있어요.</Hint>
          {savedFor !== savedKey && (
            <View style={{ gap: 8 }}>
              <Text style={styles.bold}>
                열쇠 사본을 아직 보관하지 않았어요
              </Text>
              <Hint>
                두 기기와 사본을 모두 잃으면 예전 편지와 사진은 아무도 열 수
                없어요. 서버도 대신 열어 줄 수 없어요. 아이폰 '암호' 앱이나 쓰는
                암호 관리자에 넣어 두세요. 메시지로 보내지는 마세요.
              </Hint>
              <Button
                title="안전한 곳에 보관했어요"
                disabled={busy}
                onPress={() =>
                  void run(async () => {
                    await SecureStore.setItemAsync(savedKey, "1", {
                      keychainAccessible:
                        SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
                    });
                    setSavedFor(savedKey);
                  })
                }
              />
            </View>
          )}
          <Button
            secondary
            title={reveal ? "열쇠 숨기기" : "상대 기기에 연결할 열쇠 보기"}
            disabled={busy}
            onPress={() => {
              if (reveal) setReveal(false);
              else
                void run(async () => {
                  const attempt = epoch.current;
                  await confirmKeyAccess();
                  if (!focused.current || epoch.current !== attempt) return;
                  if (AppState.currentState === "active") setReveal(true);
                  else if (AppState.currentState === "inactive")
                    pendingRevealUntil.current = Date.now() + 3000;
                });
            }}
          />
          {reveal && (
            <View style={{ gap: 8 }}>
              <KeyQr value={deviceKey(token)!} />
              <Hint>
                상대 기기의 설정에서 "카메라로 열쇠 찍기"를 눌러 이 QR을 찍어
                주세요. 두 기기를 모두 잃어버릴 때를 대비해 아래 글자를 암호
                관리자에도 보관해 주세요.
              </Hint>
              <Text>{deviceKey(token)}</Text>
            </View>
          )}
        </>
      ) : data.privacy.fingerprint ? (
        <>
          <Hint>
            상대 기기의 설정에서 열쇠 QR을 띄우고 이 기기로 찍어 주세요.
          </Hint>
          <Button
            secondary
            title={scanning ? "카메라 닫기" : "카메라로 열쇠 찍기"}
            onPress={() => setScanning(!scanning)}
          />
          {scanning && (
            <KeyScanner
              onScan={(key) =>
                void run(async () => {
                  setScanning(false);
                  await install(key);
                })
              }
            />
          )}
          <Entry
            label="우리 공간의 열쇠"
            value={entered}
            onChangeText={setEntered}
            autoCapitalize="none"
            autoCorrect={false}
            secureTextEntry
          />
          <Button
            title="이 기기 연결하기"
            disabled={busy || !entered.trim()}
            onPress={() => void run(() => install(entered))}
          />
        </>
      ) : (
        <>
          <Hint>
            새 편지와 사진을 두 사람의 기기에서만 열 수 있어요. 한 사람이 열쇠를
            만들고 상대에게 직접 전달해 주세요.
          </Hint>
          <Button
            title="우리 열쇠 만들기"
            disabled={busy}
            onPress={() =>
              void run(async () => {
                await install(deviceKey(token) ?? newPrivateKey());
              })
            }
          />
        </>
      )}
    </Card>
  );
}