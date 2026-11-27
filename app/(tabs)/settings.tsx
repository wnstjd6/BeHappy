import { deviceKey } from "../../src/private-content";
import React, { useEffect, useState } from "react";
import { Alert, Linking, Pressable, StyleSheet, View } from "react-native";
import { spoken } from "../../src/date-field";
import { SymbolView } from "expo-symbols";
import { Text } from "../../src/typography";
import { router } from "expo-router";
// Read from the bundle, not the native build, so a version bump shows without rebuilding.
import { version } from "../../package.json";
import { PrivacySettings } from "../../src/privacy-settings";
import { NightReminder } from "../../src/night-reminder";
import { request, useRoom } from "../../src/data";
import {
  EditProfile,
  RenameMe,
  RenameSpace,
  profileLine,
} from "../../src/rename-space";
import { EditSince } from "../../src/edit-since";
import { exportRecords } from "../../src/export";
import { HomeEditor } from "../../src/home-editor";
import { HomeIconPicker } from "../../src/home-icon";
import {
  Button,
  Card,
  H,
  Hint,
  Invite,
  Screen,
  Title,
  color,
  styles,
} from "../../src/ui";

// A whole row opens its sheet; rows after the first get a hairline above.
function Row({
  label,
  value,
  onPress,
  first,
}: {
  label: string;
  value: string;
  onPress: () => void;
  first?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label + ", " + value}
      onPress={onPress}
      style={[row.item, !first && row.rule]}
    >
      <Text style={styles.text}>{label}</Text>
      <Text style={[styles.text, row.value]} numberOfLines={2}>
        {value}
      </Text>
      {/* Settings rows open a sheet, so they carry the iOS disclosure mark. */}
      <SymbolView
        name={{ ios: "chevron.right", android: "chevron_right" }}
        size={13}
        tintColor={color.muted}
      />
    </Pressable>
  );
}

const row = StyleSheet.create({
  item: {
    minHeight: 52,
    paddingVertical: 12,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  rule: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: color.line,
  },
  value: { flex: 1, textAlign: "right", color: color.muted },
});

