import React, { useState } from "react";
import { ActivityIndicator, ScrollView, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { API, dateKey, useRoom } from "./data";
import { Choices } from "./letter-lock";
import { DateField } from "./date-field";
import { SpaceIcon } from "./space-icon";
import {
  Button,
  Card,
  Entry,
  H,
  Hint,
  P,
  Title,
  color,
  styles,
  useSubmit,
} from "./ui";
import { HomeEditor } from "./home-editor";
import { defaultHome } from "./home-settings";
export function Gate({
  footer,
  offline,
}: {
  footer?: React.ReactNode;
  offline?: React.ReactNode;
}) {
  const { ready, token, error, connect, refresh } = useRoom();
  const [recover, setRecover] = useState(false),
    [recovery, setRecovery] = useState(""),
    [setupCode, setSetupCode] = useState("");
  const [join, setJoin] = useState(false),
    [name, setName] = useState(""),
    [title, setTitle] = useState(""),
    [since, setSince] = useState(dateKey(new Date())),
    [code, setCode] = useState("");
  const [home, setHome] = useState(defaultHome);
  const [editingHome, setEditingHome] = useState(false);
  const { busy, run } = useSubmit();
  if (!ready || token)
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: color.canvas }}>
        <ScrollView contentContainerStyle={styles.gate}>
          <View style={styles.row}>
            <Title>BeHappy</Title>
            <SpaceIcon size={82} />
          </View>
          {error ? (
            <>
              <Card>
                <P>{error}</P>
                <Button title="다시 연결" onPress={() => void refresh()} />
              </Card>
              {offline}
              {footer}
            </>
          ) : (
            <ActivityIndicator color={color.green} />
          )}
        </ScrollView>
      </SafeAreaView>
    );
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: color.canvas }}>
      <ScrollView
        automaticallyAdjustKeyboardInsets
        keyboardDismissMode="on-drag"
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={styles.page}
      >
        <View style={[styles.row, { paddingVertical: 10 }]}>
          <View style={{ flex: 1, gap: 6 }}>
            <Title>BeHappy</Title>
            <Hint>낮에는 일상 사진,{"\n"}하루 끝에는 편지 한 통.</Hint>
          </View>
          <SpaceIcon size={98} />
        </View>
        {!recover && (
          <Choices
            value={join ? "join" : "create"}
            options={[
              ["create", "새 공간 만들기"],
              ["join", "초대 코드로 참여"],
            ]}
            onChange={(mode) => setJoin(mode === "join")}
          />
        )}
        {recover ? (
          <Card>
            <H>기존 공간으로 돌아가기</H>
            <Entry
              label="내 복구 코드"
              secureTextEntry
              value={recovery}
              onChangeText={setRecovery}
              autoCapitalize="characters"
              autoCorrect={false}
            />
            <Button
              title="이 기기로 복구"
              disabled={busy || !recovery.trim()}
              onPress={() =>
                void run(() => connect("recover", { code: recovery }))
              }
            />
          </Card>
        ) : (
          <Card>
            {!join && (
              <>
                {API.startsWith("https://") && (
                  <Entry
                    label="공간 개설 코드"
                    secureTextEntry
                    value={setupCode}
                    onChangeText={setSetupCode}
                  />
                )}
                <Hint>둘이 부를 앱 이름</Hint>
                <Entry
                  accessibilityLabel="둘이 부를 앱 이름"
                  placeholder="예시 · 행복하자"
                  maxLength={30}
                  value={title}
                  onChangeText={setTitle}
                />
              </>
            )}
            <Hint>내 이름</Hint>
            <Entry
              accessibilityLabel="이름"
              placeholder="내 이름"
              maxLength={24}
              value={name}
              onChangeText={setName}
            />
            {join ? (
              <Entry
                label="상대가 보내준 초대 코드"
                value={code}
                onChangeText={setCode}
                placeholder="12자리 초대 코드"
                autoCapitalize="characters"
                autoCorrect={false}
              />
            ) : (
              <DateField
                label="처음 만난 날짜"
                value={since}
                onChange={setSince}
                max={dateKey(new Date())}
              />
            )}
            {!join && (
              <Button
                secondary
                title="우리 홈 미리 꾸미기"
                onPress={() => setEditingHome(true)}
              />
            )}
            <Button
              disabled={busy || !name.trim() || (join && !code.trim())}
              title={busy ? "연결하는 중…" : join ? "참여하기" : "공간 만들기"}
              onPress={() =>
                void run(async () => {
                  await connect(
                    join ? "join" : "rooms",
                    join
                      ? { name, invite: code }
                      : {
                          setupCode,
                          name,
                          since,
                          home,
                          title: title.trim() || "우리 오늘",
                          zone:
                            Intl.DateTimeFormat().resolvedOptions().timeZone ||
                            "Asia/Seoul",
                        },
                  );
                })
              }
            />
          </Card>
        )}
        <Button
          secondary
          title={recover ? "처음 연결로 돌아가기" : "기존 공간 복구"}
          onPress={() => setRecover(!recover)}
        />
        {editingHome && (
          <HomeEditor
            current={home}
            title={title.trim() || "우리 오늘"}
            onClose={() => setEditingHome(false)}
            onSave={async (next) => setHome(next)}
          />
        )}
        {!!error && <Hint>{error}</Hint>}
        {footer}
      </ScrollView>
    </SafeAreaView>
  );
}
