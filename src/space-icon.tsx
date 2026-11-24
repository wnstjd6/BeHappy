import React, { createContext, useContext, useState } from "react";
import { Image, Platform } from "react-native";
import { File, Paths } from "expo-file-system";
import * as SecureStore from "expo-secure-store";

const preference = "behappy.space-photo";
const IconContext = createContext<{
  photo: string | null;
  save: (source: string | null) => Promise<void>;
} | null>(null);

function storedPhoto() {
  if (Platform.OS !== "ios" && Platform.OS !== "android") return null;
  try {
    const name = SecureStore.getItem(preference);
    if (!name) return null;
    const file = new File(Paths.document, name);
    return file.exists ? file.uri : null;
  } catch {
    return null;
  }
}

export function SpaceIconProvider({ children }: { children: React.ReactNode }) {
  const [photo, setPhoto] = useState(storedPhoto);
  async function save(source: string | null) {
    let file: File | undefined;
    if (source) {
      const original = new File(source);
      file = new File(
        Paths.document,
        "space-icon-" + Date.now() + original.extension,
      );
      try {
        await original.copy(file);
        await SecureStore.setItemAsync(preference, file.name);
      } catch (error) {
        if (file.exists) file.delete();
        throw error;
      }
    } else {
      await SecureStore.deleteItemAsync(preference);
    }
    setPhoto(file?.uri ?? null);
    if (photo) {
      const previous = new File(photo);
      if (previous.exists) previous.delete();
    }
  }
  return (
    <IconContext.Provider value={{ photo, save }}>
      {children}
    </IconContext.Provider>
  );
}

export function useSpaceIcon() {
  return useContext(IconContext)!;
}

export function SpaceIcon({ size }: { size: number }) {
  const { photo } = useSpaceIcon();
  return (
    <Image
      accessible={false}
      source={photo ? { uri: photo } : require("../assets/bunny-piggy-letter.png")}
      resizeMode={photo ? "cover" : "contain"}
      style={{
        width: size,
        height: size,
        borderRadius: photo ? size * 0.3 : 0,
      }}
    />
  );
}
