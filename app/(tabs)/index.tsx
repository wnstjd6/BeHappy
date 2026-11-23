import React, { useState } from "react";
import { FlatList, Pressable, StyleSheet, Text, View } from "react-native";
import { router } from "expo-router";
import {
  anniversary,
  asDate,
  dayDiff,
  memberName,
  useRoom,
  type Photo,
  type Letter,
} from "../../src/data";
import {
  Button,
  Card,
  Entry,
  H,
  Hint,
  Invite,
  Pic,
  Screen,
  Sheet,
  Title,
  color,
  radius,
  styles,
  useSubmit,
} from "../../src/ui";
import { QuestionCard } from "../../src/question";
import { Compose, PhotoDetail, Upload } from "../../src/moments";

import { HomeIconPicker } from "../../src/home-icon";
import { SpaceIcon } from "../../src/space-icon";

import { HomeEditor } from "../../src/home-editor";
import { themes, type HomeBlock } from "../../src/home-settings";
import { Conversation } from "../../src/conversation";
import { OpenLetter } from "../../src/open-letter";
import { WeekBlock, WishesBlock, PlacesBlock } from "../../src/home-records";
import { SymbolView } from "expo-symbols";

export default function Today() {
  const { data, write } = useRoom(),
    [sheet, setSheet] = useState<"upload" | "name" | "letter" | "home" | null>(
      null,
    ),
    [openedLetter, setOpenedLetter] = useState<Letter | null>(null),
    [detail, setDetail] = useState<Photo | null>(null),
    [name, setName] = useState("");
  const { busy, run } = useSubmit();
  if (!data) return null;
  const today = data.photos.filter((p) => p.day === data.today),
    next = anniversary(data.since, data.today);
  const recent = today.find((x) => x.author !== data.me) ?? today[0];
  const other = data.members.find((m) => m.id !== data.me);
  const incoming = data.letters.find(
    (l) => l.author !== data.me && l.opensOn === data.today && l.body !== null,
  );
  const cover = themes[data.home.theme];
  const missed =
    data.nudge && Date.now() - Date.parse(data.nudge) < 12 * 3600000
      ? new Date(data.nudge).toLocaleTimeString("ko-KR", {
          hour: "numeric",
          minute: "2-digit",
        })
      : null;
  const blocks: Record<HomeBlock, React.ReactNode> = {
    letter: (
      <Card>
        <View style={styles.row}>
          <H>오늘 끝에, 너에게</H>
          <SymbolView
            name={{ ios: "envelope.open", android: "drafts" }}
            size={24}
            tintColor={color.muted}
          />
        </View>
        {!data.letters.length && (
          <Hint>잠들기 전, 오늘 고마웠던 순간을 편지에 담아 보세요.</Hint>
        )}
        {incoming && (
          <Button
            secondary
            title="오늘 도착한 편지 읽기"
            onPress={() => setOpenedLetter(incoming)}
          />
        )}
        <Button title="밤 편지 쓰기" onPress={() => setSheet("letter")} />
      </Card>
    ),
    photos: (
      <Card>
        <View style={styles.row}>
          <H>일상 공유</H>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="일상 사진 추가"
            onPress={() => setSheet("upload")}
            style={homeStyles.addPhoto}
          >
            <SymbolView
              name={{ ios: "plus", android: "add" }}
              size={16}
              tintColor={color.green}
            />
            <Text style={{ color: color.green, fontWeight: "600" }}>
              사진 올리기
            </Text>
          </Pressable>
        </View>
        {today.length ? (
          <>
            <FlatList
              horizontal
              data={today}
              keyExtractor={(photo) => photo.id}
              showsHorizontalScrollIndicator={today.length > 1}
              renderItem={({ item: photo }) => {
                const author = memberName(data, photo.author);
                const time = new Date(photo.createdAt).toLocaleTimeString(
                  "ko-KR",
                  { timeZone: data.zone, hour: "numeric", minute: "2-digit" },
                );
                return (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={
                      author + " · " + time + " 사진 " + photo.caption
                    }
                    style={homeStyles.moment}
                    onPress={() => setDetail(photo)}
                  >
                    <Pic photo={photo} />
                    <Text style={styles.bold}>
                      {author} · {time}
                    </Text>
                    {!!photo.caption && (
                      <Text numberOfLines={2} style={styles.hint}>
                        {photo.caption}
                      </Text>
                    )}
                  </Pressable>
                );
              }}
            />
            <Button
              secondary
              title={"오늘 사진 " + today.length + "장 모두 보기"}
              onPress={() =>
                router.navigate({
                  pathname: "/calendar",
                  params: { day: data.today },
                })
              }
            />
          </>
        ) : (
          <Hint>오늘 보여 주고 싶은 순간을 올려 보세요.</Hint>
        )}
      </Card>
    ),
    anniversary: (
      <Card>
        <H>다가오는 날</H>
        {data.upcoming.slice(0, 2).map((event) => (
          <View key={event.title + event.date} style={styles.row}>
            <Text style={styles.text}>{event.title}</Text>
            <Text style={styles.bold}>
              {event.days ? "D−" + event.days : "오늘"}
            </Text>
          </View>
        ))}
        <Button
          secondary
          title="기념일 모두 보기"
          onPress={() => router.push("/anniversaries")}
        />
      </Card>
    ),
    question: data.questions[0] && (
      <QuestionCard key={data.questions[0].day} question={data.questions[0]} />
    ),
    calendar: <WeekBlock data={data} />,
    date: (
      <Card>
        <H>데이트 코스</H>
        <Hint>
          {data.photos.find((p) => p.saved && p.place)?.place ||
            "오늘은 어디서 만나고 싶으세요?"}
        </Hint>
        <Button
          secondary
          title="코스 고르고 데이트 기록하기"
          onPress={() => router.navigate("/date")}
        />
      </Card>
    ),
    talk: (
      <Conversation
        first={data.members.find((m) => m.id === data.me)?.name}
        second={other?.name}
      />
    ),
    places: <PlacesBlock data={data} />,
    wishes: <WishesBlock data={data} />,
    quiz: (
      <Card>
        <H>서로 얼마나 알까</H>
        <Hint>
          {data.quiz.some((q) => q.waiting)
            ? `${other?.name ?? "상대"}님이 먼저 답한 문항이 있어요.`
            : "취향과 마음을 서로 얼마나 아는지 맞혀 봐요."}
        </Hint>
        <Button
          secondary
          title="퀴즈 열기"
          onPress={() => router.push("/quiz")}
        />
      </Card>
    ),
    dictionary: (
      <Card>
        <H>우리 사전</H>
        {data.expressions[0] ? (
          <View style={{ gap: 4 }}>
            <Text style={styles.bold}>{data.expressions[0].term}</Text>
            <Hint>{data.expressions[0].meaning}</Hint>
          </View>
        ) : (
          <Hint>둘만 알아듣는 유행어와 별명을 모아 보세요.</Hint>
        )}
        <Button
          secondary
          title="우리 사전 열기"
          onPress={() => router.push("/dictionary")}
        />
      </Card>
    ),
  };
  return (
    <Screen>
      <View style={[homeStyles.cover, { backgroundColor: cover.cover }]}>
        <View style={styles.row}>
          <Text style={styles.bold}>
            {asDate(data.today).toLocaleDateString("ko-KR", {
              month: "long",
              day: "numeric",
              weekday: "long",
            })}
          </Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="우리 홈 꾸미기"
            onPress={() => setSheet("home")}
            style={homeStyles.edit}
          >
            <SymbolView
              name={{ ios: "slider.horizontal.3", android: "tune" }}
              size={16}
              tintColor={color.ink}
            />
            <Text style={{ fontWeight: "600", color: color.ink }}>
              홈 꾸미기
            </Text>
          </Pressable>
        </View>
        <View style={styles.row}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={data.title + " 이름 변경"}
            style={{ flex: 1, gap: 5 }}
            onPress={() => {
              setName(data.title);
              setSheet("name");
            }}
          >
            <Title>{data.title}</Title>
            <Text style={styles.text}>
              만난 지 {dayDiff(data.today, data.since) + 1}일째
            </Text>
          </Pressable>
          <SpaceIcon size={75} />
        </View>
        <View style={styles.row}>
          <Text style={[styles.text, { flex: 1 }]}>
            {missed
              ? `${other?.name ?? "상대"}님이 ${missed}에 보고 싶대요`
              : `${next.count}주년까지 ${dayDiff(next.date, data.today)}일`}
          </Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="보고 싶어 보내기"
            disabled={busy}
            onPress={() => void run(() => write("/nudge", {}))}
            style={homeStyles.edit}
          >
            <SymbolView
              name={{ ios: "heart", android: "favorite" }}
              size={16}
              tintColor={color.ink}
            />
            <Text style={{ fontWeight: "600", color: color.ink }}>
              보고 싶어
            </Text>
          </Pressable>
        </View>
      </View>
      {data.home.blocks.map((id) => (
        <React.Fragment key={id}>{blocks[id]}</React.Fragment>
      ))}
      {!data.home.blocks.length && (
        <Button
          secondary
          title="홈에 블록 담기"
          onPress={() => setSheet("home")}
        />
      )}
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
      {openedLetter && (
        <OpenLetter letter={openedLetter} close={() => setOpenedLetter(null)} />
      )}
      <Invite />
      <HomeIconPicker />
      {sheet === "upload" && <Upload close={() => setSheet(null)} />}
      {sheet === "letter" && (
        <Compose photo={recent} close={() => setSheet(null)} />
      )}
      {sheet === "name" && (
        <Sheet title="둘이 부를 앱 이름" onClose={() => setSheet(null)}>
          <Entry
            accessibilityLabel="우리 공간 이름"
            maxLength={30}
            value={name}
            onChangeText={setName}
          />
          <Hint>두 사람의 홈에 함께 표시돼요.</Hint>
          <Button
            title="이름 저장"
            disabled={busy || !name.trim()}
            onPress={() =>
              void run(async () => {
                await write("/room/title", { title: name }, "PUT");
                setSheet(null);
              })
            }
          />
        </Sheet>
      )}
      {detail && <PhotoDetail photo={detail} close={() => setDetail(null)} />}
    </Screen>
  );
}

const homeStyles = StyleSheet.create({
  addPhoto: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    minHeight: 44,
    paddingHorizontal: 4,
  },
  moment: { width: 156, marginRight: 12, gap: 6, paddingBottom: 6 },
  cover: { borderRadius: radius.card, padding: 18, gap: 10 },
  edit: {
    flexDirection: "row",
    gap: 6,
    minHeight: 44,
    alignItems: "center",
    paddingHorizontal: 12,
    borderRadius: radius.control,
    backgroundColor: color.paper,
  },
});
