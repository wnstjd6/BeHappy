import React, { useState } from "react";
import {
  FlatList,
  ScrollView,
  Text,
  useWindowDimensions,
  View,
} from "react-native";
import { useRoom } from "../src/data";
import { QuestionCard } from "../src/question";
import { color, styles } from "../src/ui";

export default function Questions() {
  const { data } = useRoom();
  const { width } = useWindowDimensions();
  const [page, setPage] = useState(0);
  if (!data) return null;
  const list = data.questions;
  return (
    <View style={{ flex: 1, backgroundColor: color.canvas }}>
      <Text style={[styles.hint, { textAlign: "center", paddingTop: 12 }]}>
        {page + 1} / {list.length}
      </Text>
      <FlatList
        horizontal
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
