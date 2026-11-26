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
  const projectId = Constants.expoConfig?.extra?.eas?.projectId;
  if (!projectId) return null;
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
export const localDay = (iso: string, zone: string) =>
  new Intl.DateTimeFormat("en-CA", { timeZone: zone }).format(new Date(iso));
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
export type Stop = { time: string; place: string; note: string };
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
  members: { id: string; name: string }[];
  photos: Photo[];
  letters: Letter[];
  // Only the midpoint of both shared positions, never the partner's own.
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
const credentialKey = "twocut.session.v1";
// Development builds remember every member signed in on this device.
const devSessionsKey = "twocut.dev-sessions.v1";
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
export async function request(
  path: string,
  token?: string,
  method = "GET",
  body?: unknown,
) {
  const control = new AbortController(),
    timer = setTimeout(() => control.abort(), 30000);
  try {
    const res = await fetch(API + path, {
      method,
      signal: control.signal,
      headers: {
        ...(body ? { "Content-Type": "application/json" } : {}),
        ...(token ? { Authorization: "Bearer " + token } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
    });
    const data = await res.json();
    if (!res.ok)
      throw new ApiError(res.status, data.error || "요청을 마치지 못했어요.");
    return data;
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
  refresh: () => Promise<void>;
  connect: (action: "rooms" | "join", input: object) => Promise<void>;
  write: (path: string, body: object, method?: string) => Promise<any>;
  switchToPartner: () => Promise<void>;
};
const Context = createContext<Session | null>(null);
export function Provider({ children }: { children: React.ReactNode }) {
  const [token, setToken] = useState(""),
    [data, setData] = useState<Space | null>(null),
    [ready, setReady] = useState(false),
    [error, setError] = useState("");
  const sequence = useRef(0);
  useEffect(() => {
    SecureStore.getItemAsync(credentialKey)
      .then((v) => setToken(v || ""))
      .catch(() => setError("기기 연결 정보를 읽지 못했어요."))
      .finally(() => setReady(true));
  }, []);
  const refresh = useCallback(async () => {
    if (!token) return;
    const number = ++sequence.current;
    try {
      const state = await request("/state", token);
      if (number === sequence.current) {
        setData({
          ...state,
          mealPreferences: state.mealPreferences ?? [],
          home: state.home ?? defaultHome,
          expressions: state.expressions ?? [],
          wishes: state.wishes ?? [],
          foods: state.foods ?? [],
          marks: state.marks ?? [],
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
      if (number !== sequence.current) return;
      if (e instanceof ApiError && e.status === 401) {
        await SecureStore.deleteItemAsync(credentialKey).catch(() => undefined);
        if (number !== sequence.current) return;
        setData(null);
        setToken("");
        setError(
          "이 기기의 연결이 만료되었어요. 둘만의 공간에 다시 연결해 주세요.",
        );
      } else {
        setError((e as Error).message);
      }
    }
  }, [token]);
  useEffect(() => {
    if (!token) return;
    pushToken()
      .then(
        (push) => push && request("/push-token", token, "PUT", { token: push }),
      )
      .catch(() => undefined);
  }, [token]);
  useEffect(() => {
    if (!token) return;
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
  async function connect(action: "rooms" | "join", input: object) {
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
  async function write(path: string, body: object, method = "POST") {
    const r = await request(path, token, method, body);
    await refresh();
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
export function photoSource(id: string, token: string) {
  return {
    uri: API + "/photos/" + id,
    headers: { Authorization: "Bearer " + token },
  };
}
export function memberName(s: Space, id: string) {
  return id === s.me
    ? "나"
    : s.members.find((p) => p.id === id)?.name || "상대";
}
