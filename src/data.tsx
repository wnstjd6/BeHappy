import { privateLetterSearch } from "./letter-search";
import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";
import { AppState, Platform } from "react-native";
import Constants from "expo-constants";
import { requireOptionalNativeModule } from "expo";
import {
  forgetSession,
  isProtected,
  openState,
  protectWrite,
  unseal,
  type Privacy,
} from "./private-content";
import { defaultHome, type HomeLayout } from "./home-settings";
import * as SecureStore from "expo-secure-store";
import * as Notifications from "expo-notifications";

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
  }),
});
// Simulators and builds without an EAS project id cannot get a push token.
async function pushToken() {
  const projectId =
    Constants.easConfig?.projectId ??
    Constants.expoConfig?.extra?.eas?.projectId;
  if (!projectId) throw Error("이 빌드는 원격 알림 설정을 기다리고 있어요.");
  if (Platform.OS === "android")
    await Notifications.setNotificationChannelAsync("default", {
      name: "BeHappy",
      importance: Notifications.AndroidImportance.HIGH,
    });
  const { status } = await Notifications.requestPermissionsAsync();
  if (status !== "granted") return null;
  return (await Notifications.getExpoPushTokenAsync({ projectId })).data;
}

export type Photo = {
  id: string;
  author: string;
  day: string;
  createdAt: string;
  caption: string;
  place: string;
  saved: number;
  // Photos shared together share one post id (a single daily record).
  post: string;
};
export type Letter = {
  sealed?: number;
  sticker?: string;
  version?: number;
  id: string;
  author: string;
  photo: string | null;
  body: string | null;
  opensOn: string;
  createdAt: string;
  // Shown on the envelope, even while the letter is sealed.
  title: string;
  // "" opens by date; "place" near a spot; "hard" when the partner chooses.
  lock: "" | "place" | "hard";
  place: string;
  openedAt: string | null;
  // When the partner first read it; null while unread or still sealed.
  readAt: string | null;
  // 1 when written by hand; the strokes load separately when it is opened.
  hand: number;
  // The letter this one answers, if it is a reply.
  replyTo: string | null;
  // The paper a handwritten letter was written on.
  paper: "plain" | "lined" | "grid" | "dots";
};
// The couple's calendar day of a stored UTC timestamp (YYYY-MM-DD).
let localCalendar: { zone: string; formatter: Intl.DateTimeFormat } | undefined;
export function localDay(iso: string, zone: string) {
  if (localCalendar?.zone !== zone)
    localCalendar = {
      zone,
      formatter: new Intl.DateTimeFormat("en-CA", { timeZone: zone }),
    };
  return localCalendar.formatter.format(new Date(iso));
}
// A letter to me that I can read but have not opened yet.
export const unread = (l: Letter, me: string) =>
  l.author !== me && l.body !== null && !l.readAt;
export type DateLog = {
  id: string;
  author: string;
  day: string;
  first: string;
  second: string;
  area: string;
};
export type Stop = {
  time: string;
  place: string;
  note: string;
  suggestionId?: string;
  suggestedBy?: string;
};
export type Itinerary = {
  id: string;
  author: string;
  title: string;
  day: string;
  area: string;
  stops: Stop[];
  revision: number;
  // The last few saves, newest first: who changed what, and when.
  log: { author: string; at: string; note: string }[];
};
export type Review = {
  dateId: string;
  author: string;
  again: number;
  note: string;
  stars: number;
  photo: string | null;
};
export type Plan = {
  id: string;
  author: string;
  first: string;
  second: string;
  area: string;
  day: string;
  status: "pending" | "accepted" | "declined" | "replaced" | "done" | "missed";
};
export type Question = {
  day: string;
  prompt: string;
  unlocked: boolean;
  count: number;
  answers: { author: string; body: string }[];
};
type QuizPick = { self: number; guess: number };
export type QuizItem = {
  item: number;
  prompt: string;
  options: string[];
  mine: QuizPick | null;
  partner: QuizPick | null;
  waiting: boolean;
};
export type Expression = {
  id: string;
  author: string;
  term: string;
  meaning: string;
  origin: string;
  example: string;
  day: string;
  revision: number;
};
export type Space = {
  privacy?: Privacy;
  comforts?: { member: string; choice: string }[];
  supportsHandBookmarks?: boolean;
  bookmarks?: { letter: string; quote: string; kind?: "quote" | "hand" }[];
  picks: { member: string; place: string | null }[];
  mealPreferences: { author: string; avoid: string }[];
  expressions: Expression[];
  home: HomeLayout;
  wishes: { id: string; title: string; done: number }[];
  foods: {
    id: string;
    author: string;
    name: string;
    note: string;
    stars: number;
    day: string;
    photo: string | null;
  }[];
  marks: {
    id: string;
    author: string;
    title: string;
    day: string;
    yearly: number;
  }[];
  // Mine always; the partner's only while they share. data is {"starts": [...]}.
  cycles: {
    member: string;
    data: string;
    share: number;
    summary?: string;
    previous?: string;
  }[];
  // Only my own notes; the server never sends the partner's.
  likes: {
    unreadable?: boolean;
    sealed?: number;
    revision?: number;
    id: string;
    text: string;
    kind: string;
    done: number;
    createdAt: string;
  }[];
  upcoming: { id: string | null; title: string; date: string; days: number }[];
  questions: Question[];
  streak: number;
  nudge: string | null;
  plans: Plan[];
  itineraries: Itinerary[];
  quiz: QuizItem[];
  me: string;
  title: string;
  today: string;
  zone: string;
  since: string;
  invite: string | null;
  members: { id: string; name: string; birthday: string; blood: string }[];
  photos: Photo[];
  letters: Letter[];
  // Neighbourhood centre, based on two coarse area cells.
  meet: { mid: { lat: number; lng: number } | null; partnerAsked: boolean };
  dates: DateLog[];
  reviews: Review[];
};
const metroAddress = Constants.expoConfig?.hostUri;
const host = metroAddress
  ? new URL("http://" + metroAddress).hostname
  : Platform.OS === "android"
    ? "10.0.2.2"
    : "localhost";
