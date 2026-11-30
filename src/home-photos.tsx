import React, { useState } from "react";
import { Pressable, StyleSheet, useWindowDimensions, View } from "react-native";
import { router } from "expo-router";
import { SymbolView } from "expo-symbols";
import { asDate, type Photo } from "./data";
import { Who } from "./day-log";
import { PhotoDetail } from "./moments";
import { Text } from "./typography";
import { Button, color, H, Pic, radius, styles } from "./ui";

export function HomePhotos({
  day,
  photos,
  me,
  partner,
  onUpload,
}: {
  day: string;
  photos: Photo[];
  me: string;
  partner?: { id: string; name: string };
  onUpload: () => void;
}) {
  const [album, setAlbum] = useState<Photo[] | null>(null);
  const { width, fontScale } = useWindowDimensions();
  const showInitial = width / fontScale >= 340;
  const date = asDate(day).toLocaleDateString("ko-KR", {
    month: "long",
    day: "numeric",
  });
  const people = [
    {
      id: partner?.id,
      label: partner ? partner.name + "의 일상" : "상대의 일상",
    },
    { id: me, label: "내 일상" },
  ];
  return (
    <View style={{ gap: 4 }}>
      <View style={[styles.row, { flexWrap: "wrap" }]}>
        <H>일상 공유</H>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={date + " 캘린더 기록 보기"}
          onPress={() =>
            router.navigate({ pathname: "/calendar", params: { day } })
          }
          style={s.date}
        >
          <Text style={[styles.hint, { color: color.green }]}>{date}</Text>
          <SymbolView
            name={{ ios: "chevron.right", android: "chevron_right" }}
            size={12}
            tintColor={color.green}
          />
        </Pressable>
      </View>
      {photos.length === 0 ? (
        <View style={{ gap: 10 }}>
          {/* A non-interactive preview of how both days sit side by side. */}
          <View
            accessible
            accessibilityLabel="예시: 사진을 올리면 두 사람의 하루가 나란히 보여요"
            style={[s.columns, s.sample]}
          >
            {people.map(({ id, label }, i) => (
              <View key={i} style={s.column}>
                <View style={s.byline}>
                  <Text numberOfLines={1} style={[styles.bold, { flex: 1 }]}>
                    {label}
                  </Text>
                </View>
                <View style={s.entry}>
                  <View style={s.blank}>
                    <SymbolView
                      name={{
                        ios: i ? "cup.and.saucer" : "fork.knife",
                        android: i ? "local_cafe" : "restaurant",
                      }}
                      size={24}
                      tintColor={color.muted}
                    />
                  </View>
                  <Text numberOfLines={1} style={styles.hint}>
                    {i ? "오후엔 라테 한 잔" : "점심은 김치찌개"}
                  </Text>
                </View>
              </View>
            ))}
          </View>
          <Text style={styles.hint}>
            예시예요. 사진을 올리면 둘의 하루가 이렇게 나란히 보여요.
          </Text>
          <Button secondary title="오늘 사진 남기기" onPress={onUpload} />
        </View>
      ) : (
        <View style={s.columns}>
          {people.map(({ id, label }) => {
            const mine = id === me;
            const items = photos.filter((photo) => photo.author === id);
            const cover = items[0];
            return (
              <View key={mine ? "me" : "partner"} style={s.column}>
                <View style={s.byline}>
                  {id && showInitial && <Who id={id} />}
                  <Text numberOfLines={1} style={[styles.bold, { flex: 1 }]}>
                    {label}
                  </Text>
                  {mine && cover && (
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel="내 일상 사진 더 올리기"
                      onPress={onUpload}
                      style={s.add}
                    >
                      <SymbolView
                        name={{ ios: "plus", android: "add" }}
                        size={17}
                        tintColor={color.green}
                      />
                    </Pressable>
                  )}
                </View>
                {cover ? (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={
                      label +
                      ", 사진 " +
                      items.length +
                      "장 보기" +
                      (cover.caption ? ", " + cover.caption : "")
                    }
                    onPress={() => setAlbum(items)}
                    style={s.entry}
                  >
                    <View>
                      <Pic photo={cover} />
                      {items.length > 1 && (
                        <Text style={s.count}>{items.length}장</Text>
                      )}
                    </View>
                    {!!cover.caption && (
                      <Text numberOfLines={1} style={styles.hint}>
                        {cover.caption}
                      </Text>
                    )}
                  </Pressable>
                ) : mine ? (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="오늘 내 일상 올리기"
                    onPress={onUpload}
                    style={s.entry}
                  >
                    <View style={[s.blank, s.upload]}>
                      <SymbolView
                        name={{ ios: "plus", android: "add" }}
                        size={25}
                        tintColor={color.green}
                      />
                    </View>
                    <Text style={[styles.hint, { color: color.green }]}>
                      오늘 내 일상 올리기
                    </Text>
                  </Pressable>
                ) : (
                  <View style={s.entry}>
                    <View style={s.blank}>
                      <SymbolView
                        name={{ ios: "photo", android: "image" }}
                        size={24}
                        tintColor={color.muted}
                      />
                    </View>
                    <Text style={styles.hint}>
                      {partner
                        ? "아직 사진이 없어요"
                        : "연결을 기다리고 있어요"}
                    </Text>
                  </View>
                )}
              </View>
            );
          })}
        </View>
      )}
      {album && (
        <PhotoDetail
          photo={album[0]}
          album={album}
          close={() => setAlbum(null)}
        />
      )}
    </View>
  );
}

const s = StyleSheet.create({
  date: { minHeight: 44, flexDirection: "row", alignItems: "center", gap: 4 },
  columns: { flexDirection: "row", gap: 12 },
  column: { flex: 1, minWidth: 0 },
  byline: { minHeight: 44, flexDirection: "row", alignItems: "center", gap: 5 },
  add: {
    width: 44,
    minHeight: 44,
    alignItems: "center",
    justifyContent: "center",
  },
  entry: { gap: 5 },
  blank: {
    width: "100%",
    aspectRatio: 1,
    borderRadius: radius.photo,
    borderWidth: 1,
    borderColor: color.line,
    alignItems: "center",
    justifyContent: "center",
  },
  upload: { backgroundColor: color.paper, borderStyle: "dashed" },
  sample: { opacity: 0.6 },
  count: {
    position: "absolute",
    bottom: 6,
    right: 6,
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: radius.control,
    overflow: "hidden",
    backgroundColor: color.scrim,
    color: color.paper,
    fontSize: 13,
    fontWeight: "600",
  },
});
