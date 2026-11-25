import React, { useEffect, useState } from "react";
import { Alert, Linking, View } from "react-native";
import { Text } from "../../src/typography";
import { router } from "expo-router";
// Read from the bundle, not the native build, so a version bump shows without rebuilding.
import { version } from "../../package.json";
import * as Notifications from "expo-notifications";
import { useRoom } from "../../src/data";
import { RenameMe, RenameSpace } from "../../src/rename-space";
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
  styles,
} from "../../src/ui";

function Row({
  label,
  value,
  action,
  onPress,
}: {
  label: string;
  value: string;
  action: string;
  onPress: () => void;
}) {
  return (
    <View style={styles.row}>
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={styles.bold}>{label}</Text>
        <Text style={styles.text}>{value}</Text>
      </View>
      <Button secondary title={action} onPress={onPress} />
    </View>
  );
}

export default function Settings() {
  const { data, write, switchToPartner } = useRoom();
  const [sheet, setSheet] = useState<"name" | "me" | "since" | "home" | null>(
    null,
  );
  const [alerts, setAlerts] = useState<boolean | null>(null);
  useEffect(() => {
    Notifications.getPermissionsAsync()
      .then((p) => setAlerts(p.granted))
      .catch(() => setAlerts(null));
  }, []);
  if (!data) return null;
  return (
    <Screen>
      <Title>설정</Title>
      <Card>
        <H>우리 공간</H>
        <Row
          label="이름"
          value={data.title}
          action="바꾸기"
          onPress={() => setSheet("name")}
        />
        <Row
          label="처음 만난 날"
          value={data.since}
          action="바꾸기"
          onPress={() => setSheet("since")}
        />
        <Row
          label="기념일"
          value={
            data.upcoming[0]
              ? `${data.upcoming[0].title}까지 ${data.upcoming[0].days}일`
              : "직접 추가해 보세요"
          }
          action="보기"
          onPress={() => router.push("/anniversaries")}
        />
        <Row
          label="내 이름"
          value={data.members.find((m) => m.id === data.me)?.name ?? ""}
          action="바꾸기"
          onPress={() => setSheet("me")}
        />
        {data.members
          .filter((m) => m.id !== data.me)
          .map((m) => (
            <View key={m.id} style={{ gap: 2 }}>
              <Text style={styles.bold}>함께하는 사람</Text>
              <Text style={styles.text}>{m.name}</Text>
            </View>
          ))}
      </Card>
      <Invite />
      <Card>
        <H>꾸미기</H>
        <Button secondary title="홈 꾸미기" onPress={() => setSheet("home")} />
        <HomeIconPicker />
      </Card>
      <Card>
        <H>알림</H>
        <Text style={styles.text}>
          {alerts === null
            ? "알림 상태를 확인하지 못했어요."
            : alerts
              ? "사진, 편지, 질문, 기념일 알림을 받고 있어요."
              : "알림이 꺼져 있어요. 휴대폰 설정에서 켤 수 있어요."}
        </Text>
        <Button
          secondary
          title="휴대폰 알림 설정 열기"
          onPress={() => void Linking.openSettings()}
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
            void exportRecords(data).catch((e: Error) =>
              Alert.alert("내보내지 못했어요", e.message),
            )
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
    </Screen>
  );
}
