import React, { useEffect, useState } from "react";
import {
  Alert,
  Image,
  Linking,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { SymbolView } from "expo-symbols";
import { FIRST_LINE, SendAway } from "./envelope";
import { AttachPhoto } from "./attach-photo";
import { Choices, LockPicker, lockNote, type Lock } from "./letter-lock";
import { HandPad, HandReplay, type Paper, type Stroke } from "./handwriting";
import * as Picker from "expo-image-picker";
import {
  anniversary,
  asDate,
  keyForWrite,
  localDay,
  memberName,
  request as api,
  useRoom,
  type Letter,
  type Photo,
} from "./data";
import {
  Button,
  Card,
  Entry,
  H,
  Hint,
  P,
  Pic,
  Sheet,
  color,
  hand,
  styles,
  useSubmit,
  radius,
} from "./ui";

const batchLimit = 8;
type PendingPhoto = {
  request: string;
  uri: string;
  image: string;
  caption: string;
  place: string;
};

export function Upload({ close, day }: { close: () => void; day?: string }) {
  const { data, write } = useRoom(),
    { busy, run } = useSubmit();
  const [photos, setPhotos] = useState<PendingPhoto[]>([]);
  const [selected, setSelected] = useState("");
  const [progress, setProgress] = useState("");
  // One record: every photo in this sheet shares the post id, line and place.
  const [post] = useState(keyForWrite),
    [caption, setCaption] = useState(""),
    [place, setPlace] = useState("");
  const on = day ?? data!.today;
  const label =
    on === data!.today
      ? "오늘의 일상"
      : asDate(on).toLocaleDateString("ko-KR", {
          month: "long",
          day: "numeric",
        }) + "의 일상";
  const current =
    photos.find((photo) => photo.request === selected) ?? photos[0];
  const remaining = batchLimit - photos.length;
  async function choose(camera: boolean) {
    if (remaining <= 0) return;
    if (camera) {
      const granted = await Picker.requestCameraPermissionsAsync();
      if (!granted.granted) {
        Alert.alert(
          "카메라를 사용할 수 없어요.",
          "설정에서 카메라 접근을 허용하거나 앨범에서 골라 주세요.",
          [
            { text: "닫기" },
            { text: "설정 열기", onPress: () => void Linking.openSettings() },
          ],
        );
        return;
      }
    }
    const options: Picker.ImagePickerOptions = {
      mediaTypes: ["images"],
      base64: true,
      quality: 0.65,
    };
    const result = camera
      ? await Picker.launchCameraAsync(options)
      : await Picker.launchImageLibraryAsync({
          ...options,
          allowsMultipleSelection: remaining > 1,
          selectionLimit: remaining,
          orderedSelection: remaining > 1,
        });
    if (result.canceled) return;
    const added: PendingPhoto[] = [];
    for (const asset of result.assets.slice(0, remaining)) {
      if (
        asset.base64 &&
        asset.base64.length <= Math.ceil((8 * 1024 * 1024) / 3) * 4
      ) {
        added.push({
          request: keyForWrite(),
          uri: asset.uri,
          image: asset.base64,
          caption: "",
          place: "",
        });
      }
    }
    if (added.length) {
      setPhotos((old) => [...old, ...added]);
      setSelected(added[0].request);
    }
    if (added.length < result.assets.length)
      Alert.alert(
        "일부 사진을 담지 못했어요.",
        "한 번에 8장까지, 사진 한 장당 8MB까지 담을 수 있어요.",
      );
  }
  async function share() {
    let sent = 0;
    try {
      for (const { request, image } of photos) {
        setProgress(sent + 1 + " / " + photos.length + "장 올리는 중…");
        await write("/photos", {
          request,
          image,
          caption,
          place,
          day: on,
          post,
        });
        sent++;
        setPhotos((old) => old.filter((photo) => photo.request !== request));
      }
    } catch (error) {
      const detail =
        error instanceof Error ? error.message : "연결을 확인해 주세요.";
      throw new Error(
        (sent ? sent + "장은 공유했어요. 남은 사진을 다시 올려 주세요. " : "") +
          detail,
      );
    } finally {
      setProgress("");
    }
    close();
  }
  return (
    <Sheet
      title={label}
      onClose={() => {
        if (!busy) close();
      }}
    >
      <Text style={styles.bold}>
        {asDate(on).toLocaleDateString("ko-KR", {
          year: "numeric",
          month: "long",
          day: "numeric",
          weekday: "short",
        })}{" "}
        캘린더에 저장돼요
      </Text>
      {!photos.length && (
        <Hint>한 번에 8장까지 골라 하나의 일상으로 남겨요.</Hint>
      )}
      <Button
        secondary
        title="앨범에서 고르기"
        disabled={busy || !remaining}
        onPress={() => void run(() => choose(false))}
      />
      <Button
        secondary
        title="카메라로 찍기"
        disabled={busy || !remaining}
        onPress={() => void run(() => choose(true))}
      />
      {current && (
        <>
          {photos.length > 1 && (
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={{ gap: 8 }}
            >
              {photos.map((photo, i) => (
                <Pressable
                  key={photo.request}
                  accessibilityRole="button"
                  accessibilityLabel={i + 1 + "번째 사진 선택"}
                  accessibilityState={{
                    selected: photo.request === current.request,
                  }}
                  disabled={busy}
                  onPress={() => setSelected(photo.request)}
                  style={{
                    padding: 2,
                    borderRadius: radius.photo,
                    borderWidth: 2,
                    borderColor:
                      photo.request === current.request
                        ? color.green
                        : "transparent",
                  }}
                >
                  <Image
                    source={{ uri: photo.uri }}
                    style={{
                      width: 54,
                      height: 54,
                      borderRadius: radius.photo,
                    }}
                  />
                </Pressable>
              ))}
            </ScrollView>
          )}
          <Image
            source={{ uri: current.uri }}
            accessibilityLabel="선택한 사진 미리보기"
            resizeMode="cover"
            style={{
              width: "100%",
              aspectRatio: 1.6,
              borderRadius: radius.photo,
            }}
          />
          <View style={styles.row}>
            <Hint>
              {photos.indexOf(current) + 1} / {photos.length}번째 사진
            </Hint>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="이 사진 빼기"
              disabled={busy}
              onPress={() =>
                setPhotos((old) =>
                  old.filter((photo) => photo.request !== current.request),
                )
              }
              style={{
                minHeight: 44,
                justifyContent: "center",
                paddingHorizontal: 6,
              }}
            >
              <Text style={{ color: color.green }}>이 사진 빼기</Text>
            </Pressable>
          </View>
        </>
      )}
      <Entry
        multiline
        placeholder="이날은 어땠어요? (선택)"
        accessibilityLabel="이날의 한 줄"
        value={caption}
        editable={!busy}
        onChangeText={setCaption}
        maxLength={200}
      />
      <Entry
        placeholder="어디였나요? (선택)"
        accessibilityLabel="장소"
        value={place}
        editable={!busy}
        onChangeText={setPlace}
        maxLength={80}
      />
      <Button
        title={
          progress ||
          (photos.length
            ? "사진 " + photos.length + "장으로 남기기"
            : "일상 남기기")
        }
        disabled={busy || !photos.length}
        onPress={() => void run(share)}
      />
    </Sheet>
  );
}
export function Compose({
  photo,
  scheduled = false,
  editing,
  replyTo,
  close,
}: {
  photo?: Photo;
  scheduled?: boolean;
  // Answering this letter; the reply is linked to it.
  replyTo?: Letter;
  // Rewriting one of my letters instead of writing a new one.
  editing?: Letter;
  close: () => void;
}) {
  const { data, write, token } = useRoom(),
    { busy, run } = useSubmit(),
    [request] = useState(keyForWrite);
  const dated =
    scheduled ||
    (!!editing && editing.opensOn > localDay(editing.createdAt, data!.zone));
  const [body, setBody] = useState(editing?.body ?? ""),
    [title, setTitle] = useState(editing?.title ?? ""),
    [day, setDay] = useState(
      editing?.opensOn ??
        (scheduled ? anniversary(data!.since, data!.today).date : data!.today),
    ),
    [sent, setSent] = useState(false),
    [lock, setLock] = useState<Lock>({ lock: "" }),
    [hand, setHand] = useState<"type" | "hand">(
      editing?.hand ? "hand" : "type",
    ),
    [strokes, setStrokes] = useState<Stroke[]>([]),
    [pad, setPad] = useState(false),
    [paper, setPaper] = useState<Paper>(editing?.paper ?? "plain");
  // A handwritten letter being rewritten starts from its own strokes.
  useEffect(() => {
    if (editing?.hand)
      void api(`/letters/${editing.id}/strokes`, token)
        .then((r) => setStrokes((r as { strokes: Stroke[] }).strokes))
        .catch(() => undefined);
  }, [editing?.id]);
  const byHand = hand === "hand";
  // Sealed until a day or a condition, the title is all the reader sees first.
  const needsTitle = (dated || !!lock.lock) && !title.trim();
  // A photo-back letter keeps its daily photo; others may tuck one in.
  const [attached, setAttached] = useState<string | null>(
    editing?.photo ?? null,
  );
  const to = data!.members.find((m) => m.id !== data!.me)?.name ?? "너";
  if (sent)
    return (
      <Sheet title="오늘 끝에, 너에게" onClose={close}>
        <SendAway
          to={to}
          title={title}
          body={body}
          strokes={byHand ? strokes : undefined}
          paper={paper}
          onDone={close}
        />
      </Sheet>
    );
  return (
    <Sheet
      title={
        editing
          ? "편지 고치기"
          : replyTo
            ? "답장 쓰기"
            : scheduled
              ? "기념일 편지"
              : "오늘 끝에, 너에게"
      }
      onClose={() => {
        if (!busy) close();
      }}
    >
      {photo && (
        <>
          <Pic photo={photo} style={{ width: "100%", aspectRatio: 2 }} />
          <Hint>{photo.caption || "이 사진의 뒷면에 편지를 남겨요."}</Hint>
        </>
      )}
      {replyTo && (
        <Hint>
          Re.{" "}
          {replyTo.title ||
            (replyTo.body ?? "").split("\n")[0] ||
            "손글씨 편지"}
        </Hint>
      )}
      <Entry
        label="봉투에 적을 제목"
        value={title}
        onChangeText={setTitle}
        accessibilityLabel="편지 제목"
        placeholder={dated ? "예: 우리 첫 크리스마스" : "예: 오늘 고마웠던 것"}
        maxLength={40}
      />
      {needsTitle && (
        <Hint>열리기 전에는 제목만 보여요. 제목을 꼭 적어 주세요.</Hint>
      )}
      {dated && (
        <>
          <Entry
            label="봉투를 열어볼 날"
            value={day}
            onChangeText={setDay}
            accessibilityLabel="공개 날짜"
            placeholder="YYYY-MM-DD"
            maxLength={10}
          />
        </>
      )}
      <Choices
        value={hand}
        options={[
          ["type", "타자로"],
          ["hand", "손글씨로"],
        ]}
        onChange={(next) => {
          setHand(next);
          if (next === "hand" && !strokes.length) setPad(true);
        }}
      />
      {pad && (
        <HandPad
          strokes={strokes}
          onChange={setStrokes}
          paper={paper}
          onPaper={setPaper}
          close={() => setPad(false)}
        />
      )}
      <View style={letter.paper}>
        {/* One line: who it's for, the day (a dated letter opens on its own day,
            so today's date would mislead), and the heart seal. */}
        <View style={letter.head}>
          <Text style={[letter.meta, { flex: 1 }]} numberOfLines={1}>
            To. {to}
          </Text>
          {!dated && (
            <Text style={letter.meta}>
              {asDate(data!.today).toLocaleDateString("ko-KR", {
                month: "long",
                day: "numeric",
              })}
            </Text>
          )}
          <View style={letter.seal}>
            <SymbolView
              name={{ ios: "heart.fill", android: "favorite" }}
              size={20}
              tintColor={color.heart}
            />
          </View>
        </View>
        {byHand ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={
              strokes.length ? "손글씨 이어 쓰기" : "손글씨로 쓰기"
            }
            onPress={() => setPad(true)}
            style={{ minHeight: 200, justifyContent: "center" }}
          >
            {strokes.length ? (
              <>
                <HandReplay strokes={strokes} paper={paper} still />
                <Text style={[styles.hint, { textAlign: "right" }]}>
                  눌러서 이어 쓰기
                </Text>
              </>
            ) : (
              <Text style={[styles.hint, { textAlign: "center" }]}>
                눌러서 손글씨로 써 주세요.
              </Text>
            )}
          </Pressable>
        ) : (
          <TextInput
            multiline
            scrollEnabled={false}
            autoFocus={!photo && !scheduled && !editing}
            accessibilityLabel="편지 본문"
            placeholder={FIRST_LINE}
            placeholderTextColor={color.muted}
            value={body}
            onChangeText={setBody}
            maxLength={6000}
            style={letter.body}
          />
        )}
      </View>
      {!photo && (
        <AttachPhoto kind="letter" value={attached} onChange={setAttached} />
      )}
      {!dated && !editing && <LockPicker value={lock} onChange={setLock} />}
      {dated && <Hint>받는 사람은 지정한 날짜부터 읽을 수 있어요.</Hint>}
      <Button
        title={
          editing ? "고친 편지 저장" : scheduled ? "봉투에 담기" : "편지 보내기"
        }
        disabled={
          busy ||
          (byHand ? !strokes.length : !body.trim()) ||
          needsTitle ||
          (lock.lock === "place" && !lock.place)
        }
        onPress={() =>
          void run(async () => {
            if (editing) {
              await write(
                "/letters/" + editing.id,
                {
                  body: byHand ? "" : body,
                  strokes: byHand ? strokes : [],
                  paper,
                  title,
                  opensOn: dated ? day : undefined,
                  photo: attached,
                },
                "PUT",
              );
              close();
              return;
            }
            await write("/letters", {
              request,
              body: byHand ? "" : body,
              strokes: byHand ? strokes : undefined,
              paper,
              title,
              opensOn: scheduled ? day : undefined,
              photo: photo?.id ?? attached,
              replyTo: replyTo?.id,
              ...lock,
            });
            setSent(true);
          })
        }
      />
    </Sheet>
  );
}
export function PhotoDetail({
  photo,
  close,
}: {
  photo: Photo;
  close: () => void;
}) {
  const { data, write } = useRoom(),
    { busy, run } = useSubmit(),
    [compose, setCompose] = useState(false);
  const latest = data!.photos.find((p) => p.id === photo.id) || photo;
  if (compose)
    return <Compose photo={latest} close={() => setCompose(false)} />;
  return (
    <Sheet title="오늘의 사진" onClose={close}>
      <Pic photo={latest} />
      <Text style={styles.bold}>
        {memberName(data!, latest.author)} · {latest.day}
      </Text>
      {!!latest.caption && <P>{latest.caption}</P>}
      {!!latest.place && <Hint>{latest.place}</Hint>}
      <Button title="사진 뒷면에 편지 쓰기" onPress={() => setCompose(true)} />
      <Button
        secondary
        disabled={busy}
        title={latest.saved ? "같이 갈 곳에서 빼기" : "같이 가자 · 후보에 담기"}
        onPress={() =>
          void run(async () => {
            await write(
              "/photos/" + latest.id + "/saved",
              { saved: !latest.saved },
              "PUT",
            );
          })
        }
      />
      {data!.letters
        .filter((l) => l.photo === latest.id)
        .map((l) => (
          <Card key={l.id}>
            <Hint>{memberName(data!, l.author)}의 편지</Hint>
            <P>{l.body ?? lockNote(l) ?? l.opensOn + "에 열리는 봉투예요."}</P>
          </Card>
        ))}
    </Sheet>
  );
}

const letter = StyleSheet.create({
  paper: {
    backgroundColor: color.cream,
    borderRadius: radius.card,
    borderWidth: 1,
    borderColor: color.line,
    paddingHorizontal: 20,
    paddingTop: 16,
    paddingBottom: 24,
    gap: 14,
  },
  head: { flexDirection: "row", alignItems: "center", gap: 10 },
  meta: { fontFamily: hand, fontSize: 22, lineHeight: 28, color: color.ink },
  // The same heart seal as on the envelope, so the sheet reads as its contents.
  seal: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: color.envelope,
    alignItems: "center",
    justifyContent: "center",
  },
  // Long Korean lines need room: 17pt with generous leading.
  body: {
    minHeight: 320,
    fontSize: 17,
    lineHeight: 30,
    color: color.ink,
    textAlignVertical: "top",
    padding: 0,
  },
});
