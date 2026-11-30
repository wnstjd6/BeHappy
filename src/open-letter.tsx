import { RoomPhoto } from "./room-photo";
import React, { useEffect, useState } from "react";
import { Alert, Pressable, StyleSheet, View } from "react-native";
import { Text } from "./typography";
import {
  asDate,
  memberName,
  request as api,
  unread,
  useRoom,
  type Letter,
} from "./data";
import {
  Button,
  Hint,
  Pic,
  Sheet,
  color,
  hand,
  radius,
  styles,
  useSubmit,
} from "./ui";
import { Compose } from "./moments";
import { lockNote } from "./letter-lock";
import { HandReplay, HandView, type Stroke } from "./handwriting";
import { BookmarkPicker } from "./couple-extras";
import { locateForLetter } from "./letter-location";

// Reading stays calm: the same cream sheet, no motion.
export function OpenLetter({
  letter,
  close,
}: {
  letter: Letter;
  close: () => void;
}) {
  const { data, write, token } = useRoom(),
    { busy, run } = useSubmit(),
    [editing, setEditing] = useState(false),
    [replying, setReplying] = useState(false),
    [pickingSticker, setPickingSticker] = useState(false),
    [big, setBig] = useState(false),
    // Following a reply thread switches the letter shown in this sheet.
    [id, setId] = useState(letter.id);
  const summary = data!.letters.find((l) => l.id === id);
  const [detail, setDetail] = useState<{ key: string; body: string } | null>(
      null,
    ),
    [failure, setFailure] = useState(false),
    [retry, setRetry] = useState(0);
  const accessible = !!summary && summary.body !== null;
  const key = id + ":" + token + ":" + summary?.version;
  useEffect(() => {
    let live = true;
    setFailure(false);
    if (accessible && summary?.version === undefined && summary?.body != null) {
      setDetail({ key, body: summary.body });
      return;
    }
    if (accessible)
      void api("/letters/" + id + "/content", token)
        .then((r) => {
          if (live) setDetail({ key, body: r.body });
        })
        .catch(() => {
          if (live) setFailure(true);
        });
    return () => {
      live = false;
    };
  }, [key, accessible, retry, summary?.body]);
  const ready = accessible && detail?.key === key;
  const current =
    ready && summary
      ? { ...summary, body: detail.body }
      : (summary ?? { ...letter, body: null, photo: null, hand: 0 });
  const parent = data!.letters.find((l) => l.id === current.replyTo);
  const replies = data!.letters
    .filter((l) => l.replyTo === current.id)
    .sort((x, y) => x.createdAt.localeCompare(y.createdAt));
  const mine = current.author === data!.me;
  const fresh = unread(current, data!.me);
  const [drawing, setDrawing] = useState<{
    key: string;
    strokes: Stroke[];
  } | null>(null);
  const [inkFailed, setInkFailed] = useState(false);
  const strokes = accessible && drawing?.key === key ? drawing.strokes : null;
  // Strokes load only for an opened handwritten letter (see /letters/:id/strokes).
  useEffect(() => {
    let live = true;
    setDrawing(null);
    setInkFailed(false);
    if (current.hand && current.body !== null)
      void api(`/letters/${current.id}/strokes`, token)
        .then((r) => {
          if (live)
            setDrawing({ key, strokes: (r as { strokes: Stroke[] }).strokes });
        })
        .catch(() => {
          if (live) setInkFailed(true);
        });
    return () => {
      live = false;
    };
  }, [
    current.id,
    current.hand,
    current.body !== null,
    current.version,
    token,
    retry,
  ]);
  // Reading it here is what clears the badge and the new-letter envelope.
  useEffect(() => {
    if (ready && fresh && (!current.hand || strokes?.length))
      void write(`/letters/${current.id}/read`, {}).catch(() => undefined);
  }, [ready, fresh, current.id, current.hand, strokes]);
  if (!summary)
    return (
      <Sheet title="우리의 편지" onClose={close}>
        <Hint>이 편지는 지워졌어요.</Hint>
      </Sheet>
    );
  if (editing && ready && current.body !== null)
    return <Compose editing={current} close={() => setEditing(false)} />;
  if (replying)
    return <Compose replyTo={current} close={() => setReplying(false)} />;
  function remove() {
    Alert.alert("이 편지를 지울까요?", "두 사람 모두에게서 사라져요.", [
      { text: "취소", style: "cancel" },
      {
        text: "지우기",
        style: "destructive",
        onPress: () =>
          void run(async () => {
            await write("/letters/" + current.id, {}, "DELETE");
            close();
          }),
      },
    ]);
  }
  const day = asDate(current.opensOn).toLocaleDateString("ko-KR", {
    month: "long",
    day: "numeric",
  });
  return (
    <Sheet title="우리의 편지" onClose={close}>
      {big && strokes && (
        <HandView
          strokes={strokes}
          paper={current.paper}
          close={() => setBig(false)}
        />
      )}
      {parent && (
        <ThreadLink letter={parent} answered onPress={() => setId(parent.id)} />
      )}
      {current.photo && (
        <RoomPhoto
          id={current.photo}
          token={token}
          accessibilityLabel="편지에 담긴 사진"
          resizeMode="cover"
          style={read.photo}
        />
      )}
      <View style={read.paper}>
        <View style={styles.row}>
          <Text style={read.meta}>
            From. {memberName(data!, current.author)}
          </Text>
          <Text style={read.meta}>{day}</Text>
        </View>
        {!!current.title && <Text style={styles.bold}>{current.title}</Text>}
        {strokes?.length ? (
          <HandReplay
            strokes={strokes}
            paper={current.paper}
            onEnlarge={() => setBig(true)}
          />
        ) : (
          <Text selectable style={read.body}>
            {accessible && current.hand && !strokes?.length
              ? inkFailed
                ? "손글씨를 불러오지 못했어요."
                : "손편지를 펼치고 있어요…"
              : accessible && !ready
                ? failure
                  ? "본문을 불러오지 못했어요."
                  : "편지를 펼치고 있어요…"
                : (current.body ??
                  lockNote(current) ??
                  day + "에 봉투가 열려요.")}
          </Text>
        )}
      </View>
      {(failure || inkFailed) && (
        <Button
          secondary
          title="편지 다시 열기"
          onPress={() => setRetry((n) => n + 1)}
        />
      )}
      {ready && (!current.hand || !!strokes?.length) && (
        <BookmarkPicker key={key} letter={current} />
      )}
      {ready && current.sticker !== undefined && (
        <View style={{ gap: 8 }}>
          {!!current.sticker && (
            <Text style={[styles.bold, { color: color.green }]}>
              {mine ? "상대가 붙인 스티커" : "내가 붙인 스티커"} ·{" "}
              {current.sticker}
            </Text>
          )}
          {!mine && (!current.hand || !!strokes?.length) && (
            <>
              <Button
                secondary
                title={
                  pickingSticker
                    ? "스티커 접기"
                    : current.sticker
                      ? "스티커 바꾸기"
                      : "스티커로 답하기"
                }
                disabled={busy}
                onPress={() => setPickingSticker(!pickingSticker)}
              />
              {pickingSticker && (
                <View
                  style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}
                >
                  {[
                    ...[
                      "덕분에 웃었어",
                      "안아 주고 싶어",
                      "오늘 이 말이 필요했어",
                    ].map((sticker) => ({
                      label: sticker,
                      value: { sticker },
                      key: sticker,
                    })),
                    ...data!.expressions.map((e) => ({
                      label: e.term,
                      value: { expression: e.id },
                      key: e.id,
                    })),
                    ...(current.sticker
                      ? [
                          {
                            label: "스티커 떼기",
                            value: { sticker: "" },
                            key: "clear",
                          },
                        ]
                      : []),
                  ].map((option) => (
                    <Pressable
                      key={option.key}
                      accessibilityRole="button"
                      disabled={busy}
                      style={read.sticker}
                      onPress={() =>
                        void run(async () => {
                          await write(
                            "/letters/" + id + "/sticker",
                            option.value,
                            "PUT",
                          );
                          setPickingSticker(false);
                        })
                      }
                    >
                      <Text style={styles.bold}>{option.label}</Text>
                    </Pressable>
                  ))}
                </View>
              )}
            </>
          )}
        </View>
      )}
      {!mine && ready && (
        <Button title="답장 쓰기" onPress={() => setReplying(true)} />
      )}
      {replies.length > 0 && <Text style={styles.bold}>이 편지에 온 답장</Text>}
      {replies.map((l) => (
        <ThreadLink key={l.id} letter={l} onPress={() => setId(l.id)} />
      ))}
      {mine && lockNote(current) && (
        <Hint>{lockNote(current)}. 아직 열어 보지 않았어요.</Hint>
      )}
      {!mine && current.body === null && current.lock && (
        <Button
          title={
            current.lock === "place" ? "여기서 열어 보기" : "오늘 꺼내 볼게요"
          }
          disabled={busy}
          onPress={() =>
            void run(async () => {
              const here =
                current.lock === "place" ? await locateForLetter() : {};
              await write(`/letters/${current.id}/open`, here);
            })
          }
        />
      )}
      {mine && (
        <>
          <Button
            secondary
            title="고치기"
            disabled={busy || !ready}
            onPress={() => setEditing(true)}
          />
          <Pressable
            accessibilityRole="button"
            disabled={busy}
            onPress={remove}
            style={{
              minHeight: 44,
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <Text style={[styles.bold, { color: color.muted }]}>
              이 편지 지우기
            </Text>
          </Pressable>
        </>
      )}
    </Sheet>
  );
}

// One line for a letter in the same reply thread.
function ThreadLink({
  letter: l,
  answered = false,
  onPress,
}: {
  letter: Letter;
  // Shown above a reply: the letter it answers.
  answered?: boolean;
  onPress: () => void;
}) {
  const { data } = useRoom();
  const from = memberName(data!, l.author);
  const line =
    l.title ||
    (l.body ?? "").split("\n")[0] ||
    (l.hand ? "손글씨 편지" : "편지");
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${answered ? "답장한 편지" : "답장"}, ${from}의 ${line} 열기`}
      onPress={onPress}
      style={({ pressed }) => [read.thread, pressed && { opacity: 0.7 }]}
    >
      <Text style={styles.hint}>
        {answered
          ? `${l.author === data!.me ? "내" : from + "의"} 편지에 대한 답장이에요`
          : `From. ${from}`}
      </Text>
      <Text style={styles.bold} numberOfLines={1}>
        {line}
      </Text>
    </Pressable>
  );
}

const read = StyleSheet.create({
  sticker: {
    maxWidth: "100%",
    minHeight: 44,
    paddingVertical: 8,
    paddingHorizontal: 14,
    justifyContent: "center",
    backgroundColor: color.paper,
    borderColor: color.green,
    borderWidth: 1,
    borderRadius: 18,
  },
  thread: {
    borderWidth: 1,
    borderColor: color.line,
    borderRadius: radius.card,
    paddingHorizontal: 14,
    paddingVertical: 10,
    gap: 2,
  },
  photo: {
    width: "100%",
    aspectRatio: 1.4,
    borderRadius: radius.photo,
    backgroundColor: color.faint,
  },
  paper: {
    backgroundColor: color.cream,
    borderRadius: radius.card,
    borderWidth: 1,
    borderColor: color.line,
    paddingHorizontal: 20,
    paddingTop: 16,
    paddingBottom: 28,
    gap: 14,
  },
  meta: { fontFamily: hand, fontSize: 21, color: color.ink },
  body: { fontSize: 17, lineHeight: 30, color: color.ink },
});
