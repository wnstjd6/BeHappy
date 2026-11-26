import React, { useEffect, useState } from "react";
import { Image, type ImageProps } from "react-native";
import { photoSource } from "./data";
import { deviceKey, unseal } from "./private-content";

function asBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).split(",")[1]);
    reader.onerror = () => reject(new Error("사진을 읽지 못했어요."));
    reader.readAsDataURL(blob);
  });
}
export function RoomPhoto({
  id,
  token,
  small = false,
  ...props
}: Omit<ImageProps, "source"> & {
  id: string;
  token: string;
  small?: boolean;
}) {
  const encrypted = id.startsWith("bhp1-");
  const ready = !!deviceKey(token);
  const [loaded, setLoaded] = useState<{
    id: string;
    token: string;
    uri: string;
  } | null>(null);
  useEffect(() => {
    setLoaded(null);
    if (!encrypted || !ready) return;
    const control = new AbortController();
    void (async () => {
      const source = photoSource(id, token, small);
      const response = await fetch(source.uri, {
        headers: source.headers,
        signal: control.signal,
      });
      if (!response.ok) return;
      const encoded = await asBase64(await response.blob());
      const plain = await unseal(token, id + "/photo", "bh1." + encoded, true);
      const mime = plain.startsWith("/9j/")
        ? "image/jpeg"
        : plain.startsWith("iVBOR")
          ? "image/png"
          : plain.startsWith("UklGR")
            ? "image/webp"
            : null;
      if (!control.signal.aborted && mime)
        setLoaded({ id, token, uri: "data:" + mime + ";base64," + plain });
    })().catch(() => {});
    return () => control.abort();
  }, [id, token, small, encrypted, ready]);
  if (!encrypted)
    return <Image {...props} source={photoSource(id, token, small)} />;
  return (
    <Image
      {...props}
      source={
        ready && loaded?.id === id && loaded.token === token
          ? { uri: loaded.uri, cache: "reload" }
          : undefined
      }
    />
  );
}
