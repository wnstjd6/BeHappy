import React, { useEffect, useState } from "react";
import { Pressable, View } from "react-native";
import { SymbolView } from "expo-symbols";
import { useRoom } from "./data";
import { lookupRegions, type Region } from "./nearby";
import { Text } from "./typography";
import { Button, Entry, Hint, color, styles } from "./ui";

export function RegionSearch({
  onPick,
  children,
}: {
  onPick: (region: Region) => void;
  children: React.ReactNode;
}) {
  const { token } = useRoom();
  const [query, setQuery] = useState("");
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState<{
    term: string;
    hits: Region[];
    failed?: boolean;
  } | null>(null);
  const term = query.trim();
  useEffect(() => {
    if (!term) return;
    let active = true;
    const timer = setTimeout(async () => {
      try {
        const hits = await lookupRegions(term, token);
        if (active) setResult({ term, hits });
      } catch {
        if (active) setResult({ term, hits: [], failed: true });
      }
    }, 350);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [term, token, attempt]);

  function results() {
    if (!term) return children;
    if (!result || result.term !== term)
      return <Hint>지역을 찾고 있어요…</Hint>;
    if (result.failed)
      return (
        <>
          <Hint>지역을 불러오지 못했어요.</Hint>
          <Button
            secondary
            title="다시 검색"
            onPress={() => {
              setResult(null);
              setAttempt((n) => n + 1);
            }}
          />
        </>
      );
    if (!result.hits.length)
      return (
        <Hint>검색 결과가 없어요. 동네나 역 이름으로 다시 찾아보세요.</Hint>
      );
    return result.hits.map((region) => (
      <Pressable
        key={region.address + region.lat + "," + region.lng}
        accessibilityRole="button"
        accessibilityLabel={
          region.name + ", " + region.address + " 주변 코스 보기"
        }
        onPress={() => onPick(region)}
        style={[styles.row, { minHeight: 48, paddingVertical: 6 }]}
      >
        <View style={{ flex: 1, gap: 4 }}>
          <Text style={styles.bold}>{region.name}</Text>
          <Hint>{region.address}</Hint>
        </View>
        <SymbolView
          name={{ ios: "chevron.right", android: "chevron_right" }}
          size={16}
          tintColor={color.muted}
        />
      </Pressable>
    ));
  }
  return (
    <>
      <Entry
        accessibilityLabel="지역 검색"
        placeholder="동네나 역 검색 · 망원동, 성수역"
        value={query}
        onChangeText={setQuery}
        maxLength={30}
        autoCorrect={false}
        returnKeyType="search"
        clearButtonMode="while-editing"
      />
      {results()}
    </>
  );
}
