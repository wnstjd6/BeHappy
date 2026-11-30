import React, { useRef, useState } from "react";
import { FlatList, ScrollView, useWindowDimensions, View } from "react-native";
import { Text } from "../src/typography";
import { useLocalSearchParams } from "expo-router";
import { useRoom, type Question } from "../src/data";
import { QuestionCard } from "../src/question";
import { Button, Hint, color, styles } from "../src/ui";

export default function Questions() {
  const { data } = useRoom();
  const { width } = useWindowDimensions();
  const { day } = useLocalSearchParams<{ day?: string }>();
  const [page, setPage] = useState<number | null>(null);
  const pager = useRef<FlatList<Question>>(null);
  if (!data) return null;
  const list = data.questions;
  const initial = Math.max(
    0,
    list.findIndex((question) => question.day === day),
  );
  if (!list.length)
    return (
      <View style={{ padding: 20 }}>
        <Hint>아직 모인 질문이 없어요.</Hint>
      </View>
    );
  const current = Math.min(list.length - 1, Math.max(0, page ?? initial));
  function turn(index: number) {
    pager.current?.scrollToIndex({ index, animated: false });
    setPage(index);
  }
  return (
    <View style={{ flex: 1, backgroundColor: color.canvas }}>
      <View style={[styles.row, { paddingHorizontal: 16, flexWrap: "wrap" }]}>
        <Button
          secondary
          title="더 최근 질문"
          disabled={current === 0}
          onPress={() => turn(current - 1)}
        />
        <Text style={styles.hint}>
          {current + 1} / {list.length}
        </Text>
        <Button
          secondary
          title="더 지난 질문"
          disabled={current === list.length - 1}
          onPress={() => turn(current + 1)}
        />
      </View>
      <FlatList
        ref={pager}
        horizontal
        initialScrollIndex={initial}
        getItemLayout={(_, index) => ({
          length: width,
          offset: width * index,
          index,
        })}
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        data={list}
        keyExtractor={(q) => q.day}
        onMomentumScrollEnd={(e) =>
          setPage(Math.round(e.nativeEvent.contentOffset.x / width))
        }
        renderItem={({ item }) => (
          <ScrollView
            style={{ width }}
            contentContainerStyle={{ padding: 16, paddingBottom: 48 }}
          >
            <QuestionCard question={item} inline />
          </ScrollView>
        )}
      />
    </View>
  );
}