export const API = (
  process.env.EXPO_PUBLIC_API_URL || "http://" + host + ":4318"
).replace(/\/$/, "");
// Ad-hoc simulator builds can share the default Keychain access group.
// Keep the original keys for installed BeHappy clients, and isolate other app IDs.
const nativeId = requireOptionalNativeModule<{ applicationId?: string }>(
  "ExpoApplication",
)?.applicationId;
const separateApp =
  Platform.OS === "ios" &&
  nativeId &&
  nativeId !== "com.behappy.couple" &&
  Constants.executionEnvironment !== "storeClient";
const sessionKey = API.startsWith("https://")
  ? "behappy.session." + new URL(API).hostname
  : "twocut.session.v1";
const credentialKey = separateApp ? nativeId + "." + sessionKey : sessionKey;
const devSessionsKey =
  separateApp || API.startsWith("https://")
    ? credentialKey + ".dev-members"
    : "twocut.dev-sessions.v1";
async function devSessions(): Promise<Record<string, string>> {
  try {
    return JSON.parse((await SecureStore.getItemAsync(devSessionsKey)) || "{}");
  } catch {
    return {};
  }
}
export const keyForWrite = () =>
  Date.now().toString(36) + "-" + Math.random().toString(36).slice(2);
export function dateKey(date: Date) {
  return [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, "0"),
    String(date.getDate()).padStart(2, "0"),
  ].join("-");
}
export function asDate(key: string) {
  const [y, m, d] = key.split("-").map(Number);
  return new Date(y, m - 1, d, 12);
}
export function dayDiff(a: string, b: string) {
  return Math.round(
    (Date.parse(a + "T12:00:00Z") - Date.parse(b + "T12:00:00Z")) / 86400000,
  );
}
export function anniversary(since: string, today: string) {
  const start = asDate(since),
    target = asDate(today);
  function inYear(year: number) {
    return dateKey(
      new Date(
        year,
        start.getMonth(),
        Math.min(
          start.getDate(),
          new Date(year, start.getMonth() + 1, 0).getDate(),
        ),
        12,
      ),
    );
  }
  let year = Math.max(start.getFullYear() + 1, target.getFullYear());
  if (inYear(year) < today) year++;
  return { date: inYear(year), count: year - start.getFullYear() };
}
export class ApiError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}
export function createLetterSearch(token: string) {
  if (isProtected(token) || API.startsWith("https://"))
    return privateLetterSearch(() => request("/state", token));
  return async (query: string): Promise<string[]> =>
    (await request("/letters/search?q=" + encodeURIComponent(query), token))
      .ids;
}
export async function request(
  path: string,
  token?: string,
  method = "GET",
  body?: unknown,
  cache?: { tag: string },
): Promise<any> {
  if (
    token &&
    (isProtected(token) || API.startsWith("https://")) &&
    path.startsWith("/letters/search?")
  ) {
    const query = new URLSearchParams(path.split("?")[1]).get("q") ?? "";
    return {
      ids: await privateLetterSearch(() => request("/state", token))(query),
    };
  }
  const payload = token
    ? await protectWrite(token, path, method, body, API.startsWith("https://"))
    : body;
  const control = new AbortController(),
    timer = setTimeout(
      () => control.abort(),
      API.startsWith("https:") ? 95000 : 30000,
    );
  let received = false;
  try {
    const res = await fetch(API + path, {
      method,
      signal: control.signal,
      headers: {
        "X-BeHappy-Notes": "1",
        ...(cache?.tag ? { "If-None-Match": cache.tag } : {}),
        ...(body ? { "Content-Type": "application/json" } : {}),
        ...(token ? { Authorization: "Bearer " + token } : {}),
      },
      body: payload ? JSON.stringify(payload) : undefined,
    });
    received = true;
    if (res.status === 304 && cache) return null;
    const data = await res.json();
    if (!res.ok)
      throw new ApiError(res.status, data.error || "요청을 마치지 못했어요.");
    let result = data;
    if (token && (path === "/state/summary" || path === "/state"))
      result = await openState(token, data, path.endsWith("/summary"));
    const id = path.split("/")[2];
    if (token && path.endsWith("/content") && data.sealed)
      result = { body: await unseal(token, id + "/body", data.body) };
    if (token && path.endsWith("/strokes") && data.sealedStrokes)
      result = {
        strokes: JSON.parse(
          await unseal(token, id + "/strokes", data.sealedStrokes),
        ),
      };
    if (cache) cache.tag = res.headers.get("etag") || "";
    return result;
  } catch (error) {
    if (error instanceof ApiError) throw error;
    if (control.signal.aborted)
      throw Error(
        "BeHappy 서버 응답이 늦어지고 있어요. 잠시 후 다시 시도해 주세요.",
      );
    if (error instanceof SyntaxError)
      throw Error(
        "BeHappy 서버의 응답을 읽을 수 없어요. 서버 주소를 확인해 주세요.",
      );
    if (received)
      throw Error(
        "기기에서 기록을 열 수 없어요. 설정에서 둘만의 암호화 열쇠를 확인해 주세요.",
      );
    const local = ["localhost", "127.0.0.1", "[::1]", "10.0.2.2"].includes(
      new URL(API).hostname,
    );
    throw Error(
      local
        ? "BeHappy 서버에 연결할 수 없어요. 컴퓨터에서 BeHappy 백엔드를 실행한 뒤 다시 시도해 주세요."
        : "BeHappy 서버에 연결할 수 없어요. 네트워크 연결과 서버 주소를 확인해 주세요.",
    );
  } finally {
    clearTimeout(timer);
  }
}
type Session = {
  token: string;
  data: Space | null;
  ready: boolean;
  error: string;
  pushStatus: string;
  registerPush: () => Promise<void>;
  refresh: (afterWrite?: boolean) => Promise<void>;
  connect: (
    action: "rooms" | "join" | "recover",
    input: object,
  ) => Promise<void>;
  write: (path: string, body: object, method?: string) => Promise<any>;
  switchToPartner: () => Promise<void>;
};
const Context = createContext<Session | null>(null);
export function Provider({ children }: { children: React.ReactNode }) {
  const [token, setToken] = useState(""),
    [data, setData] = useState<Space | null>(null),
    [ready, setReady] = useState(false),
    [error, setError] = useState("");
  const [pushStatus, setPushStatus] = useState("알림 연결을 확인하고 있어요.");
  const currentToken = useRef(token);
  currentToken.current = token;
  const active = useRef<{ token: string; pending: Promise<void> } | null>(null);
  const cache = useRef({ token: "", tag: "" });
  const migratingToken = useRef("");
  useEffect(() => {
    SecureStore.getItemAsync(credentialKey)
      .then(async (v) => {
        if (!v && !separateApp && credentialKey !== "twocut.session.v1") {
          v = await SecureStore.getItemAsync("twocut.session.v1");
          migratingToken.current = v ?? "";
        }
        if (!v) setData(null);
        setToken(v ?? "");
      })
      .catch(() => setError("기기 연결 정보를 읽지 못했어요."))
      .finally(() => setReady(true));
  }, []);
  const refresh = useCallback(
    async (afterWrite = false) => {
      if (!token) return;
      if (afterWrite) cache.current.tag = "";
      if (active.current?.token === token) {
        const pending = active.current.pending;
        await pending;
        if (!afterWrite || currentToken.current !== token) return;
        if (
          active.current?.token === token &&
          active.current.pending !== pending
        )
          return active.current.pending;
      }
      if (cache.current.token !== token) cache.current = { token, tag: "" };
      const fetchState = async () => {
        try {
          let state;
          try {
            state = await request(
              "/state/summary",
              token,
              "GET",
              undefined,
              cache.current,
            );
          } catch (e) {
            if (!(e instanceof ApiError && e.status === 404)) throw e;
            state = await request("/state", token);
          }
          if (!state) {
            if (currentToken.current === token) setError("");
            return;
          }
          if (currentToken.current === token) {
            if (migratingToken.current === token) {
              try {
                await SecureStore.setItemAsync(credentialKey, token);
              } catch (e) {
                cache.current.tag = "";
                throw e;
              }
              migratingToken.current = "";
              if (currentToken.current !== token) return;
            }
            setData({
              ...state,
              picks: state.picks ?? [],
              mealPreferences: state.mealPreferences ?? [],
              home: state.home ?? defaultHome,
              expressions: state.expressions ?? [],
              wishes: state.wishes ?? [],
              foods: state.foods ?? [],
              marks: state.marks ?? [],
              likes: state.likes ?? [],
              cycles: state.cycles ?? [],
              streak: state.streak ?? 0,
              nudge: state.nudge ?? null,
              plans: state.plans ?? [],
              itineraries: state.itineraries ?? [],
              quiz: state.quiz ?? [],
              upcoming: state.upcoming ?? [],
            });
            setError("");
          }
        } catch (e) {
          if (currentToken.current !== token) return;
          if (e instanceof ApiError && e.status === 401) {
            await SecureStore.deleteItemAsync(credentialKey).catch(
              () => undefined,
            );
            if (currentToken.current !== token) return;
            setData(null);
            setToken("");
            setError(
              "이 기기의 연결이 만료되었어요. 둘만의 공간에 다시 연결해 주세요.",
            );
          } else {
            setError((e as Error).message);
          }
        }
      };
      const pending = fetchState();
      active.current = { token, pending };
      try {
        await pending;
      } finally {
        if (active.current?.pending === pending) active.current = null;
      }
    },
    [token],
  );
  const registerPush = useCallback(async () => {
    if (!token) return;
    try {
      const push = await pushToken();
      await request("/push-token", token, "PUT", { token: push });
      if (currentToken.current === token)
        setPushStatus(
          push
            ? "이 기기가 상대의 알림을 받도록 등록됐어요."
            : "휴대폰 알림 권한이 꺼져 있어요.",
        );
    } catch (e) {
      if (currentToken.current === token)
        setPushStatus(
          e instanceof Error && e.message.includes("빌드")
            ? e.message
            : "알림 등록에 실패했어요. 다시 연결해 주세요.",
        );
    }
  }, [token]);
  useEffect(() => {
    void registerPush();
    const sub = AppState.addEventListener("change", (state) => {
      if (state === "active") void registerPush();
    });
    return () => sub.remove();
  }, [registerPush]);
  useEffect(() => {
    if (!token) return;
    // Rebind the device key after remount or Fast Refresh, even if the server state is unchanged.
    cache.current.tag = "";
    void refresh();
    const id = setInterval(() => {
      if (AppState.currentState === "active") void refresh();
    }, 5000);
    const sub = AppState.addEventListener("change", (s) => {
      if (s === "active") void refresh();
    });
    return () => {
      clearInterval(id);
      sub.remove();
    };
  }, [token, refresh]);
  async function connect(action: "rooms" | "join" | "recover", input: object) {
    const result = await request("/" + action, undefined, "POST", input);
    await SecureStore.setItemAsync(credentialKey, result.token);
    setToken(result.token);
  }
  useEffect(() => {
    if (!__DEV__ || !token || !data) return;
    devSessions()
      .then((all) =>
        SecureStore.setItemAsync(
          devSessionsKey,
          JSON.stringify({ ...all, [data.me]: token }),
        ),
      )
      .catch(() => undefined);
  }, [token, data?.me]);
  async function switchToPartner() {
    const partner = data?.members.find((m) => m.id !== data.me);
    if (!__DEV__ || !partner) return;
    const all = await devSessions();
    const next =
      all[partner.id] ||
      (await request("/dev/partner-token", token, "POST", {})).token;
    await SecureStore.setItemAsync(
      devSessionsKey,
      JSON.stringify({ ...all, [partner.id]: next }),
    );
    await SecureStore.setItemAsync(credentialKey, next);
    setData(null);
    setToken(next);
  }
  useEffect(() => () => forgetSession(token), [token]);
  async function write(path: string, body: object, method = "POST") {
    const r = await request(path, token, method, body);
    await refresh(true);
    return r;
  }
  return (
    <Context.Provider
      value={{
        token,
        data,
        ready,
        error,
        refresh,
        pushStatus,
        registerPush,
        connect,
        write,
        switchToPartner,
      }}
    >
      {children}
    </Context.Provider>
  );
}
export function useRoom() {
  const state = useContext(Context);
  if (!state) throw Error("Missing room provider");
  return state;
}
export function photoSource(id: string, token: string, small = false) {
  return {
    uri: API + "/photos/" + id + (small ? "?size=small" : ""),
    headers: { Authorization: "Bearer " + token },
  };
}
export function memberName(s: Space, id: string) {
  return id === s.me
    ? "나"
    : s.members.find((p) => p.id === id)?.name || "상대";
}
