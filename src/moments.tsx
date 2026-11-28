import React, { useEffect, useRef, useState } from "react";
import {
  Alert,
  FlatList,
  Image,
  Linking,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from "react-native";
import { Text, TextInput } from "./typography";
import { router } from "expo-router";
import { SymbolView } from "expo-symbols";
import { draftKey } from "./draft-files";
import { useLetterDraft } from "./letter-drafts";
import { FIRST_LINE, SendAway } from "./envelope";
import { AttachPhoto } from "./attach-photo";
import { LockPicker, lockNote } from "./letter-lock";
import { HandPad, HandReplay, type Stroke } from "./handwriting";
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
import { DateField } from "./date-field";
import {
  Button,
  Card,
  Disclosure,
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
  const { data, token, refresh } = useRoom(),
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
        await api("/photos", token, "POST", {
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
      if (sent) await refresh(true);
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
type ComposeProps = {
  photo?: Photo;
  suggestedPhoto?: Photo;
  scheduled?: boolean;
  // Answering this letter; the reply is linked to it.
  replyTo?: Letter;
  // Rewriting one of my letters instead of writing a new one.
  editing?: Letter;
  close: () => void;
};

export function Compose(props: ComposeProps) {
  const { data } = useRoom();
  if (!data) return null;
  const kind = props.editing
    ? "edit-" + props.editing.id
    : props.replyTo
      ? "reply-" + props.replyTo.id
      : props.photo
        ? "photo-" + props.photo.id
        : props.scheduled
          ? "scheduled"
          : "night";
  const id = draftKey(data.me, kind);
  return <ComposeForm key={id} {...props} draftId={id} />;
}

function ComposeForm({
  photo,
  suggestedPhoto,
  scheduled = false,
  editing,
  replyTo,
  close,
  draftId,
}: ComposeProps & { draftId: string }) {
  const { data, write, token } = useRoom(),
    { busy, run } = useSubmit();
  const dated =
    scheduled ||
    (!!editing && editing.opensOn > localDay(editing.createdAt, data!.zone));
  const {
    draft,
    update,
    clear,
    flush,
    closeWithDraft,
    edited,
    restored,
    loadState,
    retry,
  } = useLetterDraft(draftId, () => ({
    request: keyForWrite(),
    body: editing?.body ?? "",
    title: editing?.title ?? "",
    day:
      editing?.opensOn ??
      (scheduled ? anniversary(data!.since, data!.today).date : data!.today),
    lock: { lock: "" },
    hand: editing?.hand ? "hand" : "type",
    strokes: [],
    paper: editing?.paper ?? "plain",
    attached: editing?.photo ?? null,
  }));
  const { request, body, title, day, lock, hand, strokes, paper, attached } =
    draft;
  const [sent, setSent] = useState(false),
    [pad, setPad] = useState(false);
  const [detailsOpen, setDetailsOpen] = useState(
    !!(attached || lock.lock || (editing && !dated)),
  );
  useEffect(() => {
    if (restored)
      setDetailsOpen(!!(attached || lock.lock || (editing && !dated)));
  }, [restored]);
  const [loadingInk, setLoadingInk] = useState(!!editing?.hand && !restored);
  const [inkError, setInkError] = useState(false),
    [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (loadState !== "ready" || !editing?.hand || restored) return;
    let active = true;
    setInkError(false);
    setLoadingInk(true);
    void api(`/letters/${editing.id}/strokes`, token)
      .then((result) => {
        if (active)
          update({ strokes: (result as { strokes: Stroke[] }).strokes }, false);
      })
      .catch(() => {
        if (active) setInkError(true);
      })
      .finally(() => {
        if (active) setLoadingInk(false);
      });
    return () => {
      active = false;
    };
  }, [editing?.id, restored, loadState, token, attempt]);
  const byHand = hand === "hand";
  const titleRequired = dated || !!(editing?.lock || lock.lock);
  const needsTitle = titleRequired && !title.trim();
  const missingPlace = lock.lock === "place" && !lock.place;
  const envelopeFields = [!photo && "사진", !dated && !editing && "공개 조건"]
    .filter(Boolean)
    .join(" · ");
  const to = data!.members.find((m) => m.id !== data!.me)?.name ?? "너";
  if (loadState !== "ready")
    return (
      <Sheet title="편지 쓰기" onClose={close}>
        {loadState === "loading" ? (
          <Hint>초안을 확인하고 있어요.</Hint>
        ) : (
          <Button title="초안 다시 열기" onPress={retry} />
        )}
      </Sheet>
    );
  if (!restored && (loadingInk || inkError)) {
    return (
      <Sheet title="편지 고치기" onClose={close}>
        {inkError ? (
          <Button
            secondary
            title="손글씨 다시 불러오기"
            onPress={() => setAttempt(attempt + 1)}
          />
        ) : (
          <Hint>손글씨를 불러오고 있어요.</Hint>
        )}
      </Sheet>
    );
  }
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
        if (!busy) closeWithDraft(close);
      }}
    >
      {!editing &&
        data?.comforts
          ?.filter((c) => c.member !== data.me)
          .map((c) => (
            <Hint key={c.member}>
              {memberName(data, c.member)}님의 오늘 마음 · {c.choice}
            </Hint>
          ))}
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
      {pad && (
        <HandPad
          strokes={strokes}
          onChange={(strokes) => update({ strokes })}
          paper={paper}
          onPaper={(paper) => update({ paper })}
          close={() => setPad(false)}
        />
      )}
      <View style={letter.controls}>
        <Entry
          label={titleRequired ? "봉투에 적을 제목" : "봉투에 적을 제목 (선택)"}
          value={title}
          onChangeText={(title) => update({ title })}
          accessibilityLabel="편지 제목"
          placeholder={dated ? "우리 첫 크리스마스" : "오늘 고마웠던 것"}
          maxLength={40}
        />
        {needsTitle && <Hint>봉투가 열리기 전에는 제목만 보여요.</Hint>}
      </View>
      <View style={letter.paper}>
        <View style={letter.head}>
          <Text style={[letter.meta, { flexShrink: 1 }]}>To. {to}</Text>
          <View style={letter.postmark}>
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
            accessibilityLabel="편지 본문"
            placeholder={FIRST_LINE}
            placeholderTextColor={color.muted}
            value={body}
            onChangeText={(body) => update({ body })}
            maxLength={6000}
            style={letter.body}
          />
        )}
      </View>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={byHand ? "타자로 쓰기" : "손글씨로 쓰기"}
        onPress={() => {
          update({ hand: byHand ? "type" : "hand" });
          if (!byHand && !strokes.length) setPad(true);
        }}
        style={letter.mode}
      >
        <SymbolView
          name={
            byHand
              ? { ios: "keyboard", android: "keyboard" }
              : { ios: "pencil", android: "edit" }
          }
          size={17}
          tintColor={color.green}
        />
        <Text style={[styles.bold, { flexShrink: 1, color: color.green }]}>
          {byHand ? "타자로 쓰기" : "손글씨로 쓰기"}
        </Text>
      </Pressable>
      {!!envelopeFields && (
        <View style={letter.options}>
          <Disclosure
            label={envelopeFields}
            expanded={detailsOpen}
            onPress={() => setDetailsOpen(!detailsOpen)}
          />
          {detailsOpen && (
            <View style={{ gap: 12, paddingBottom: 12 }}>
              {!photo && (
                <>
                  {!attached && suggestedPhoto && (
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel="오늘 사진을 이 편지에 넣기"
                      style={[styles.row, { justifyContent: "flex-start" }]}
                      onPress={() => update({ attached: suggestedPhoto.id })}
                    >
                      <Pic photo={suggestedPhoto} style={{ width: 48 }} />
                      <Text style={[styles.bold, { flex: 1 }]}>
                        오늘 사진 넣기
                      </Text>
                    </Pressable>
                  )}
                  <AttachPhoto
                    kind="letter"
                    value={attached}
                    onChange={(attached) => update({ attached })}
                  />
                </>
              )}
              {!dated && !editing && (
                <LockPicker
                  value={lock}
                  onChange={(lock) => update({ lock })}
                />
              )}
            </View>
          )}
          {!detailsOpen && missingPlace && (
            <Hint>편지를 열 장소를 골라 주세요.</Hint>
          )}
          {!detailsOpen && (attached || lock.lock) && (
            <Hint>
              {[
                attached && "사진 1장",
                lock.lock === "place" && lock.place,
                lock.lock === "hard" && "힘든 날에 열기",
              ]
                .filter(Boolean)
                .join(" · ")}
            </Hint>
          )}
        </View>
      )}
      {dated && (
        <View style={{ gap: 6 }}>
          <DateField
            label="봉투를 열어볼 날"
            value={day}
            onChange={(day) => update({ day })}
            min={data?.today}
          />
          <Hint>이날부터 상대가 편지를 읽을 수 있어요.</Hint>
        </View>
      )}
      <Button
        title={
          editing ? "고친 편지 저장" : scheduled ? "봉투에 담기" : "편지 보내기"
        }
        disabled={
          busy ||
          (byHand ? !strokes.length : !body.trim()) ||
          needsTitle ||
          missingPlace
        }
        onPress={() =>
          void run(async () => {
            await flush();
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
              await clear();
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
            await clear();
            setSent(true);
          })
        }
      />
      <Hint>
        {edited
          ? "이 기기에 초안을 보관해요. 닫아도 이어 쓸 수 있어요."
          : "쓰던 편지는 이 기기에 자동 저장돼요."}
      </Hint>
      {edited && (
        <Button
          secondary
          title="초안 지우기"
          disabled={busy}
          onPress={() =>
            Alert.alert(
              "이 초안을 지울까요?",
              "이 기기에 저장한 초안을 지워요.",
              [
                { text: "취소", style: "cancel" },
                {
                  text: "지우기",
                  style: "destructive",
                  onPress: () =>
                    void run(async () => {
                      await clear();
                      close();
                    }),
                },
              ],
            )
          }
        />
      )}
    </Sheet>
  );
}
export function PhotoDetail({
  photo,
  album,
  close,
}: {
  photo: Photo;
  album?: Photo[];
  close: () => void;
}) {
  const { data, write } = useRoom(),
    { busy, run } = useSubmit(),
    [compose, setCompose] = useState(false);
  const [selected, setSelected] = useState(photo.id);
  const [pageWidth, setPageWidth] = useState(0);
  const pages = useRef<FlatList<Photo>>(null);
  const currentPhotos = new Map(data!.photos.map((p) => [p.id, p]));
  const items = album?.flatMap((p) => currentPhotos.get(p.id) ?? []);
  const index = Math.max(0, items?.findIndex((p) => p.id === selected) ?? 0);
  const latest = items?.[index] ?? currentPhotos.get(photo.id) ?? photo;
  if (items?.length === 0)
    return (
      <Sheet title="일상 사진" onClose={close}>
        <Hint>이날의 사진이 삭제되었어요.</Hint>
      </Sheet>
    );
  if (compose)
    return <Compose photo={latest} close={() => setCompose(false)} />;
  return (
    <Sheet
      title={
        album
          ? latest.author === data!.me
            ? "내 일상"
            : memberName(data!, latest.author) + "의 일상"
          : "오늘의 사진"
      }
      onClose={close}
    >
      {items && items.length > 1 ? (
        <View
          onLayout={(event) => setPageWidth(event.nativeEvent.layout.width)}
        >
          {pageWidth > 0 && (
            <FlatList
              key={pageWidth + "-" + items.length}
              ref={pages}
              horizontal
              pagingEnabled
              showsHorizontalScrollIndicator={false}
              data={items}
              initialScrollIndex={index}
              keyExtractor={(item) => item.id}
              getItemLayout={(_, i) => ({
                length: pageWidth,
                offset: pageWidth * i,
                index: i,
              })}
              onScroll={(e) => {
                const i = Math.round(e.nativeEvent.contentOffset.x / pageWidth);
                if (items[i]) setSelected(items[i].id);
              }}
              scrollEventThrottle={32}
              renderItem={({ item }) => (
                <Pic
                  photo={item}
                  resizeMode="contain"
                  style={{ width: pageWidth }}
                />
              )}
            />
          )}
          <View style={styles.row}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="이전 사진"
              disabled={index === 0}
              style={photoNav.arrow}
              onPress={() =>
                pages.current?.scrollToIndex({
                  index: index - 1,
                  animated: false,
                })
              }
            >
              <SymbolView
                name={{ ios: "chevron.left", android: "chevron_left" }}
                size={16}
                tintColor={index === 0 ? color.line : color.green}
              />
            </Pressable>
            <Text style={styles.hint}>
              {index + 1} / {items.length}장
            </Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="다음 사진"
              disabled={index === items.length - 1}
              style={photoNav.arrow}
              onPress={() =>
                pages.current?.scrollToIndex({
                  index: index + 1,
                  animated: false,
                })
              }
            >
              <SymbolView
                name={{ ios: "chevron.right", android: "chevron_right" }}
                size={16}
                tintColor={
                  index === items.length - 1 ? color.line : color.green
                }
              />
            </Pressable>
          </View>
        </View>
      ) : (
        <Pic photo={latest} resizeMode={album ? "contain" : "cover"} />
      )}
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
            {l.body !== null && (
              <Button
                secondary
                title="편지 전체 읽기"
                onPress={() => {
                  close();
                  router.navigate({
                    pathname: "/letters",
                    params: { id: l.id },
                  });
                }}
              />
            )}
          </Card>
        ))}
    </Sheet>
  );
}

const photoNav = StyleSheet.create({
  arrow: {
    width: 44,
    height: 44,
    alignItems: "center",
    justifyContent: "center",
  },
});

const letter = StyleSheet.create({
  controls: { gap: 6 },
  mode: {
    alignSelf: "flex-end",
    minHeight: 44,
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  options: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderColor: color.line,
    gap: 4,
  },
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
  head: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    columnGap: 10,
    rowGap: 2,
  },
  postmark: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    marginLeft: "auto",
  },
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
    minHeight: 172,
    fontSize: 17,
    lineHeight: 30,
    color: color.ink,
    textAlignVertical: "top",
    padding: 0,
  },
});
