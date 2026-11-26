import { useState, useCallback } from "react";
import { AppState } from "react-native";
import { useFocusEffect } from "expo-router";
import { fetch as streamFetch } from "expo/fetch";
import { API, request, type Itinerary } from "./data";

export function useItineraryStream(id: string | undefined, token: string) {
  const [snapshot, setSnapshot] = useState<{
    id: string;
    course: Itinerary | null;
    draft?: boolean;
  } | null>(null);
  const [viewers, setViewers] = useState<string[]>([]);
  useFocusEffect(
    useCallback(() => {
      if (!id || !token) return;
      const courseId = id;
      const base = "/itineraries/" + encodeURIComponent(id);
      let controller: AbortController | undefined,
        timer: ReturnType<typeof setTimeout> | undefined,
        sequence = 0,
        alive = true;
      async function sync(signal: AbortSignal) {
        const n = ++sequence;
        const { course, draft } = await request(base, token);
        if (alive && !signal.aborted && n === sequence)
          setSnapshot({ id: courseId, course, draft });
      }
      async function start() {
        if (controller || !alive || AppState.currentState === "background")
          return;
        const active = new AbortController();
        controller = active;
        const ping = setInterval(
          () =>
            void request(base + "/presence", token, "POST", {}).catch(() => {}),
          10000,
        );
        try {
          const res = await streamFetch(API + base + "/events", {
            headers: {
              Authorization: "Bearer " + token,
              Accept: "text/event-stream",
            },
            signal: active.signal,
          });
          if (!res.ok || !res.body) throw Error("stream");
          const reader = res.body.getReader(),
            decoder = new TextDecoder();
          let buffer = "";
          while (!active.signal.aborted) {
            const { done, value } = await reader.read();
            if (done) break;
            buffer += decoder.decode(value, { stream: true });
            let boundary;
            while ((boundary = buffer.indexOf("\n\n")) >= 0) {
              const frame = buffer.slice(0, boundary);
              buffer = buffer.slice(boundary + 2);
              const event = /^event: (.+)$/m.exec(frame)?.[1],
                data = /^data: (.+)$/m.exec(frame)?.[1];
              if (event === "sync") void sync(active.signal).catch(() => {});
              if (event === "presence" && data && !active.signal.aborted)
                setViewers(JSON.parse(data));
            }
          }
        } catch {
        } finally {
          clearInterval(ping);
          if (controller === active) {
            controller = undefined;
            setViewers([]);
            if (alive && !active.signal.aborted)
              timer = setTimeout(start, 1500);
          }
        }
      }
      function stop() {
        clearTimeout(timer);
        controller?.abort();
        controller = undefined;
        setViewers([]);
      }
      void start();
      const sub = AppState.addEventListener("change", (state) => {
        if (state === "active") void start();
        else stop();
      });
      return () => {
        alive = false;
        sub.remove();
        stop();
      };
    }, [id, token]),
  );
  return { snapshot: snapshot?.id === id ? snapshot : null, viewers };
}
