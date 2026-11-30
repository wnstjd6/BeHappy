import { requireOptionalNativeModule } from "expo";
import * as SecureStore from "expo-secure-store";
import type { Space } from "./data";

type CryptoModule = {
  confirmOwner(): Promise<boolean>;
  newKey(): string;
  newId(): string;
  fingerprint(key: string): string;
  seal(
    key: string,
    input: string,
    context: string,
    binary: boolean,
  ): Promise<string>;
  open(
    key: string,
    input: string,
    context: string,
    binary: boolean,
  ): Promise<string>;
};
type Privacy = {
  room: string;
  fingerprint: string | null;
  required: boolean;
  cycleSummary?: boolean;
  noteFingerprint?: string | null;
};
export type { Privacy };
const native = requireOptionalNativeModule<CryptoModule>("BeHappyPrivacy");
function crypto() {
  if (!native) throw Error("암호화 기능이 포함된 앱을 다시 설치해 주세요.");
  return native;
}
const sessions = new Map<
  string,
  {
    privacy: Privacy;
    key: string | null;
    noteKey: string | null;
    member: string;
  }
>();
const bookmarkValues = new Map<string, Map<string, string>>();
const item = (room: string, member: string) =>
  "behappy.private.v1." + room + "." + member;
export function forgetSession(token: string) {
  sessions.delete(token);
  bookmarkValues.delete(token);
}
export async function bindPrivacy(
  token: string,
  privacy: Privacy,
  member: string,
) {
  const old = sessions.get(token);
  if (
    old &&
    old.privacy.room === privacy.room &&
    old.member === member &&
    old.privacy.fingerprint === privacy.fingerprint &&
    old.privacy.required === privacy.required &&
    old.privacy.noteFingerprint === privacy.noteFingerprint
  )
    return;
  const slot = item(privacy.room, member);
  const [key, noteKey] = await Promise.all([
    SecureStore.getItemAsync(slot),
    SecureStore.getItemAsync(slot + ".notes"),
  ]);
  function matching(value: string | null, fingerprint?: string | null) {
    return value &&
      (!fingerprint || crypto().fingerprint(value) === fingerprint)
      ? value
      : null;
  }
  sessions.set(token, {
    privacy,
    key: matching(key, privacy.fingerprint),
    noteKey: matching(noteKey, privacy.noteFingerprint),
    member,
  });
}
export function deviceKey(token: string, personal = false) {
  const session = sessions.get(token);
  return (personal ? session?.noteKey : session?.key) ?? null;
}
export async function confirmKeyAccess() {
  if (typeof crypto().confirmOwner !== "function")
    throw Error("보안 업데이트가 포함된 앱을 설치해 주세요.");
  if (
    !(await crypto()
      .confirmOwner()
      .catch(() => false))
  )
    throw Error("열쇠를 보려면 기기의 잠금을 확인해 주세요.");
}
export function encryptDraft(deviceKey: string, field: string, json: string) {
  return crypto().seal(deviceKey, json, field, false);
}
export function decryptDraft(deviceKey: string, field: string, box: string) {
  return crypto().open(deviceKey, box, field, false);
}
export function newPrivateKey() {
  return crypto().newKey();
}
export async function keepKey(token: string, raw: string, personal = false) {
  const s = sessions.get(token);
  if (!s) throw Error("공간을 다시 열어 주세요.");
  const key = raw.trim();
  if (!/^[A-Za-z0-9+/]{43}=$/.test(key))
    throw Error("44자리 열쇠를 그대로 입력해 주세요.");
  const fingerprint = crypto().fingerprint(key);
  const expected = personal ? s.privacy.noteFingerprint : s.privacy.fingerprint;
  if (expected && expected !== fingerprint)
    throw Error(
      personal
        ? "보관해 둔 내 메모 열쇠를 확인해 주세요."
        : "이 공간의 열쇠와 달라요. 상대 기기에서 다시 확인해 주세요.",
    );
  await SecureStore.setItemAsync(
    item(s.privacy.room, s.member) + (personal ? ".notes" : ""),
    key,
    {
      keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
    },
  );
  if (personal) s.noteKey = key;
  else s.key = key;
  return fingerprint;
}
function context(token: string) {
  const s = sessions.get(token);
  if (!s?.key || !s.privacy.fingerprint)
    throw Error("설정의 ‘둘만의 암호화 열쇠’에서 이 기기를 연결해 주세요.");
  return {
    key: s.key,
    room: s.privacy.room,
    fingerprint: s.privacy.fingerprint,
    member: s.member,
  };
}
async function seal(
  token: string,
  field: string,
  input: string,
  binary = false,
) {
  const { key, room } = context(token);
  return (
    "bh1." +
    (await crypto().seal(
      key,
      input,
      JSON.stringify(["BeHappy", 1, room, field]),
      binary,
    ))
  );
}
export async function unseal(
  token: string,
  field: string,
  input: string,
  binary = false,
) {
  if (!input.startsWith("bh1."))
    throw Error("암호화된 기록 형식을 확인해 주세요.");
  const { key, room } = context(token);
  return crypto().open(
    key,
    input.slice(4),
    JSON.stringify(["BeHappy", 1, room, field]),
    binary,
  );
}
export function isProtected(token: string) {
  const p = sessions.get(token)?.privacy;
  return !!(p?.required || p?.fingerprint || deviceKey(token));
}
function noteContext(room: string, member: string, id: string) {
  return JSON.stringify(["BeHappy", 1, room, member, "like", id]);
}
export async function protectWrite(
  token: string,
  path: string,
  method: string,
  payload: any,
  hosted: boolean,
) {
  if (!payload) return payload;
  const noteWrite =
    (method === "POST" && path === "/likes") ||
    (method === "PUT" && /^\/likes\/[^/]+(?:\/seal)?$/.test(path));
  if (noteWrite) {
    const s = sessions.get(token);
    if (!s?.noteKey || !s.privacy.noteFingerprint)
      throw Error("취향 메모에서 내 메모 열쇠를 연결해 주세요.");
    const id =
      method === "POST" ? "bhn1-" + crypto().newId() : path.split("/")[2];
    const text = String(payload.text ?? "").trim();
    if (!text || text.length > 200)
      throw Error("메모는 200자까지 쓸 수 있어요.");
    return {
      ...payload,
      id,
      noteFingerprint: s.privacy.noteFingerprint,
      text:
        "bh1." +
        (await crypto().seal(
          s.noteKey,
          text,
          noteContext(s.privacy.room, s.member, id),
          false,
        )),
    };
  }
  const photo = method === "POST" && path === "/photos";
  const post = method === "PUT" && /^\/posts\/[^/]+$/.test(path);
  const letter =
    (method === "POST" && path === "/letters") ||
    (method === "PUT" && /^\/letters\/[^/]+$/.test(path));
  const bookmark =
    ["PUT", "DELETE"].includes(method) &&
    /^\/letters\/[^/]+\/bookmark$/.test(path);
  const cycle =
    method === "PUT" && (path === "/cycle" || path === "/cycle/summary");
  if (!photo && !post && !letter && !bookmark && !cycle) return payload;
  if (!isProtected(token) && !hosted) return payload;
  const { fingerprint, member } = context(token);
  const out = { ...payload, privateVersion: 1, fingerprint };

  if (letter) {
    const id =
      method === "POST" ? "bhl1-" + crypto().newId() : path.split("/")[2];
    const body = String(payload.body ?? "");
    if (body.length > 6000 || String(payload.title ?? "").length > 40)
      throw Error("편지 길이를 확인해 주세요.");
    out.id = id;
    out.body = await seal(token, id + "/body", body);
    out.preview = await seal(
      token,
      id + "/preview",
      Array.from(body).slice(0, 65).join(""),
    );
    out.title = payload.title
      ? await seal(token, id + "/title", payload.title)
      : "";
    if ("strokes" in payload)
      out.strokes = payload.strokes?.length
        ? await seal(token, id + "/strokes", JSON.stringify(payload.strokes))
        : "";
  }
  if (photo || post) {
    if (photo) {
      out.id = "bhp1-" + crypto().newId();
      out.image = await seal(token, out.id + "/photo", payload.image, true);
      out.post = payload.post || out.id;
    }
    const id = photo ? out.post : path.split("/")[2];
    const prefix = member + "/" + id;
    out.caption = payload.caption
      ? await seal(token, prefix + "/caption", payload.caption)
      : "";
    out.place = payload.place
      ? await seal(token, prefix + "/place", payload.place)
      : "";
  }
  if (cycle) {
    if (path === "/cycle")
      out.data = await seal(token, member + "/cycle", payload.data);
    if ((path === "/cycle/summary" || payload.share) && payload.summary)
      out.summary = await seal(
        token,
        member + "/cycle-summary",
        payload.summary,
      );
  }
  if (bookmark && payload.kind !== "hand") {
    const id = path.split("/")[2];
    const lookup = JSON.stringify([id, payload.quote]);
    const existing = bookmarkValues.get(token)?.get(lookup);
    if (method === "DELETE" && !existing)
      throw Error("편지갈피를 새로 불러와 주세요.");
    out.quote =
      existing ??
      (await seal(token, id + "/bookmark/" + member, payload.quote));
  }
  return out;
}
export async function openState(token: string, state: Space, summary: boolean) {
  if (!state.privacy) return state;
  // Never interpret another member's legacy full-history field as shared data.
  state.cycles = (state.cycles ?? []).filter(
    (c) => c.member === state.me || !!c.summary,
  );
  await bindPrivacy(token, state.privacy, state.me);
  for (const c of state.cycles) {
    if (c.member === state.me) c.previous = c.summary;
  }
  const noteKey = deviceKey(token, true);
  for (const note of state.likes ?? []) {
    if (!note.sealed) continue;
    const box = note.text;
    note.text = "";
    if (!noteKey || !state.privacy.noteFingerprint) continue;
    try {
      if (!box.startsWith("bh1.")) throw Error();
      note.text = await crypto().open(
        noteKey,
        box.slice(4),
        noteContext(state.privacy.room, state.me, note.id),
        false,
      );
    } catch {
      // A damaged note must not prevent opening other records, or be saved over.
      note.unreadable = true;
    }
  }
  if (!isProtected(token)) return state;
  const canRead = !!deviceKey(token) && !!state.privacy.fingerprint;
  const quotes = new Map<string, string>();
  for (const letter of state.letters) {
    if (!letter.sealed) {
      if (letter.id.startsWith("bhl1-"))
        throw Error("암호화된 편지를 확인하지 못했어요.");
      continue;
    }
    if (letter.title)
      letter.title = canRead
        ? await unseal(token, letter.id + "/title", letter.title)
        : "암호화된 편지";
    if (letter.body !== null)
      letter.body = canRead
        ? await unseal(
            token,
            letter.id + (summary ? "/preview" : "/body"),
            letter.body,
          )
        : null;
  }
  for (const photo of state.photos) {
    for (const name of ["caption", "place"] as const) {
      if (photo[name].startsWith("bh1."))
        photo[name] = canRead
          ? await unseal(
              token,
              photo.author + "/" + photo.post + "/" + name,
              photo[name],
            )
          : "";
    }
  }
  for (const c of state.cycles ?? []) {
    if (c.member !== state.me) c.data = "";
    if (c.data.startsWith("bh1."))
      c.data = canRead ? await unseal(token, c.member + "/cycle", c.data) : "";
    if (c.summary?.startsWith("bh1."))
      c.summary = canRead
        ? await unseal(token, c.member + "/cycle-summary", c.summary)
        : "";
  }
  for (const b of state.bookmarks ?? []) {
    const wire = b.quote;
    if (wire.startsWith("bh1."))
      b.quote = canRead
        ? await unseal(token, b.letter + "/bookmark/" + state.me, wire)
        : "";
    quotes.set(JSON.stringify([b.letter, b.quote]), wire);
  }
  bookmarkValues.set(token, quotes);
  return state;
}
