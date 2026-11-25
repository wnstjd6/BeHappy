import React, { useEffect, useState } from "react";
import { FlatList, Pressable, StyleSheet, Text, View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import {
  anniversary,
  asDate,
  dayDiff,
  memberName,
  unread,
  useRoom,
  type Photo,
  type Letter,
} from "../../src/data";
import {
  Button,
  Card,
  H,
  Hint,
  Invite,
  Pic,
  Screen,
  Title,
  color,
  hand,
  radius,
  styles,
} from "../../src/ui";
import { QuestionCard } from "../../src/question";
import { Compose, PhotoDetail, Upload } from "../../src/moments";

import { SpaceIcon } from "../../src/space-icon";

import { RenameSpace } from "../../src/rename-space";
import { FloatHeart, MissYouButton } from "../../src/miss-you";
import { Envelope } from "../../src/envelope";
import { Who } from "../../src/day-log";
import { yearAgo } from "../../src/memories";
import { PlanCard } from "../../src/plan";
import { HomeEditor } from "../../src/home-editor";
import { themes, type HomeBlock } from "../../src/home-settings";
import { Conversation } from "../../src/conversation";
import { OpenLetter } from "../../src/open-letter";
import {
  WeekBlock,
  WishesBlock,
  PlacesBlock,
  FoodsBlock,
} from "../../src/home-records";
import { SymbolView } from "expo-symbols";

export default function Today() {
  // `/?write=letter` opens the night letter straight away (links, reminders).
  const { write: opening } = useLocalSearchParams<{ write?: string }>();
  const { data, write } = useRoom(),
    [sheet, setSheet] = useState<"upload" | "name" | "letter" | "home" | null>(
      null,
    ),
    [openedLetter, setOpenedLetter] = useState<Letter | null>(null),
    [detail, setDetail] = useState<Photo | null>(null),
    [floats, setFloats] = useState<number[]>([]);
  useEffect(() => {
    if (opening === "letter") setSheet("letter");
  }, [opening]);
  if (!data) return null;
  const today = data.photos.filter((p) => p.day === data.today),
    next = anniversary(data.since, data.today);
  const recent = today.find((x) => x.author !== data.me) ?? today[0];
  const other = data.members.find((m) => m.id !== data.me);
  const incoming = data.letters.find((l) => unread(l, data.me));
  const memory = yearAgo(data);
  const cover = themes[data.home.theme];
  // Daytime leads with meeting up, evening with the night letter.
  const hour = new Date().getHours();
  const lead: HomeBlock = hour >= 18 || hour < 5 ? "letter" : "plan";
  const ordered = data.home.blocks.includes(lead)
    ? [lead, ...data.home.blocks.filter((id) => id !== lead)]
    : data.home.blocks;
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
        <H>하루 마무리</H>
        {incoming && <Hint>새 편지가 왔어요. 봉투를 눌러 열어 보세요.</Hint>}
        {/* A new letter takes the envelope's place until it is read. */}
        <Envelope
          fresh={!!incoming}
          note={(incoming ? "From. " : "To. ") + (other?.name ?? "너")}
          label={incoming ? "새로 온 편지 열기" : "밤 편지지 꺼내기"}
          onPress={() =>
            incoming ? setOpenedLetter(incoming) : setSheet("letter")
          }
        />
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
              showsHorizontalScrollIndicator={false}
              snapToInterval={album.width + 12}
              decelerationRate="fast"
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
                      (photo.caption || "사진") + ", " + author + " " + time
                    }
                    style={homeStyles.moment}
                    onPress={() => setDetail(photo)}
                  >
                    <Pic photo={photo} style={{ aspectRatio: 4 / 5 }} />
                    {!!photo.caption && (
                      <Text numberOfLines={2} style={styles.bold}>
                        {photo.caption}
                      </Text>
                    )}
                    <View
                      style={[
                        styles.row,
                        { justifyContent: "flex-start", gap: 6 },
                      ]}
                    >
                      <Who id={photo.author} />
                      <Text style={homeStyles.byline}>
                        {author}, {time}
                      </Text>
                    </View>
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
    plan: <PlanCard />,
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
    foods: <FoodsBlock data={data} />,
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
          <Text style={homeStyles.stamp}>
            {asDate(data.today).toLocaleDateString("ko-KR", {
              month: "long",
              day: "numeric",
              weekday: "short",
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
              size={17}
              tintColor={color.ink}
            />
          </Pressable>
        </View>
        <View style={[styles.row, { alignItems: "flex-end" }]}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={data.title + " 이름 변경"}
            style={{ flex: 1, gap: 4 }}
            onPress={() => {
              setSheet("name");
            }}
          >
            <Text style={homeStyles.name} numberOfLines={2}>
              {data.title}
            </Text>
            <Text style={styles.text}>
              만난 지{" "}
              <Text style={styles.bold}>
                {dayDiff(data.today, data.since) + 1}일째
              </Text>
            </Text>
          </Pressable>
          <View>
            <SpaceIcon size={92} />
            {floats.map((id) => (
              <FloatHeart
                key={id}
                onDone={() => setFloats((all) => all.filter((f) => f !== id))}
              />
            ))}
          </View>
        </View>
        <View style={[styles.row, { gap: 12 }]}>
          {missed ? (
            <View style={homeStyles.note}>
              <Text style={styles.bold}>
                {other?.name ?? "상대"}님이 보고 싶대요
              </Text>
              <Text style={homeStyles.noteTime}>{missed}</Text>
            </View>
          ) : (
            <Text style={[styles.text, { flex: 1 }]}>
              {next.count}주년까지 {dayDiff(next.date, data.today)}일
            </Text>
          )}
          <MissYouButton
            onSent={() => setFloats((all) => [...all, Date.now()])}
          />
        </View>
      </View>
      {memory && (
        <Card>
          <H>{memory.back}년 전 오늘</H>
          <Hint>
            {asDate(memory.day).toLocaleDateString("ko-KR", {
              year: "numeric",
              month: "long",
              day: "numeric",
            })}
          </Hint>
          {memory.photos.length > 0 && (
            <FlatList
              horizontal
              showsHorizontalScrollIndicator={false}
              data={memory.photos}
              keyExtractor={(p) => p.id}
              contentContainerStyle={{ gap: 8 }}
              renderItem={({ item }) => (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={item.caption || "그날의 사진"}
                  onPress={() => setDetail(item)}
                >
                  <Pic photo={item} style={{ width: 120 }} />
                </Pressable>
              )}
            />
          )}
          {memory.letters.map((l) => (
            <Pressable
              key={l.id}
              accessibilityRole="button"
              accessibilityLabel={`${memberName(data, l.author)}의 편지 열기`}
              onPress={() => setOpenedLetter(l)}
              style={[
                styles.row,
                { justifyContent: "flex-start", minHeight: 44 },
              ]}
            >
              <Who id={l.author} />
              <Text style={[styles.bold, { flex: 1 }]} numberOfLines={1}>
                {l.title || (l.body ?? "").split("\n")[0] || "그날의 편지"}
              </Text>
            </Pressable>
          ))}
        </Card>
      )}
      {ordered.map((id) => (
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
      {sheet === "upload" && <Upload close={() => setSheet(null)} />}
      {sheet === "letter" && (
        <Compose photo={recent} close={() => setSheet(null)} />
      )}
      {sheet === "name" && <RenameSpace close={() => setSheet(null)} />}
      {detail && <PhotoDetail photo={detail} close={() => setDetail(null)} />}
    </Screen>
  );
}

// One photo fills most of the card width so the next one peeks in, like an album.
const album = { width: 232 };
const homeStyles = StyleSheet.create({
  addPhoto: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    minHeight: 44,
    paddingHorizontal: 4,
  },
  moment: { width: album.width, marginRight: 12, gap: 6, paddingBottom: 6 },
  byline: { fontFamily: hand, fontSize: 19, color: color.muted },
  cover: { borderRadius: radius.card, padding: 18, gap: 12 },
  stamp: { fontFamily: hand, fontSize: 22, color: color.ink },
  edit: {
    width: 44,
    height: 44,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 22,
    backgroundColor: color.paper,
  },
  name: { fontSize: 30, fontWeight: "800", color: color.ink },
  note: {
    flex: 1,
    backgroundColor: color.cream,
    borderRadius: radius.photo,
    paddingHorizontal: 14,
    paddingVertical: 10,
    gap: 2,
    transform: [{ rotate: "-1deg" }],
  },
  noteTime: { fontFamily: hand, fontSize: 20, color: color.ink },
});