export default function Settings() {
  const { data, token, pushStatus, registerPush, write, switchToPartner } =
    useRoom();
  const [sheet, setSheet] = useState<
    "name" | "me" | "profile" | "since" | "home" | null
  >(null);
  const [recovery, setRecovery] = useState("");
  if (!data) return null;
  // Someone with their own cycle record finds it under 나; otherwise it's the partner's.
  const keyConnected = !!data.privacy?.fingerprint && !!deviceKey(token);
  const tracking = data.cycles.some((c) => c.member === data.me);
  // The server only sends a partner's record while they share it.
  const shared = data.cycles.some((c) => c.member !== data.me);
  return (
    <Screen>
      <Title>설정</Title>
      {!keyConnected && <PrivacySettings key={data.me} />}
      <Card>
        <H>우리</H>
        <View>
          <Row
            first
            label="이름"
            value={data.title}
            onPress={() => setSheet("name")}
          />
          <Row
            label="처음 만난 날"
            value={spoken(data.since)}
            onPress={() => setSheet("since")}
          />
          <Row
            label="기념일"
            value={
              data.upcoming[0]
                ? `${data.upcoming[0].title}까지 ${data.upcoming[0].days}일`
                : "직접 추가해 보세요"
            }
            onPress={() => router.push("/anniversaries")}
          />
          {/* Nobody is assumed to have a cycle until someone records one. */}
          {!tracking && !shared && (
            <Row
              label="생리 주기"
              value="필요한 사람이 기록해요"
              onPress={() => router.push("/cycle")}
            />
          )}
        </View>
      </Card>
      <Card>
        <H>나</H>
        <View>
          <Row
            first
            label="이름"
            value={data.members.find((m) => m.id === data.me)?.name ?? ""}
            onPress={() => setSheet("me")}
          />
          <Row
            label="생일과 혈액형"
            value={profileLine(
              data.members.find((m) => m.id === data.me) ?? {},
            )}
            onPress={() => setSheet("profile")}
          />
          {tracking && (
            <Row
              label="생리 주기"
              value="내 기록"
              onPress={() => router.push("/cycle")}
            />
          )}
        </View>
      </Card>
      {data.members
        .filter((m) => m.id !== data.me)
        .map((m) => (
          <Card key={m.id}>
            <H>함께하는 사람</H>
            <View>
              <View style={row.item}>
                <Text style={styles.text}>{m.name}</Text>
                <Text style={[styles.text, row.value]}>{profileLine(m)}</Text>
              </View>
              <Row
                label="좋아하는 것 메모"
                value="나만 봐요"
                onPress={() => router.push("/likes")}
              />
              {shared && (
                <Row
                  label="생리 주기"
                  value="알려 주는 중"
                  onPress={() => router.push("/cycle")}
                />
              )}
            </View>
          </Card>
        ))}
      <Invite />
      <Card>
        <H>꾸미기</H>
        <Button secondary title="홈 꾸미기" onPress={() => setSheet("home")} />
        <HomeIconPicker />
      </Card>
      <Card>
        <H>알림</H>
        <NightReminder />
        <Text style={styles.text}>{pushStatus}</Text>
        <Button
          secondary
          title="원격 알림 다시 연결"
          onPress={() => void registerPush()}
        />
        <Button
          secondary
          title="휴대폰 알림 설정 열기"
          onPress={() => void Linking.openSettings()}
        />
      </Card>
      {keyConnected && <PrivacySettings key={data.me} />}
      <Card>
        <H>기기 복구</H>
        <Hint>
          휴대폰을 바꾸기 전에 코드를 안전한 곳에 보관해 주세요. 새 코드를
          만들면 이전 코드는 만료돼요.
        </Hint>
        {recovery ? (
          <Text selectable style={styles.bold}>
            {recovery}
          </Text>
        ) : null}
        <Button
          secondary
          title="내 복구 코드 발급"
          onPress={() =>
            void request("/me/recovery", token, "POST", {})
              .then((r) => setRecovery(r.code))
              .catch((e) => Alert.alert("발급하지 못했어요", e.message))
          }
        />
      </Card>
      <Card>
        <H>기록</H>
        <Hint>
          편지와 답변, 맛집, 데이트 코스 등 둘의 기록을 JSON으로 내보내요.
          사진은 날짜와 설명을 담아요.
        </Hint>
        <Button
          secondary
          title="우리 기록 내보내기"
          onPress={() =>
            void request("/state", token)
              .then(exportRecords)
              .catch((e: Error) => Alert.alert("내보내지 못했어요", e.message))
          }
        />
      </Card>
      {__DEV__ && data.members.length > 1 && (
        <Card>
          <H>개발용</H>
          <Hint>
            개발 빌드에서만 보여요. 한 기기에서 두 사람의 화면을 오가요.
          </Hint>
          <Button
            secondary
            title={
              data.members.find((m) => m.id !== data.me)!.name +
              " 화면으로 전환"
            }
            onPress={() =>
              void switchToPartner().catch((e: Error) =>
                Alert.alert("전환하지 못했어요", e.message),
              )
            }
          />
        </Card>
      )}
      <Hint>BeHappy {version}</Hint>
      {sheet === "since" && <EditSince close={() => setSheet(null)} />}
      {sheet === "home" && (
        <HomeEditor
          title={data.title}
          current={data.home}
          onClose={() => setSheet(null)}
          onSave={async (home) => {
            await write("/room/home", home, "PUT");
          }}
        />
      )}
      {sheet === "name" && <RenameSpace close={() => setSheet(null)} />}
      {sheet === "me" && <RenameMe close={() => setSheet(null)} />}
      {sheet === "profile" && <EditProfile close={() => setSheet(null)} />}
    </Screen>
  );
}
