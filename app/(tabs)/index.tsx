import { predict, recordOf } from "../../src/cycle.ts";
import { ComfortChoice } from "../../src/couple-extras";
import { useDraftExists } from "../../src/letter-drafts";
import React, { useEffect, useState } from "react";
import {
  FlatList,
  Pressable,
  StyleSheet,
  useWindowDimensions,
  View,
} from "react-native";
import { Text } from "../../src/typography";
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
import courses from "../../src/courses.json";
import { PlanCard } from "../../src/plan";
import { HomePhotos } from "../../src/home-photos";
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
  const { width, fontScale } = useWindowDimensions();
  const stackAnniversary = width / fontScale < 320;
  // `/?write=letter` opens the night letter straight away (links, reminders).
  const { write: opening } = useLocalSearchParams<{ write?: string }>();
  const { data, write } = useRoom(),
    [sheet, setSheet] = useState<"upload" | "name" | "letter" | "home" | null>(
      null,
    ),
    [openedLetter, setOpenedLetter] = useState<Letter | null>(null),
    [detail, setDetail] = useState<Photo | null>(null),
    [lastSend, setLastSend] = useState<{ member: string } | null>(null),
    [floats, setFloats] = useState<number[]>([]);
  useEffect(() => {
    if (!lastSend) return;
    const timer = setTimeout(() => setLastSend(null), 2400);
    return () => clearTimeout(timer);
  }, [lastSend]);
  useEffect(() => {
    if (opening === "letter") {
      setSheet("letter");
      router.setParams({ write: undefined });
    }
  }, [opening]);
  const nightDraft = useDraftExists(data?.me, "night");
  if (!data) return null;
  const justSent = lastSend?.member === data.me;
  const next = anniversary(data.since, data.today);
  // Member birthdays and hand-made "○○ 생일" marks both count.
  // Shown only while the partner shares their cycle and it is underway.
  const shared = data.cycles?.find((c) => c.member !== data.me && c.share);
  const partnerDay = shared
    ? predict(recordOf(shared.data), data.today)?.during
    : 0;
  const careFor = partnerDay
    ? {
        name: data.members.find((m) => m.id === shared!.member)?.name ?? "상대",
        day: partnerDay,
      }
    : null;
  const cake = data.upcoming.find(
    (e) => e.days === 0 && e.title.endsWith(" 생일"),
  );
  const todayPhotos = data.photos.filter((photo) => photo.day === data.today);
  const nightAction = nightDraft ? "쓰던 밤 편지 이어 쓰기" : "밤 편지 쓰기";
  const other = data.members.find((m) => m.id !== data.me);
  const incoming = data.letters.find((l) => unread(l, data.me));
  const memory = yearAgo(data);
  const cover = themes[data.home.theme];
  const course =
    courses[Math.abs(dayDiff(data.today, data.since)) % courses.length];
  const todayStamp = asDate(data.today).toLocaleDateString("ko-KR", {
    month: "long",
    day: "numeric",
  });
  const missed =
    data.nudge && Date.now() - Date.parse(data.nudge) < 12 * 3600000
      ? new Date(data.nudge).toLocaleTimeString("ko-KR", {
          timeZone: data.zone,
          hour: "numeric",
          minute: "2-digit",
        })
      : null;
  const blocks: Record<HomeBlock, React.ReactNode> = {
    letter: (
      <View style={homeStyles.section}>
        <H>하루 마무리</H>
        <Envelope
          fresh={!!incoming}
          note={(incoming ? "From. " : "To. ") + (other?.name ?? "너")}
          label={incoming ? "새로 온 편지 열기" : nightAction}
          action={
            incoming
              ? "새 편지 열기"
              : nightDraft
                ? "이어 쓰기"
                : "밤 편지 쓰기"
          }
          onPress={() =>
            incoming ? setOpenedLetter(incoming) : setSheet("letter")
          }
        />
        <ComfortChoice />
        {incoming && (
          <Button
            secondary
            title={nightAction}
            onPress={() => setSheet("letter")}
          />
        )}
      </View>
    ),
    photos: (
      <HomePhotos
        day={data.today}
        photos={todayPhotos}
        me={data.me}
        partner={other}
        onUpload={() => setSheet("upload")}
      />
    ),
    anniversary: (
      <Card>
        <H>다가오는 날</H>
        {data.upcoming.slice(0, 2).map((event) => (
          <View
            key={event.title + event.date}
            style={stackAnniversary ? { gap: 2 } : styles.row}
          >
            <View style={!stackAnniversary && { flex: 1 }}>
              <Text style={styles.text}>{event.title}</Text>
            </View>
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
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`데이트 코스 열기, ${course.area}, ${course.first}, ${course.second}`}
        onPress={() =>
          router.navigate({
            pathname: "/date",
            params: { course: course.first },
          })
        }
        style={({ pressed }) => [
          styles.card,
          homeStyles.course,
          pressed && { opacity: 0.8 },
        ]}
      >
        <View style={styles.row}>
          <H>데이트 코스</H>
          <View style={homeStyles.courseArea}>
            <Text style={homeStyles.areaStamp}>{course.area}</Text>
            <SymbolView
              name={{ ios: "chevron.right", android: "chevron_right" }}
              size={14}
              tintColor={color.green}
            />
          </View>
        </View>
        <View style={homeStyles.route}>
          <View style={homeStyles.stop}>
            <View style={homeStyles.rail}>
              <View style={homeStyles.firstDot} />
              <View style={homeStyles.routeLine} />
            </View>
            <Text style={[styles.bold, homeStyles.firstStop]}>
              {course.first}
            </Text>
          </View>
          <View style={homeStyles.stop}>
            <View style={homeStyles.rail}>
              <View style={homeStyles.lastDot} />
            </View>
            <Text style={[styles.text, { flex: 1 }]}>{course.second}</Text>
          </View>
        </View>
      </Pressable>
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
      <View
        style={[
          homeStyles.cover,
          { backgroundColor: cake ? color.peach : cover.cover },
        ]}
      >
        <View style={styles.row}>
          <View>
            <SpaceIcon size={48} />
            {floats.map((id) => (
              <FloatHeart
                key={id}
                onDone={() => setFloats((all) => all.filter((f) => f !== id))}
              />
            ))}
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={data.title + " 이름 변경"}
            style={{ flex: 1, minHeight: 44, justifyContent: "center" }}
            onPress={() => setSheet("name")}
          >
            <Text style={homeStyles.name}>{data.title}</Text>
            <Text style={homeStyles.stamp}>
              {todayStamp} · 만난 지 {dayDiff(data.today, data.since) + 1}일째
            </Text>
          </Pressable>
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
        <View style={[styles.row, homeStyles.message]}>
          {cake && !justSent && !missed && (
            <SymbolView
              name={{ ios: "birthday.cake.fill", android: "cake" }}
              size={30}
              tintColor={color.heart}
            />
          )}
          <View style={{ flex: 1, gap: 3 }}>
            {!justSent && missed && (
              <Text style={homeStyles.stamp}>{missed}</Text>
            )}
            <Text
              style={homeStyles.messageText}
              accessibilityLiveRegion="polite"
            >
              {justSent
                ? other
                  ? "보고 싶다고 전했어요"
                  : "마음을 남겼어요"
                : missed
                  ? `${other?.name ?? "상대"}님이 보고 싶대요`
                  : cake
                    ? `오늘은 ${cake.title}이에요`
                    : `${next.count}주년까지 ${dayDiff(next.date, data.today)}일`}
            </Text>
          </View>
          <MissYouButton
            key={data.me}
            sent={justSent}
            onSent={(animate) => {
              setLastSend({ member: data.me });
              if (animate) setFloats((all) => [...all, Date.now()]);
            }}
          />
        </View>
      </View>
      {careFor && (
        <Card>
          <Text style={styles.bold}>
            {careFor.name}님이 그날이에요 ({careFor.day}일째)
          </Text>
          <Hint>따뜻한 차 한 잔, 오늘은 일정을 조금 가볍게 잡아 보세요.</Hint>
        </Card>
      )}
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
      {sheet === "upload" && <Upload close={() => setSheet(null)} />}
      {sheet === "letter" && (
        <Compose
          suggestedPhoto={
            todayPhotos.find((p) => p.author !== data.me) ?? todayPhotos[0]
          }
          close={() => setSheet(null)}
        />
      )}
      {sheet === "name" && <RenameSpace close={() => setSheet(null)} />}
      {detail && <PhotoDetail photo={detail} close={() => setDetail(null)} />}
    </Screen>
  );
}

const homeStyles = StyleSheet.create({
  course: { gap: 15 },
  courseArea: {
    flexShrink: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  areaStamp: {
    flexShrink: 1,
    fontFamily: hand,
    fontSize: 21,
    color: color.green,
    textAlign: "right",
  },
  route: { paddingLeft: 2 },
  stop: { flexDirection: "row", gap: 10 },
  rail: { width: 10, alignItems: "center", paddingTop: 8 },
  firstDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: color.green,
  },
  routeLine: {
    flex: 1,
    width: 1,
    minHeight: 6,
    marginBottom: -8,
    backgroundColor: color.line,
  },
  lastDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    borderWidth: 1.5,
    borderColor: color.green,
  },
  firstStop: { flex: 1, paddingBottom: 8 },

  section: { gap: 8 },
  cover: {
    borderRadius: radius.card,
    paddingHorizontal: 18,
    paddingVertical: 14,
    gap: 10,
  },
  stamp: { fontFamily: hand, fontSize: 20, color: color.green },
  edit: {
    width: 44,
    height: 44,
    alignItems: "center",
    justifyContent: "center",
  },
  name: { fontSize: 22, fontWeight: "700", color: color.ink },
  message: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderColor: color.green,
    paddingTop: 12,
    gap: 10,
  },
  messageText: {
    fontSize: 24,
    fontWeight: "700",
    color: color.ink,
    letterSpacing: -0.7,
  },
});
