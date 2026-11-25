import React, { useState } from "react";
import { FlatList, ScrollView, useWindowDimensions, View } from "react-native";
import { Text } from "../src/typography";
import { useLocalSearchParams } from "expo-router";
import { useRoom } from "../src/data";
import { QuestionCard } from "../src/question";
import { color, styles } from "../src/ui";

export default function Questions() {
  const { data } = useRoom();
  const { width } = useWindowDimensions();
  const { day } = useLocalSearchParams<{ day?: string }>();
  const [page, setPage] = useState<number | null>(null);
  if (!data) return null;
  const list = data.questions;
  const initial = Math.max(
    0,
    list.findIndex((question) => question.day === day),
  );
  return (
    <View style={{ flex: 1, backgroundColor: color.canvas }}>
      <Text style={[styles.hint, { textAlign: "center", paddingTop: 12 }]}>
        {(page ?? initial) + 1} / {list.length}
      </Text>
      <FlatList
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
