import { quizItems } from "./questions.mjs";
import dailyQuestions from "./daily-questions.json" with { type: "json" };
import homeCatalog from "./home-catalog.json" with { type: "json" };
import { pushQueue } from "./push-queue.mjs";
import sharp from "sharp";
import { sqliteStore } from "./store-sqlite.mjs";
import { createHash, createHmac, randomBytes, randomUUID } from "node:crypto";

const inviteLifetime = 24 * 60 * 60 * 1000;
const inviteCode = (token, room, expires) =>
  createHmac("sha256", token)
    .update(JSON.stringify(["invite", room, expires]))
    .digest("hex")
    .slice(0, 12)
    .toUpperCase();
// Discard fine location before combining either person's position, including legacy rows.
const areaCoordinate = (value) => Math.round(value * 50) / 50;

const NUDGE_INTERVAL_MS = 2_000;
const NUDGE_PUSH_QUIET_MS = 30_000;
const digest = (value) => createHash("sha256").update(value).digest("hex");
const fail = (status, message) => {
  throw Object.assign(new Error(message), { status });
};
const clean = (value, limit, required = true) => {
  const text = typeof value === "string" ? value.trim() : "";
  if ((required && !text) || text.length > limit)
    fail(400, "입력한 내용의 길이를 확인해 주세요.");
  return text;
};
const encryptedMime = "application/vnd.behappy.encrypted";
function envelope(value, maxBytes, optional = false) {
  if (optional && (value === "" || value == null)) return "";
  if (
    typeof value !== "string" ||
    !value.startsWith("bh1.") ||
    value.length > 4 + 4 * Math.ceil((maxBytes + 28) / 3)
  )
    fail(400, "암호화한 내용의 형식을 확인해 주세요.");
  const encoded = value.slice(4),
    bytes = Buffer.from(encoded, "base64");
  if (
    bytes.length < 28 ||
    bytes.length > maxBytes + 28 ||
    bytes.toString("base64") !== encoded
  )
    fail(400, "암호화한 내용의 형식을 확인해 주세요.");
  return value;
}
function privateId(value, kind) {
  if (
    typeof value !== "string" ||
    !value.startsWith(kind + "-") ||
    !/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(
      value.slice(kind.length + 1),
    )
  )
    fail(400, "암호화한 기록 번호를 확인해 주세요.");
  return value;
}
// A stroke is { c: colour, w: size 1-3, p: [[x, y, ms], ...] } with x and y
// in canvas widths. A bare point list is an early stroke: ink, medium.
const MAX_POINTS = 60000;
const INKS = ["ink", "green", "heart"];
const asStroke = (s) => (Array.isArray(s) ? { c: "ink", w: 2, p: s } : s);
function cleanStrokes(value) {
  if (value === undefined || value === null) return "";
  let points = 0;
  const strokes = Array.isArray(value) ? value.map(asStroke) : null;
  const ok =
    strokes &&
    strokes.length <= 500 &&
    strokes.every(
      (stroke) =>
        stroke &&
        INKS.includes(stroke.c) &&
        [1, 2, 3].includes(stroke.w) &&
        Array.isArray(stroke.p) &&
        stroke.p.length > 0 &&
        (points += stroke.p.length) <= MAX_POINTS &&
        stroke.p.every(
          (p) =>
            Array.isArray(p) &&
            p.length === 3 &&
            p.every(Number.isFinite) &&
            p[0] >= -0.1 &&
            p[0] <= 1.1 &&
            p[1] >= -0.1 &&
            p[1] <= 40 &&
            p[2] >= 0 &&
            p[2] <= 3600000,
        ),
    );
  if (!ok) fail(400, "손글씨를 저장하지 못했어요. 다시 써 주세요.");
  return strokes.length
    ? JSON.stringify(
        strokes.map(({ c, w, p }) => ({
          c,
          w,
          p: p.map(([x, y, ms]) => [
            Math.round(x * 1e4) / 1e4,
            Math.round(y * 1e4) / 1e4,
            Math.round(ms),
          ]),
        })),
      )
    : "";
}
const PAPERS = ["plain", "lined", "grid", "dots"];
const cleanPaper = (value) => {
  if (value === undefined) return "plain";
  if (!PAPERS.includes(value)) fail(400, "편지지를 다시 골라 주세요.");
  return value;
};
const OPEN_RADIUS = 100;
// Haversine; NaN (missing or bad coordinates) never counts as near.
function metersBetween(a, b) {
  const rad = Math.PI / 180,
    dLat = (Number(b.lat) - a.lat) * rad,
    dLng = (Number(b.lng) - a.lng) * rad;
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(a.lat * rad) *
      Math.cos(Number(b.lat) * rad) *
      Math.sin(dLng / 2) ** 2;
  return 2 * 6371000 * Math.asin(Math.sqrt(h));
}
function validDay(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value || "")) return false;
  const date = new Date(value + "T12:00:00Z");
  return !isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}
// Rooms normally keep one time zone across consecutive requests.
let lastZone;
let dayFormatter;
export function calendarDay(now, zone) {
  if (!dayFormatter || zone !== lastZone) {
    dayFormatter = new Intl.DateTimeFormat("en", {
      timeZone: zone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    });
    lastZone = zone;
  }
  const parts = dayFormatter.formatToParts(now);
  return ["year", "month", "day"]
    .map((key) => parts.find((p) => p.type === key).value)
    .join("-");
}
function imageData(input) {
  if (
    typeof input !== "string" ||
    input.length > 12 * 1024 * 1024 ||
    !/^[A-Za-z0-9+/]+={0,2}$/.test(input)
  )
    fail(400, "다른 사진을 골라 주세요. 최대 8MB까지 올릴 수 있어요.");
  const bytes = Buffer.from(input, "base64");
  if (bytes.length > 8 * 1024 * 1024)
    fail(413, "사진이 커요. 8MB 이하의 사진을 골라 주세요.");
  const signature = bytes.subarray(0, 12).toString("hex");
  const mime = signature.startsWith("ffd8ff")
    ? "image/jpeg"
    : signature.startsWith("89504e470d0a1a0a")
      ? "image/png"
      : signature.startsWith("52494646") && signature.endsWith("57454250")
        ? "image/webp"
        : null;
  if (!mime) fail(400, "JPEG, PNG 또는 WebP 사진을 사용해 주세요.");
  return { bytes, mime };
}

function homeSettings(input) {
  if (
    !input ||
    typeof input.theme !== "string" ||
    !Object.hasOwn(homeCatalog.themes, input.theme) ||
    !Array.isArray(input.blocks) ||
    input.blocks.length > Object.keys(homeCatalog.blocks).length ||
    input.blocks.some(
      (key) =>
        typeof key !== "string" || !Object.hasOwn(homeCatalog.blocks, key),
    ) ||
    new Set(input.blocks).size !== input.blocks.length
  )
    fail(400, "홈에 담을 블록과 표지 색을 다시 확인해 주세요.");
  return { theme: input.theme, blocks: input.blocks };
}

function expressionFields(body) {
  return [
    clean(body.term, 60),
    clean(body.meaning, 400),
    clean(body.origin, 400, false),
    clean(body.example, 240, false),
  ];
}

const pushToken = /^Expo(nent)?PushToken\[[^\]]+\]$/;

export function shiftDay(day, days) {
  const date = new Date(day + "T12:00:00Z");
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}
const between = (a, b) =>
  Math.round(
    (Date.parse(a + "T12:00:00Z") - Date.parse(b + "T12:00:00Z")) / 86400000,
  );
// Feb 29 falls back to Feb 28 in common years.
function nextYearly(day, from) {
  const [, month, date] = day.split("-").map(Number);
  for (let year = Number(from.slice(0, 4)); ; year++) {
    const last = new Date(Date.UTC(year, month, 0)).getUTCDate();
    const next = [year, month, Math.min(date, last)]
      .map((v) => String(v).padStart(2, "0"))
      .join("-");
    if (next >= from) return next;
  }
}
export function upcoming(since, today, marks) {
  const hundred = Math.ceil((between(today, since) + 1) / 100) * 100;
  const yearly = nextYearly(since, today > since ? today : shiftDay(since, 1));
  const events = [
    ...[hundred, hundred + 100].map((n) => ({
      id: null,
      title: `우리 ${n}일`,
      date: shiftDay(since, n - 1),
    })),
    {
      id: null,
      title: `우리 ${yearly.slice(0, 4) - since.slice(0, 4)}주년`,
      date: yearly,
    },
    ...marks
      .map((m) => ({
        id: m.id,
        title: m.title,
        date: m.yearly ? nextYearly(m.day, today) : m.day,
      }))
      .filter((m) => m.date >= today),
  ];
  return events
    .sort((a, b) => a.date.localeCompare(b.date))
    .map((e) => ({ ...e, days: between(e.date, today) }));
}
function itineraryFields(body, today, editor, previous = []) {
  if (!validDay(body.day) || body.day < today)
    fail(400, "오늘이나 그 뒤의 날짜를 골라 주세요.");
  if (
    !Array.isArray(body.stops) ||
    !body.stops.length ||
    body.stops.length > 10
  )
    fail(400, "장소를 1곳에서 10곳까지 넣어 주세요.");
  const seen = new Set();
  const stops = body.stops.map((stop) => {
    const time = typeof stop?.time === "string" ? stop.time : "";
    if (time && !/^([01]\d|2[0-3]):[0-5]\d$/.test(time))
      fail(400, "시간은 14:30처럼 적어 주세요.");
    const suggestionId = stop?.suggestionId
      ? clean(stop.suggestionId, 100)
      : undefined;
    if (suggestionId && seen.has(suggestionId))
      fail(400, "같은 제안이 두 번 들어갔어요.");
    if (suggestionId) seen.add(suggestionId);
    const original =
      suggestionId && previous.find((s) => s.suggestionId === suggestionId);
    return {
      ...(suggestionId && {
        suggestionId,
        suggestedBy: original?.suggestedBy ?? editor,
      }),
      time,
      place: clean(stop.place, 80),
      note: clean(stop.note, 120, false),
    };
  });
  return {
    title: clean(body.title, 40),
    day: body.day,
    area: clean(body.area, 40, false),
    stops: JSON.stringify(stops),
  };
}
// What changed between two saves of a course, in a line a person reads.
export function courseChanges(before, after) {
  const notes = [];
  if (before.title !== after.title) notes.push(`제목 → ${after.title}`);
  if (before.day !== after.day) notes.push(`날짜 → ${after.day}`);
  if (before.area !== after.area)
    notes.push(after.area ? `동네 → ${after.area}` : "동네 지움");
  const old = JSON.parse(before.stops),
    next = JSON.parse(after.stops);
  for (let i = 0; i < Math.max(old.length, next.length); i++) {
    const [o, n, nth] = [old[i], next[i], `${i + 1}번째`];
    if (!o) notes.push(`${nth} 장소 추가 → ${n.place}`);
    else if (!n) notes.push(`${nth} 장소 빼기 → ${o.place}`);
    else {
      if (o.time !== n.time)
        notes.push(n.time ? `${nth} 시간 → ${n.time}` : `${nth} 시간 지움`);
      if (o.place !== n.place) notes.push(`${nth} 장소 → ${n.place}`);
      if (o.note !== n.note) notes.push(`${nth} 메모 고침`);
    }
  }
  return notes.join(", ");
}
function copula(word) {
  const code = word.charCodeAt(word.length - 1) - 0xac00;
  return code >= 0 && code < 11172 && code % 28 === 0 ? "예요" : "이에요";
}

export function createService(
  path,
  clock = () => new Date(),
  notify = (_messages) => {},
  dev = false,
  durablePush = false,
) {
  const store = typeof path === "string" ? sqliteStore(path) : path;
  const queue = durablePush ? pushQueue(store, notify) : null;
  async function purgeRemovedPhotos() {
    const pending = await store.transaction(({ all, files }) =>
      files ? all("SELECT object_key FROM pending_photo_deletes LIMIT 20") : [],
    );
    for (const { object_key } of pending) {
      await store.transaction(async ({ get, run, files }) => {
        const stillUsed = await get(
          "SELECT object_key FROM photos WHERE object_key=? UNION ALL SELECT object_key FROM photo_thumbnails WHERE object_key=? LIMIT 1",
          object_key,
          object_key,
        );
        if (!stillUsed) await files.remove(object_key);
        await run(
          "DELETE FROM pending_photo_deletes WHERE object_key=?",
          object_key,
        );
      });
    }
  }
  async function execute(method, args) {
    const messages = [];
    const result = await store.transaction(async (queries) => {
      const value = await actions(queries, clock, messages, dev)[method](
        ...args,
      );
      if (queue)
        for (const msg of messages)
          await queries.run(
            "INSERT INTO push_outbox(id,payload) VALUES(?,?)",
            randomUUID(),
            JSON.stringify(msg),
          );
      return value;
    });
    if (queue && (messages.length || method === "tick")) {
      const sending = queue
        .flush()
        .catch(() => console.error("푸시 전송을 다시 시도해요."));
      if (method === "tick") await sending;
    }
    if (!queue && messages.length) {
      try {
        await notify(messages.map(({ message }) => message));
      } catch {
        /* A failed push never undoes a save. */
      }
    }
    return result;
  }
  return {
    async handle(method, path, token, body, view) {
      const publicRequest =
        method === "POST" && ["/rooms", "/join", "/recover"].includes(path);
      if (!publicRequest && (typeof token !== "string" || !token))
        fail(401, "연결 정보를 다시 확인해 주세요.");
      return execute("handle", [method, path, token, body, view]);
    },
    tick: async () => {
      await execute("tick", []);
      await purgeRemovedPhotos();
    },
    close: () => store.close(),
  };
}

function actions({ get, all, run, files, bindMember }, clock, messages, dev) {
  async function readHome(roomId) {
    const row = await get(
      "SELECT settings,revision FROM home_layouts WHERE room=?",
      roomId,
    );
    return row
      ? { ...JSON.parse(row.settings), revision: row.revision }
      : { theme: "sprout", blocks: homeCatalog.defaultBlocks, revision: 0 };
  }
  // Push failures must never fail the write that triggered them.
  async function pushTo(room, except, title, body, path) {
    const recipients = await all(
      "SELECT id,push FROM members WHERE room=? AND id IS DISTINCT FROM ? AND push IS NOT NULL",
      room,
      except,
    );
    for (const { id, push } of recipients)
      messages.push({
        recipient: id,
        message: { to: push, title, body, sound: "default", data: { path } },
      });
  }
  const marksOf = async (room) =>
    await all(
      "SELECT id,author,title,day,yearly FROM marks WHERE room=? ORDER BY day",
      room,
    );
  // Birthdays ride along as yearly marks with no id, so they cannot be deleted.
  const datesOf = async (room) => [
    ...(await marksOf(room)),
    ...(
      await all(
        "SELECT name,birthday FROM members WHERE room=? AND birthday<>'' ORDER BY rowid",
        room,
      )
    ).map((m) => ({
      id: null,
      title: m.name + " 생일",
      day: m.birthday,
      yearly: 1,
    })),
  ];
  // Morning reminders: once per room-local day, from 9 a.m.
  async function tick() {
    const now = clock();
    await run(
      "DELETE FROM meets WHERE at < ?",
      new Date(+now - 3600000).toISOString(),
    );
    for (const room of await all("SELECT id,zone,since,notified FROM rooms")) {
      const today = calendarDay(now, room.zone);
      const hour = Number(
        new Intl.DateTimeFormat("en", {
          timeZone: room.zone,
          hour: "numeric",
          hourCycle: "h23",
        }).format(now),
      );
      if (room.notified === today || hour < 9) continue;
      await run("UPDATE rooms SET notified=? WHERE id=?", today, room.id);
      const tomorrow = shiftDay(today, 1);
      if (today.endsWith("-01"))
        await pushTo(
          room.id,
          null,
          "지난달 돌아보기가 준비됐어요",
          "한 달 동안 함께 남긴 것들을 모아 봤어요.",
          "/recap",
        );
      for (const e of upcoming(room.since, today, await datesOf(room.id))) {
        if (e.date === today)
          await pushTo(
            room.id,
            null,
            `오늘은 ${e.title}${copula(e.title)}`,
            "서로에게 한마디 남겨 볼까요?",
            "/anniversaries",
          );
        else if (e.date === tomorrow)
          await pushTo(
            room.id,
            null,
            `내일은 ${e.title}${copula(e.title)}`,
            "오늘 편지를 써 두면 내일 열어 볼 수 있어요.",
            "/anniversaries",
          );
      }
      // A week ahead, only the partner hears about it, so a gift can stay a surprise.
      for (const m of await all(
        "SELECT id,name,birthday FROM members WHERE room=? AND birthday<>''",
        room.id,
      ))
        if (nextYearly(m.birthday, today) === shiftDay(today, 7))
          await pushTo(
            room.id,
            m.id,
            `일주일 뒤는 ${m.name}님 생일이에요`,
            "선물이나 편지를 미리 준비해 볼까요?",
            "/anniversaries",
          );
      if (
        await get(
          "SELECT 1 FROM plans WHERE room=? AND day=? AND status='accepted'",
          room.id,
          shiftDay(today, -1),
        )
      )
        await pushTo(
          room.id,
          null,
          "어제 데이트는 어땠어요?",
          "다녀왔다면 '다녀왔어요'를 눌러 기록하고 별점을 남겨 주세요.",
          "/date",
        );
      for (const letter of await all(
        "SELECT l.author,l.createdAt,m.name FROM letters l JOIN members m ON m.id=l.author WHERE l.room=? AND l.opensOn=?",
        room.id,
        today,
      )) {
        const written = calendarDay(new Date(letter.createdAt), room.zone);
        if (written < today)
          await pushTo(
            room.id,
            letter.author,
            "기다리던 편지가 열렸어요",
            `${letter.name}님이 ${written}에 쓴 편지예요.`,
            "/letters",
          );
      }
    }
  }
  async function insertMember(room, name) {
    const token = randomBytes(32).toString("base64url");
    await run(
      "INSERT INTO members(id,room,name,token) VALUES(?,?,?,?)",
      randomUUID(),
      room,
      name,
      digest(token),
    );
    return { token };
  }
  async function handle(method, path, token, body = {}, view = {}) {
    const now = clock(),
      stamp = now.toISOString();
    if (method === "POST" && path === "/rooms") {
      const zone = clean(body.zone ?? "Asia/Seoul", 80),
        name = clean(body.name, 24);
      let day;
      try {
        day = calendarDay(now, zone);
      } catch {
        fail(400, "시간대를 확인해 주세요.");
      }
      if (!validDay(body.since) || body.since > day)
        fail(400, "처음 만난 날짜를 확인해 주세요.");

      const room = randomUUID();
      const expires = new Date(+now + inviteLifetime).toISOString();
      await run(
        "INSERT INTO rooms(id,invite,invite_expires,since,zone,title) VALUES(?,?,?,?,?,?)",
        room,
        null,
        expires,
        body.since,
        zone,
        clean(body.title || "우리 오늘", 30),
      );
      if (body.home !== undefined) {
        await run(
          "INSERT INTO home_layouts VALUES(?,?,1)",
          room,
          JSON.stringify(homeSettings(body.home)),
        );
      }
      const owner = await insertMember(room, name);
      await run(
        "UPDATE rooms SET invite=? WHERE id=?",
        digest(inviteCode(owner.token, room, expires)),
        room,
      );
      return owner;
    }
    if (method === "POST" && path === "/recover") {
      const recovery = clean(body.code, 80).toUpperCase().replace(/[- ]/g, "");
      const member = await get(
        "SELECT id FROM members WHERE recovery=?",
        digest(recovery),
      );
      if (!member) fail(400, "복구 코드를 다시 확인해 주세요.");
      const token = randomBytes(32).toString("base64url");
      const used = await run(
        "UPDATE members SET token=?,recovery=NULL,push=NULL WHERE id=? AND recovery=?",
        digest(token),
        member.id,
        digest(recovery),
      );
      if (!used.changes) fail(400, "복구 코드를 다시 확인해 주세요.");
      return { token };
    }
    if (method === "POST" && path === "/join") {
      const name = clean(body.name, 24),
        invite = clean(body.invite, 24).toUpperCase();

      const room = await get(
        "SELECT id FROM rooms WHERE invite=? AND invite_expires>?",
        digest(invite),
        stamp,
      );
      if (!room) fail(404, "사용할 수 없는 초대 코드예요.");
      const used = await run(
        "UPDATE rooms SET invite=NULL,invite_expires=NULL,summary_revision=summary_revision+1 WHERE id=? AND invite=? AND invite_expires>?",
        room.id,
        digest(invite),
        stamp,
      );
      if (!used.changes) fail(404, "사용할 수 없는 초대 코드예요.");
      return await insertMember(room.id, name);
    }
    const me = await get(
      "SELECT id,room,name,note_key_hash,private_revision FROM members WHERE token=?",
      digest(token),
    );
    if (!me) fail(401, "연결 정보를 다시 확인해 주세요.");
    const identity = { id: me.id, room: me.room, name: me.name };
    if (method === "GET" && path === "/me") return identity;
    const streamAccess = /^\/itineraries\/([^/]+)\/viewer$/.exec(path);
    if (method === "GET" && streamAccess) {
      const course = await get(
        "SELECT id FROM itineraries WHERE room=? AND id=? UNION ALL SELECT id FROM shared_drafts WHERE room=? AND id=? LIMIT 1",
        me.room,
        streamAccess[1],
        me.room,
        streamAccess[1],
      );
      if (!course) fail(404, "코스를 찾을 수 없어요.");
      return identity;
    }
    await bindMember?.(me.id, me.room);
    const room = await get("SELECT * FROM rooms WHERE id=?", me.room),
      today = calendarDay(now, room.zone);
    const protectedRoom =
      !!room.room_key_hash ||
      !!process.env.DATABASE_URL ||
      process.env.BEHAPPY_REQUIRE_E2EE === "1";
    // The version and the change commit or roll back together, across API instances.
    if (method !== "GET") {
      const personal =
        path === "/me/note-key" ||
        path === "/likes" ||
        path.startsWith("/likes/") ||
        path.endsWith("/bookmark") ||
        path === "/me/recovery" ||
        path === "/push-token";
      if (personal)
        await run(
          "UPDATE members SET private_revision=private_revision+1 WHERE id=?",
          me.id,
        );
      else
        await run(
          "UPDATE rooms SET summary_revision=summary_revision+1 WHERE id=?",
          me.room,
        );
    }
    if (path === "/me/note-key" && method === "PUT") {
      if (!/^[a-f0-9]{64}$/.test(body.fingerprint ?? ""))
        fail(400, "메모 열쇠를 확인해 주세요.");
      if (me.note_key_hash && me.note_key_hash !== body.fingerprint)
        fail(409, "처음 보관한 내 메모 열쇠를 입력해 주세요.");
      await run(
        "UPDATE members SET note_key_hash=? WHERE id=?",
        body.fingerprint,
        me.id,
      );
      return { ok: true };
    }
    if (path === "/room/privacy" && method === "PUT") {
      if (!/^[a-f0-9]{64}$/.test(body.fingerprint ?? ""))
        fail(400, "열쇠를 다시 확인해 주세요.");
      if (room.room_key_hash && room.room_key_hash !== body.fingerprint)
        fail(409, "상대의 열쇠를 입력해 주세요.");
      await run(
        "UPDATE rooms SET room_key_hash=? WHERE id=? AND room_key_hash IS NULL",
        body.fingerprint,
        me.room,
      );
      return { ok: true };
    }
    const sealedWrite =
      body.privateVersion === 1 &&
      !!room.room_key_hash &&
      body.fingerprint === room.room_key_hash;
    const sensitiveWrite =
      (method === "POST" && ["/photos", "/letters"].includes(path)) ||
      (method === "PUT" &&
        (path === "/cycle" ||
          path === "/cycle/summary" ||
          /^\/letters\/[^/]+(?:\/bookmark)?$/.test(path) ||
          /^\/posts\/[^/]+$/.test(path)));
    if (
      sensitiveWrite &&
      (protectedRoom || body.privateVersion) &&
      !sealedWrite
    )
      fail(409, "두 기기의 암호화 열쇠를 연결한 뒤 다시 보내 주세요.");
    const tell = async (title, body, path) =>
      await pushTo(me.room, me.id, title, body, path);
    // Share only a neighbourhood grid centre and retain it for at most the active lookup window.
    // shortcut: midpoint by distance, not travel time; upgrade with a routing API.
    async function meetState() {
      const fresh = await all(
        "SELECT member,lat,lng FROM meets WHERE room=? AND at>=?",
        me.room,
        new Date(now.getTime() - 3600000).toISOString(),
      );
      const mine = fresh.find((m) => m.member === me.id),
        theirs = fresh.find((m) => m.member !== me.id);
      return {
        mid:
          mine && theirs
            ? {
                lat: areaCoordinate(
                  (areaCoordinate(mine.lat) + areaCoordinate(theirs.lat)) / 2,
                ),
                lng: areaCoordinate(
                  (areaCoordinate(mine.lng) + areaCoordinate(theirs.lng)) / 2,
                ),
              }
            : null,
        // Only a request still waiting on me; once I share, it is answered.
        partnerAsked: !!theirs && !mine,
      };
    }
    async function ensureQuestion() {
      const ordinal = Math.floor(Date.parse(today + "T12:00:00Z") / 86400000);
      const offset = parseInt(digest(me.room).slice(0, 8), 16);
      await run(
        "INSERT INTO daily VALUES(?,?,?) ON CONFLICT DO NOTHING",
        me.room,
        today,
        dailyQuestions[(ordinal + offset) % dailyQuestions.length],
      );
    }
    if (method === "PUT" && path === "/answers") {
      const day = body.day;
      if (typeof day !== "string" || day > today)
        fail(400, "답을 남길 질문의 날짜를 확인해 주세요.");
      const answer = clean(body.answer, 1200);
      const result = await (async () => {
        const fresh = !(await get(
          "SELECT 1 FROM answers WHERE room=? AND day=? AND author=?",
          me.room,
          day,
          me.id,
        ));
        if (day === today) await ensureQuestion();
        else {
          if (
            !(await get(
              "SELECT 1 FROM daily WHERE room=? AND day=?",
              me.room,
              day,
            ))
          )
            fail(404, "이날의 질문을 찾을 수 없어요.");
          if (
            await get(
              "SELECT 1 FROM answers WHERE room=? AND day=? AND author=?",
              me.room,
              day,
              me.id,
            )
          )
            fail(409, "지난 날짜에 남긴 답은 기록으로 보관돼요.");
        }
        await run(
          "INSERT INTO answers VALUES(?,?,?,?) ON CONFLICT(room,day,author) DO UPDATE SET body=excluded.body",
          me.room,
          day,
          me.id,
          answer,
        );
        const { n } = await get(
          "SELECT COUNT(*) AS n FROM answers WHERE room=? AND day=?",
          me.room,
          day,
        );
        return { fresh, count: n };
      })();
      if (result.fresh) {
        if (result.count === 2)
          await tell(
            "두 사람의 답이 열렸어요",
            (
              await get(
                "SELECT prompt FROM daily WHERE room=? AND day=?",
                me.room,
                day,
              )
            ).prompt,
            "/",
          );
        else
          await tell(
            `${me.name}님이 오늘의 질문에 답했어요`,
            "내 답을 남기면 서로의 답이 열려요.",
            "/",
          );
      }
      return { ok: true };
    }
    if (method === "PUT" && path === "/meal-preference") {
      if (body.day !== today)
        fail(409, "날짜가 바뀌었어요. 오늘의 식사 추천을 다시 열어 주세요.");
      if (typeof body.avoid !== "string")
        fail(400, "음식 이름을 확인해 주세요.");
      const avoid = clean(body.avoid, 120, false);
      if (avoid) {
        await run(
          "INSERT INTO meal_preferences(room,author,day,avoid) VALUES(?,?,?,?) ON CONFLICT(room,author) DO UPDATE SET day=excluded.day,avoid=excluded.avoid",
          me.room,
          me.id,
          today,
          avoid,
        );
      } else {
        await run(
          "DELETE FROM meal_preferences WHERE room=? AND author=?",
          me.room,
          me.id,
        );
      }
      return { ok: true };
    }
    if (method === "POST" && path === "/me/recovery") {
      const code = randomBytes(16).toString("hex").toUpperCase();
      await run(
        "UPDATE members SET recovery=? WHERE id=?",
        digest(code),
        me.id,
      );
      return { code: code.match(/.{4}/g).join("-") };
    }
    if (method === "PUT" && path === "/comfort") {
      const choice = clean(body.choice, 40, false);
      if (
        !["", "그냥 들어줘", "같이 웃고 싶어", "힘나는 말 한마디"].includes(
          choice,
        ) ||
        body.day !== today
      )
        fail(400, "오늘의 마음을 다시 골라 주세요.");
      if (choice)
        await run(
          "INSERT INTO comforts(member,day,choice) VALUES(?,?,?) ON CONFLICT(member) DO UPDATE SET day=excluded.day,choice=excluded.choice",
          me.id,
          today,
          choice,
        );
      else await run("DELETE FROM comforts WHERE member=?", me.id);
      return { ok: true };
    }
    if (method === "PUT" && path === "/place-picks") {
      await run(
        "INSERT INTO place_picks(room,member,place) VALUES(?,?,?) ON CONFLICT(member) DO UPDATE SET place=excluded.place",
        me.room,
        me.id,
        clean(body.place, 80),
      );
      return { ok: true };
    }
    if (method === "POST" && path === "/place-picks/course") {
      const picks = await all(
        "SELECT member,place FROM place_picks WHERE room=? ORDER BY member",
        me.room,
      );
      if (picks.length !== 2)
        fail(409, "두 사람의 장소가 모이면 코스를 만들 수 있어요.");
      const id = randomUUID(),
        stops = picks.map(({ member, place }) => ({
          place,
          time: "",
          note: "",
          suggestionId: randomUUID(),
          suggestedBy: member,
        }));
      await run(
        "INSERT INTO itineraries(id,room,author,title,day,area,stops,request) VALUES(?,?,?,?,?,?,?,?)",
        id,
        me.room,
        me.id,
        "둘이 고른 두 곳",
        today,
        "",
        JSON.stringify(stops),
        id,
      );
      await run(
        "INSERT INTO itinerary_logs(itinerary,room,author,at,note) VALUES(?,?,?,?,?)",
        id,
        me.room,
        me.id,
        stamp,
        "각자 고른 곳을 모았어요",
      );
      await run("DELETE FROM place_picks WHERE room=?", me.room);
      return { id };
    }
    if (method === "GET" && path === "/itineraries/draft") {
      await run(
        "INSERT INTO shared_drafts(room,id) VALUES(?,?) ON CONFLICT DO NOTHING",
        me.room,
        randomUUID(),
      );
      return await get("SELECT id FROM shared_drafts WHERE room=?", me.room);
    }
    const courseRead = /^\/itineraries\/([^/]+)$/.exec(path);
    if (method === "GET" && courseRead) {
      const i = await get(
        "SELECT id,author,title,day,area,stops,revision FROM itineraries WHERE id=? AND room=?",
        courseRead[1],
        me.room,
      );
      return i
        ? {
            course: {
              ...i,
              stops: JSON.parse(i.stops),
              log: await all(
                "SELECT author,at,note FROM itinerary_logs WHERE itinerary=? AND room=? ORDER BY at DESC,rowid DESC LIMIT 5",
                i.id,
                me.room,
              ),
            },
          }
        : {
            course: null,
            draft: !!(await get(
              "SELECT id FROM shared_drafts WHERE room=? AND id=?",
              me.room,
              courseRead[1],
            )),
          };
    }
    if (method === "GET" && path === "/letters/search") {
      const words = clean(body.query, 200).toLowerCase().split(/\s+/);
      const rows = await all(
        "SELECT l.id,l.title,m.name,CASE WHEN l.author=? OR (l.opensOn<=? AND (l.lock='' OR l.openedAt IS NOT NULL)) THEN l.body ELSE '' END AS body FROM letters l JOIN members m ON m.id=l.author WHERE l.room=?",
        me.id,
        today,
        me.room,
      );
      return {
        ids: rows
          .filter((r) => {
            const text = [r.title, r.name, r.body].join(" ").toLowerCase();
            return words.every((word) => text.includes(word));
          })
          .map((r) => r.id),
      };
    }
    const stickerRoute = /^\/letters\/([^/]+)\/sticker$/.exec(path);
    if (method === "PUT" && stickerRoute) {
      let sticker = "";
      if (body.expression) {
        const entry = await get(
          "SELECT term FROM expressions WHERE id=? AND room=?",
          body.expression,
          me.room,
        );
        if (!entry) fail(404, "우리 사전에서 표현을 다시 골라 주세요.");
        sticker = entry.term;
      } else if (
        [
          "덕분에 웃었어",
          "안아 주고 싶어",
          "오늘 이 말이 필요했어",
          "",
        ].includes(body.sticker)
      ) {
        sticker = body.sticker;
      } else fail(400, "보낼 스티커를 골라 주세요.");
      const saved = await run(
        "UPDATE letters SET sticker=?,readAt=COALESCE(readAt,?) WHERE id=? AND room=? AND author<>? AND opensOn<=? AND (lock='' OR openedAt IS NOT NULL)",
        sticker,
        stamp,
        stickerRoute[1],
        me.room,
        me.id,
        today,
      );
      if (!saved.changes) fail(404, "열어 본 상대의 편지를 골라 주세요.");
      return { ok: true };
    }
    const bookmark = /^\/letters\/([^/]+)\/(bookmark|content)$/.exec(path);
    if (bookmark) {
      const entry = await get(
        "SELECT author,body,private_preview,CAST(strokes<>'' AS INTEGER) AS hand FROM letters WHERE id=? AND room=? AND (author=? OR (opensOn<=? AND (lock='' OR openedAt IS NOT NULL)))",
        bookmark[1],
        me.room,
        me.id,
        today,
      );
      if (!entry) fail(404, "편지를 열 수 없어요.");
      if (method === "GET" && bookmark[2] === "content")
        return entry.private_preview
          ? { body: entry.body, sealed: true }
          : { body: entry.body };
      if (bookmark[2] === "bookmark" && entry.author !== me.id) {
        // Empty quotes are reserved for a reference to the whole handwritten letter.
        const whole = body.kind === "hand";
        const quote = whole
          ? ""
          : body.quote?.startsWith("bh1.")
            ? envelope(body.quote, 24000)
            : clean(body.quote, 6000);
        if (
          method === "PUT" &&
          (whole
            ? entry.hand
            : sealedWrite
              ? !!envelope(quote, 24000)
              : entry.body.includes(quote))
        )
          await run(
            "INSERT INTO letter_bookmarks(member,letter,quote) VALUES(?,?,?) ON CONFLICT DO NOTHING",
            me.id,
            bookmark[1],
            quote,
          );
        else if (method === "DELETE")
          await run(
            "DELETE FROM letter_bookmarks WHERE member=? AND letter=? AND quote=?",
            me.id,
            bookmark[1],
            quote,
          );
        else fail(400, "편지에 있는 문장을 골라 주세요.");
        return { ok: true };
      }
      fail(400, "받은 편지에서 문장을 골라 주세요.");
    }
    if (method === "GET" && (path === "/state" || path === "/state/summary")) {
      let invitation = null;
      if (room.invite) {
        let expires = room.invite_expires;
        if (!expires || expires <= stamp)
          expires = new Date(+now + inviteLifetime).toISOString();
        invitation = inviteCode(token, me.room, expires);
        if (room.invite !== digest(invitation))
          await run(
            "UPDATE rooms SET invite=?,invite_expires=? WHERE id=?",
            digest(invitation),
            expires,
            me.room,
          );
      }
      const meet = await meetState();
      // Includes every clock-dependent field (local day, live meeting, expiring invite).
      // Keep the validator bound to the authenticated token and response format.
      const tag = view.build
        ? '"' +
          digest(
            JSON.stringify([
              view.build,
              digest(token),
              Math.floor(now.getTime() / 300000), // Bound staleness for out-of-band DB maintenance.
              room.summary_revision,
              me.private_revision,
              today,
              invitation,
              meet,
              !!view.legacyNotes,
              protectedRoom,
            ]),
          ) +
          '"'
        : null;
      if (tag && view.ifNoneMatch === tag) return { tag, state: null };
      await ensureQuestion();
      const responses = await all(
        "SELECT day,author,body FROM answers WHERE room=?",
        me.room,
      );
      const buckets = new Map();
      for (const row of responses) {
        if (!buckets.has(row.day)) buckets.set(row.day, []);
        buckets.get(row.day).push(row);
      }
      // Today still counts as pending, so an unanswered today keeps yesterday's run.
      const both = (day) => buckets.get(day)?.length === 2;
      let streak = 0;
      for (
        let day = both(today) ? today : shiftDay(today, -1);
        both(day);
        day = shiftDay(day, -1)
      )
        streak++;
      const questions = (
        await all(
          "SELECT day,prompt FROM daily WHERE room=? ORDER BY day DESC",
          me.room,
        )
      ).map((q) => {
        const answers = buckets.get(q.day) || [],
          unlocked = answers.length === 2;
        return {
          ...q,
          unlocked,
          count: answers.length,
          answers: answers
            .filter((a) => unlocked || a.author === me.id)
            .map((a) => ({ author: a.author, body: a.body })),
        };
      });
      const picks = await all(
        "SELECT item,author,self,guess FROM quiz WHERE room=?",
        me.room,
      );
      const itineraries = await all(
        "SELECT id,author,title,day,area,stops,revision FROM itineraries WHERE room=? ORDER BY day,rowid",
        me.room,
      );
      const logs = await all(
        `SELECT itinerary,author,at,note FROM (
           SELECT itinerary,author,at,note,
             ROW_NUMBER() OVER (PARTITION BY itinerary ORDER BY at DESC,rowid DESC) AS position
           FROM itinerary_logs WHERE room=?
         ) AS ranked WHERE position<=5 ORDER BY itinerary,position`,
        me.room,
      );
      const courseLogs = new Map();
      for (const { itinerary, author, at, note } of logs) {
        if (!courseLogs.has(itinerary)) courseLogs.set(itinerary, []);
        courseLogs.get(itinerary).push({ author, at, note });
      }
      const marks = await marksOf(me.room);
      const state = {
        comforts: await all(
          "SELECT c.member,c.choice FROM comforts c JOIN members m ON m.id=c.member WHERE m.room=? AND c.day=?",
          me.room,
          today,
        ),
        privacy: {
          room: me.room,
          fingerprint: room.room_key_hash,
          required: protectedRoom,
          cycleSummary: true,
          noteFingerprint: me.note_key_hash,
        },
        supportsHandBookmarks: true,
        bookmarks: await all(
          "SELECT b.letter,b.quote,CASE WHEN b.quote='' THEN 'hand' ELSE 'quote' END AS kind FROM letter_bookmarks b JOIN letters l ON l.id=b.letter WHERE b.member=? AND l.room=? AND l.opensOn<=? AND (l.lock='' OR l.openedAt IS NOT NULL) ORDER BY l.createdAt DESC",
          me.id,
          me.room,
          today,
        ),
        picks: await all(
          "SELECT member,CASE WHEN member=? OR (SELECT COUNT(*) FROM place_picks WHERE room=?)=2 THEN place ELSE NULL END AS place FROM place_picks WHERE room=? ORDER BY member",
          me.id,
          me.room,
          me.room,
        ),
        questions,
        streak,
        quiz: quizItems.map((q, item) => {
          const mine = picks.find((p) => p.item === item && p.author === me.id);
          const partner = picks.find(
            (p) => p.item === item && p.author !== me.id,
          );
          return {
            ...q,
            item,
            mine: mine ? { self: mine.self, guess: mine.guess } : null,
            partner:
              mine && partner
                ? { self: partner.self, guess: partner.guess }
                : null,
            waiting: !mine && !!partner,
          };
        }),
        nudge:
          (
            await get(
              "SELECT at FROM nudges WHERE room=? AND author<>? ORDER BY at DESC LIMIT 1",
              me.room,
              me.id,
            )
          )?.at ?? null,
        mealPreferences: await all(
          "SELECT author,avoid FROM meal_preferences WHERE room=? AND day=? ORDER BY author",
          me.room,
          today,
        ),
        home: await readHome(me.room),
        expressions: await all(
          "SELECT id,author,term,meaning,origin,example,day,revision FROM expressions WHERE room=? ORDER BY rowid DESC",
          me.room,
        ),
        plans: await all(
          "SELECT id,author,day,first,second,area,status FROM plans WHERE room=? AND (day=? OR status='accepted') ORDER BY day DESC,rowid DESC",
          me.room,
          today,
        ),
        itineraries: itineraries.map((i) => ({
          ...i,
          stops: JSON.parse(i.stops),
          log: courseLogs.get(i.id) ?? [],
        })),
        marks,
        cycles: await all(
          `SELECT c.member,c.data,CAST(s.member IS NOT NULL AS INTEGER) AS share,COALESCE(s.summary,'') AS summary
           FROM cycles c LEFT JOIN cycle_summaries s ON s.member=c.member AND s.room=c.room
           WHERE c.room=? AND c.member=?
           UNION ALL SELECT member,'' AS data,1 AS share,summary FROM cycle_summaries WHERE room=? AND member<>?`,
          me.room,
          me.id,
          me.room,
          me.id,
        ),
        likes: await all(
          `SELECT id,text,kind,done,createdAt,sealed,revision FROM likes WHERE author=? ${view.legacyNotes ? "AND sealed=0" : ""} ORDER BY done,createdAt DESC`,
          me.id,
        ),
        upcoming: upcoming(room.since, today, await datesOf(me.room)),
        foods: await all(
          "SELECT id,author,name,note,stars,day,photo FROM foods WHERE room=? ORDER BY day DESC,rowid DESC",
          me.room,
        ),
        wishes: await all(
          "SELECT id,title,done FROM wishes WHERE room=? ORDER BY done,rowid DESC",
          me.room,
        ),
        me: me.id,
        today,
        title: room.title,
        zone: room.zone,
        since: room.since,
        invite: invitation,
        members: await all(
          "SELECT id,name,birthday,blood FROM members WHERE room=? ORDER BY rowid",
          me.room,
        ),
        photos: await all(
          "SELECT id,author,day,createdAt,caption,place,saved,CASE post WHEN '' THEN id ELSE post END AS post FROM photos WHERE room=? AND kind='daily' ORDER BY createdAt DESC,rowid DESC",
          me.room,
        ),
        dates: await all(
          "SELECT id,author,day,first,second,area FROM dates WHERE room=? ORDER BY day DESC,rowid DESC",
          me.room,
        ),
        reviews: await all(
          "SELECT r.* FROM reviews r JOIN dates d ON r.dateId=d.id WHERE d.room=?",
          me.room,
        ),
        meet,
        letters: await all(
          `SELECT id,author,CASE WHEN author=? OR (opensOn<=? AND (lock='' OR openedAt IS NOT NULL)) THEN photo ELSE NULL END AS photo,opensOn,createdAt,title,lock,place,openedAt,readAt,replyTo,paper,sticker,CAST(private_preview<>'' AS INTEGER) AS sealed,content_version AS version,CAST(strokes<>'' AS INTEGER) AS hand,CASE WHEN author=? OR (opensOn<=? AND (lock='' OR openedAt IS NOT NULL)) THEN ${path === "/state/summary" ? "CASE WHEN private_preview<>'' THEN private_preview ELSE substr(body,1,65) END" : "body"} ELSE NULL END AS body FROM letters WHERE room=? ORDER BY createdAt DESC,rowid DESC`,
          me.id,
          today,
          me.id,
          today,
          me.room,
        ),
      };
      return tag ? { tag, state } : state;
    }
    if (method === "PUT" && path === "/push-token") {
      const push = body.token === null ? null : clean(body.token, 200);
      if (push !== null && !pushToken.test(push))
        fail(400, "알림 토큰을 확인해 주세요.");
      // A device signed into a new space stops getting the old space's alerts.
      if (push)
        await run(
          "UPDATE members SET push=NULL WHERE push=? AND id<>?",
          push,
          me.id,
        );
      await run("UPDATE members SET push=? WHERE id=?", push, me.id);
      return { ok: true };
    }
    // Development only: lets one simulator act as the partner too.
    if (method === "POST" && path === "/dev/partner-token") {
      if (!dev) fail(404, "찾을 수 없는 요청이에요.");
      const other = await get(
        "SELECT id FROM members WHERE room=? AND id<>?",
        me.room,
        me.id,
      );
      if (!other) fail(404, "아직 상대가 들어오지 않았어요.");
      const next = randomBytes(32).toString("base64url");
      await run(
        "UPDATE members SET token=? WHERE id=?",
        digest(next),
        other.id,
      );
      return { token: next };
    }
    if (method === "PUT" && path === "/me/name") {
      await run(
        "UPDATE members SET name=? WHERE id=?",
        clean(body.name, 24),
        me.id,
      );
      return { ok: true };
    }
    if (method === "PUT" && path === "/me/profile") {
      const birthday = body.birthday ?? "",
        blood = body.blood ?? "";
      if (birthday !== "" && !(validDay(birthday) && birthday <= today))
        fail(400, "생일 날짜를 확인해 주세요.");
      if (!/^((A|B|O|AB)-?)?$/.test(blood)) fail(400, "혈액형을 골라 주세요.");
      await run(
        "UPDATE members SET birthday=?,blood=? WHERE id=?",
        birthday,
        blood,
        me.id,
      );
      return { ok: true };
    }
    if (method === "PUT" && path === "/room/since") {
      if (!validDay(body.since) || body.since > today)
        fail(400, "처음 만난 날짜를 확인해 주세요.");
      await run("UPDATE rooms SET since=? WHERE id=?", body.since, me.room);
      return { ok: true };
    }
    if (method === "PUT" && path === "/room/title") {
      await run(
        "UPDATE rooms SET title=? WHERE id=?",
        clean(body.title, 30),
        me.room,
      );
      return { ok: true };
    }
    if (method === "PUT" && path === "/room/home") {
      const settings = homeSettings(body);

      const current = await readHome(me.room);
      if (
        current.theme === settings.theme &&
        JSON.stringify(current.blocks) === JSON.stringify(settings.blocks)
      )
        return { ok: true };
      if (body.revision !== current.revision)
        fail(
          409,
          "상대가 홈을 먼저 바꿨어요. 최신 홈을 불러온 뒤 다시 편집해 주세요.",
        );
      await run(
        "INSERT INTO home_layouts VALUES(?,?,?) ON CONFLICT(room) DO UPDATE SET settings=excluded.settings,revision=excluded.revision",
        me.room,
        JSON.stringify(settings),
        current.revision + 1,
      );
      return { ok: true };
    }
    if (method === "PUT" && path === "/quiz") {
      const q = Number.isInteger(body.item) && quizItems[body.item];
      const pick = (v) => Number.isInteger(v) && v >= 0 && v < q.options.length;
      if (!q || !pick(body.self) || !pick(body.guess))
        fail(400, "고른 답을 확인해 주세요.");
      const saved = await run(
        "INSERT INTO quiz VALUES(?,?,?,?,?) ON CONFLICT DO NOTHING",
        me.room,
        body.item,
        me.id,
        body.self,
        body.guess,
      );
      if (!saved.changes) fail(409, "이미 답한 문항이에요.");
      if (
        (
          await get(
            "SELECT COUNT(*) AS n FROM quiz WHERE room=? AND item=?",
            me.room,
            body.item,
          )
        ).n === 2
      )
        await tell(
          `${me.name}님도 답했어요`,
          `‘${q.prompt}’ 서로 맞혔는지 확인해 보세요.`,
          "/quiz",
        );
      return { ok: true };
    }
    if (method === "POST" && path === "/plans") {
      const first = clean(body.first, 80),
        second = clean(body.second, 80, false);
      const saved = await (async () => {
        await run(
          "UPDATE plans SET status='replaced' WHERE room=? AND author=? AND status='pending'",
          me.room,
          me.id,
        );
        return await run(
          "INSERT INTO plans VALUES(?,?,?,?,?,?,?,'pending',?) ON CONFLICT(author,request) DO NOTHING",
          randomUUID(),
          me.room,
          me.id,
          today,
          first,
          second,
          clean(body.area, 40, false),
          clean(body.request, 100),
        );
      })();
      if (saved.changes)
        await tell(
          `${me.name}님이 오늘 보자고 해요`,
          second ? `${first} → ${second}` : first,
          "/date",
        );
      return { ok: true };
    }
    // A date counts only after the two actually went.
    if (method === "PUT" && /^\/plans\/[^/]+\/done$/.test(path)) {
      if (typeof body.went !== "boolean") fail(400, "다녀왔는지 골라 주세요.");
      const plan = await get(
        "SELECT * FROM plans WHERE id=? AND room=?",
        path.split("/")[2],
        me.room,
      );
      if (!plan) fail(404, "약속을 찾지 못했어요.");
      if (plan.status !== "accepted") fail(409, "이미 정리한 약속이에요.");
      const dateId = randomUUID();

      await run(
        "UPDATE plans SET status=? WHERE id=?",
        body.went ? "done" : "missed",
        plan.id,
      );
      if (body.went)
        await run(
          "INSERT INTO dates(id,room,author,day,first,second,request,area) VALUES(?,?,?,?,?,?,?,?)",
          dateId,
          me.room,
          plan.author,
          plan.day,
          plan.first,
          plan.second,
          plan.id,
          plan.area,
        );
      if (body.went)
        await tell(
          `${me.name}님이 데이트를 기록했어요`,
          "별점과 한 줄 평을 남겨 볼까요?",
          "/calendar",
        );
      return body.went ? { dateId, day: plan.day } : { ok: true };
    }
    if (method === "PUT" && /^\/plans\/[^/]+$/.test(path)) {
      if (typeof body.accept !== "boolean")
        fail(400, "좋아 또는 다음에를 골라 주세요.");
      const plan = await get(
        "SELECT * FROM plans WHERE id=? AND room=?",
        path.slice("/plans/".length),
        me.room,
      );
      if (!plan) fail(404, "제안을 찾지 못했어요.");
      if (plan.author === me.id)
        fail(403, "내가 보낸 제안에는 답할 수 없어요.");
      if (plan.status !== "pending" || plan.day !== today)
        fail(409, "이미 지나간 제안이에요.");
      await run(
        "UPDATE plans SET status=? WHERE id=?",
        body.accept ? "accepted" : "declined",
        plan.id,
      );
      await pushTo(
        me.room,
        me.id,
        body.accept ? `${me.name}님이 좋대요` : `${me.name}님이 다음에 보재요`,
        body.accept
          ? "다녀와서 '다녀왔어요'를 누르면 기록돼요."
          : "다른 코스를 골라 볼까요?",
        "/date",
      );
      return { ok: true };
    }
    if (method === "POST" && path === "/nudge") {
      const result = await (async () => {
        const last = await get(
          "SELECT rowid, at FROM nudges WHERE room=? AND author=? ORDER BY at DESC LIMIT 1",
          me.room,
          me.id,
        );
        const elapsed = last ? now.getTime() - Date.parse(last.at) : Infinity;
        if (elapsed < NUDGE_INTERVAL_MS)
          return {
            sent: false,
            notify: false,
            retryAfterMs: NUDGE_INTERVAL_MS - elapsed,
          };
        const notify = elapsed >= NUDGE_PUSH_QUIET_MS;
        if (notify)
          await run("INSERT INTO nudges VALUES(?,?,?)", me.room, me.id, stamp);
        else
          await run("UPDATE nudges SET at=? WHERE rowid=?", stamp, last.rowid);
        return { sent: true, notify, retryAfterMs: NUDGE_INTERVAL_MS };
      })();
      if (result.notify)
        await tell(
          `${me.name}님이 보고 싶대요`,
          "하트를 눌러 마음을 돌려주세요.",
          "/",
        );
      return { ok: true, sent: result.sent, retryAfterMs: result.retryAfterMs };
    }
    const parts = path.split("/");
    const [, kind, itemId, extra] = parts;
    const markDay = () => {
      const day = body.day;
      if (!validDay(day)) fail(400, "기념일 날짜를 확인해 주세요.");
      if (typeof body.yearly !== "boolean")
        fail(400, "매년 반복할지 선택해 주세요.");
      if (!body.yearly && day < today)
        fail(400, "지난 날짜는 매년 반복으로 남겨 주세요.");
      return day;
    };
    if (method === "PUT" && kind === "marks" && itemId && extra === undefined) {
      const day = markDay();
      const changed = await run(
        "UPDATE marks SET title=?,day=?,yearly=? WHERE id=? AND room=?",
        clean(body.title, 30),
        day,
        Number(body.yearly),
        itemId,
        me.room,
      );
      if (!changed.changes) fail(404, "기념일을 찾지 못했어요.");
      return { ok: true };
    }
    // Notes on what the partner likes stay with their writer, so gifts can be a surprise.
    const likeKind = () => {
      if (!["food", "gift", "place", "taste", "dislike"].includes(body.kind))
        fail(400, "메모 종류를 골라 주세요.");
      return body.kind;
    };
    const noteBody = () => {
      if (body.noteFingerprint || protectedRoom || me.note_key_hash) {
        if (!me.note_key_hash || body.noteFingerprint !== me.note_key_hash)
          fail(409, "앱을 업데이트하고 내 메모 열쇠를 연결해 주세요.");
        return { text: envelope(body.text, 800), sealed: 1 };
      }
      return { text: clean(body.text, 200), sealed: 0 };
    };
    if (method === "POST" && path === "/likes") {
      const note = noteBody();
      await run(
        "INSERT INTO likes(id,room,author,text,createdAt,request,kind,sealed) VALUES(?,?,?,?,?,?,?,?) ON CONFLICT(author,request) DO NOTHING",
        note.sealed ? privateId(body.id, "bhn1") : randomUUID(),
        me.room,
        me.id,
        note.text,
        stamp,
        clean(body.request, 100),
        likeKind(),
        note.sealed,
      );
      return { ok: true };
    }
    if (
      kind === "likes" &&
      itemId &&
      method === "PUT" &&
      extra === "seal" &&
      parts.length === 4
    ) {
      const note = noteBody();
      if (!note.sealed || !Number.isSafeInteger(body.revision))
        fail(400, "메모를 다시 열어 주세요.");
      const saved = await run(
        "UPDATE likes SET text=?,sealed=1,revision=revision+1 WHERE id=? AND author=? AND sealed=0 AND revision=?",
        note.text,
        itemId,
        me.id,
        body.revision,
      );
      return { migrated: !!saved.changes };
    }
    if (
      kind === "likes" &&
      itemId &&
      extra === undefined &&
      ["PUT", "DELETE"].includes(method)
    ) {
      let changed;
      if (method === "PUT") {
        const note = noteBody();
        changed = await run(
          "UPDATE likes SET text=?,sealed=?,kind=?,done=?,revision=revision+1 WHERE id=? AND author=?",
          note.text,
          note.sealed,
          likeKind(),
          Number(!!body.done),
          itemId,
          me.id,
        );
      } else
        changed = await run(
          "DELETE FROM likes WHERE id=? AND author=?",
          itemId,
          me.id,
        );
      if (!changed.changes) fail(404, "메모를 찾지 못했어요.");
      return { ok: true };
    }
    if (method === "DELETE" && path === "/cycle/summary") {
      await run(
        "DELETE FROM cycle_summaries WHERE member=? AND room=?",
        me.id,
        me.room,
      );
      return { ok: true };
    }
    // The comparison makes foreground refresh safe across a concurrent edit or revocation.
    if (method === "PUT" && path === "/cycle/summary") {
      const summary = sealedWrite
        ? envelope(body.summary, 512)
        : clean(body.summary, 1024);
      const old = clean(body.previous, 1024);
      const changed = await run(
        "UPDATE cycle_summaries SET summary=? WHERE member=? AND room=? AND summary=?",
        summary,
        me.id,
        me.room,
        old,
      );
      if (!changed.changes) fail(409, "공유 설정이 바뀌었어요.");
      return { ok: true };
    }
    // Period starts arrive sealed by the phone; the server only keeps who may see them.
    if (method === "PUT" && path === "/cycle") {
      const data = typeof body.data === "string" ? body.data : "";
      if (!data || data.length > 8000) fail(400, "기록을 확인해 주세요.");
      if (typeof body.share !== "boolean")
        fail(400, "상대에게 알릴지 골라 주세요.");
      if (sealedWrite) envelope(data, 8000);
      const summary = body.share ? body.summary : null;
      // Legacy clients may still save the owner's record. Only newer clients supply a separate projection.
      if (summary != null) {
        if (typeof summary !== "string" || !summary || summary.length > 1024)
          fail(400, "공유할 주기 요약을 확인해 주세요.");
        if (sealedWrite) envelope(summary, 512);
      }
      await run(
        "INSERT INTO cycles(member,room,data,share) VALUES(?,?,?,0) ON CONFLICT(member) DO UPDATE SET data=excluded.data,share=0",
        me.id,
        me.room,
        data,
      );
      if (summary) {
        await run(
          "INSERT INTO cycle_summaries(member,room,summary) VALUES(?,?,?) ON CONFLICT(member) DO UPDATE SET summary=excluded.summary",
          me.id,
          me.room,
          summary,
        );
      } else {
        await run(
          "DELETE FROM cycle_summaries WHERE member=? AND room=?",
          me.id,
          me.room,
        );
      }
      return { ok: true };
    }
    if (method === "POST" && path === "/marks") {
      const day = markDay();
      await run(
        "INSERT INTO marks VALUES(?,?,?,?,?,?,?) ON CONFLICT(author,request) DO NOTHING",
        randomUUID(),
        me.room,
        me.id,
        clean(body.title, 30),
        day,
        Number(body.yearly),
        clean(body.request, 100),
      );
      return { ok: true };
    }
    const attachment = async (kind) => {
      const photo = clean(body.photo, 80, false) || null;
      if (
        photo &&
        !(await get(
          "SELECT id FROM photos WHERE id=? AND room=? AND kind=?",
          photo,
          me.room,
          kind,
        ))
      )
        fail(404, "사진을 찾지 못했어요.");
      return photo;
    };
    if (method === "POST" && path === "/foods") {
      if (!validDay(body.day) || body.day > today)
        fail(400, "다녀온 날짜를 확인해 주세요.");
      if (!Number.isInteger(body.stars) || body.stars < 1 || body.stars > 5)
        fail(400, "별점을 1개에서 5개까지 골라 주세요.");
      await run(
        "INSERT INTO foods(id,room,author,name,note,stars,day,request,photo) VALUES(?,?,?,?,?,?,?,?,?) ON CONFLICT(author,request) DO NOTHING",
        randomUUID(),
        me.room,
        me.id,
        clean(body.name, 40),
        clean(body.note, 100, false),
        body.stars,
        body.day,
        clean(body.request, 100),
        await attachment("food"),
      );
      return { ok: true };
    }
    if (method === "POST" && path === "/wishes") {
      await run(
        "INSERT INTO wishes(id,room,author,title,request) VALUES(?,?,?,?,?) ON CONFLICT(author,request) DO NOTHING",
        randomUUID(),
        me.room,
        me.id,
        clean(body.title, 100),
        clean(body.request, 100),
      );
      return { ok: true };
    }
    if (path === "/itineraries" && method === "POST") {
      const f = itineraryFields(body, today, me.id);
      const draft = body.draft
        ? await get("SELECT id FROM shared_drafts WHERE room=?", me.room)
        : null;
      if (body.draft && draft?.id !== body.draft) {
        const previous = await get(
          "SELECT id FROM itineraries WHERE room=? AND author=? AND request=?",
          me.room,
          me.id,
          body.request,
        );
        if (previous) return previous;
        fail(409, "상대가 고쳤어요. 불러온 뒤 이어 써 주세요.");
      }
      const id = draft?.id ?? randomUUID();
      const saved = await run(
        "INSERT INTO itineraries(id,room,author,title,day,area,stops,request) VALUES(?,?,?,?,?,?,?,?) ON CONFLICT(author,request) DO NOTHING",
        id,
        me.room,
        me.id,
        f.title,
        f.day,
        f.area,
        f.stops,
        clean(body.request, 100),
      );
      if (saved.changes)
        await run(
          "INSERT INTO itinerary_logs VALUES(?,?,?,?,?)",
          id,
          me.room,
          me.id,
          stamp,
          "코스를 만들었어요",
        );
      if (saved.changes)
        await tell(
          `${me.name}님이 데이트 코스를 짰어요`,
          `${f.day} ${f.title}`,
          "/date",
        );
      if (draft)
        await run(
          "DELETE FROM shared_drafts WHERE room=? AND id=?",
          me.room,
          id,
        );
      return await get(
        "SELECT id FROM itineraries WHERE author=? AND request=?",
        me.id,
        body.request,
      );
    }
    if (
      parts[1] === "itineraries" &&
      parts.length === 3 &&
      (method === "PUT" || method === "DELETE")
    ) {
      const entry = await get(
        "SELECT revision,title,day,area,stops FROM itineraries WHERE id=? AND room=?",
        parts[2],
        me.room,
      );
      if (!entry) {
        if (method === "DELETE") return { ok: true };
        fail(404, "이 코스가 지워졌어요.");
      }
      if (body.revision !== entry.revision)
        fail(409, "상대가 이 코스를 고쳤어요. 최신 코스를 확인해 주세요.");
      if (method === "DELETE") {
        await run(
          "DELETE FROM itineraries WHERE id=? AND room=?",
          parts[2],
          me.room,
        );
        await run("DELETE FROM itinerary_logs WHERE itinerary=?", parts[2]);
      } else {
        const f = itineraryFields(body, today, me.id, JSON.parse(entry.stops));
        await run(
          "UPDATE itineraries SET title=?,day=?,area=?,stops=?,revision=revision+1 WHERE id=? AND room=?",
          f.title,
          f.day,
          f.area,
          f.stops,
          parts[2],
          me.room,
        );
        const note = courseChanges(entry, f);
        if (note) {
          await run(
            "INSERT INTO itinerary_logs VALUES(?,?,?,?,?)",
            parts[2],
            me.room,
            me.id,
            stamp,
            note,
          );
          await tell(`${me.name}님이 데이트 코스를 고쳤어요`, note, "/date");
        }
      }
      return { ok: true };
    }
    if (path === "/expressions" && method === "POST") {
      const input = expressionFields(body);
      await run(
        "INSERT INTO expressions(id,room,author,term,meaning,origin,example,day,request) VALUES(?,?,?,?,?,?,?,?,?) ON CONFLICT(author,request) DO NOTHING",
        randomUUID(),
        me.room,
        me.id,
        ...input,
        today,
        clean(body.request, 100),
      );
      return { ok: true };
    }
    if (
      parts[1] === "expressions" &&
      parts.length === 3 &&
      (method === "PUT" || method === "DELETE")
    ) {
      const entry = await get(
        "SELECT term,meaning,origin,example,revision FROM expressions WHERE id=? AND room=?",
        parts[2],
        me.room,
      );
      if (!entry) {
        if (method === "DELETE") return { ok: true };
        fail(404, "이 표현이 사전에서 삭제되었어요.");
      }
      const input = method === "PUT" ? expressionFields(body) : null;
      if (
        input &&
        input.every(
          (v, i) =>
            v === [entry.term, entry.meaning, entry.origin, entry.example][i],
        )
      )
        return { ok: true };
      if (body.revision !== entry.revision)
        fail(409, "상대가 이 표현을 수정했어요. 최신 내용을 확인해 주세요.");
      if (input)
        await run(
          "UPDATE expressions SET term=?,meaning=?,origin=?,example=?,revision=revision+1 WHERE id=? AND room=?",
          ...input,
          parts[2],
          me.room,
        );
      else
        await run(
          "DELETE FROM expressions WHERE id=? AND room=?",
          parts[2],
          me.room,
        );
      return { ok: true };
    }
    if (method === "DELETE" && parts[1] === "foods" && parts.length === 3) {
      const food = await get(
        "SELECT photo FROM foods WHERE id=? AND room=?",
        parts[2],
        me.room,
      );
      if (!food) fail(404, "맛집 기록을 찾지 못했어요.");

      await run("DELETE FROM foods WHERE id=?", parts[2]);
      if (food.photo)
        await run("DELETE FROM photos WHERE id=? AND kind='food'", food.photo);
      return { ok: true };
    }
    if (method === "DELETE" && parts[1] === "marks" && parts.length === 3) {
      await run("DELETE FROM marks WHERE id=? AND room=?", parts[2], me.room);
      return { ok: true };
    }
    if (method === "PUT" && parts[1] === "wishes" && parts.length === 3) {
      if (typeof body.done !== "boolean")
        fail(400, "완료 여부를 확인해 주세요.");
      if (
        !(
          await run(
            "UPDATE wishes SET done=? WHERE room=? AND id=?",
            Number(body.done),
            me.room,
            parts[2],
          )
        ).changes
      )
        fail(404, "버킷리스트 항목을 찾지 못했어요.");
      return { ok: true };
    }
    if (
      parts[1] === "photos" &&
      method === "GET" &&
      (parts.length === 3 || (parts.length === 4 && parts[3] === "thumbnail"))
    ) {
      const thumb = parts[3] === "thumbnail";
      const photo = await get(
        `SELECT id,mime FROM photos WHERE id=? AND room=? AND (kind<>'letter' OR author=? OR EXISTS(SELECT 1 FROM letters l WHERE l.photo=photos.id AND l.room=photos.room AND l.opensOn<=? AND (l.lock='' OR l.openedAt IS NOT NULL)))`,
        parts[2],
        me.room,
        me.id,
        today,
      );
      if (!photo) fail(404, "사진을 찾지 못했어요.");
      if (thumb && photo.mime !== encryptedMime) {
        const cached = await get(
          files
            ? "SELECT object_key FROM photo_thumbnails WHERE photo=?"
            : "SELECT bytes FROM photo_thumbnails WHERE photo=?",
          photo.id,
        );
        if (cached)
          return {
            bytes: files ? await files.read(cached.object_key) : cached.bytes,
            mime: "image/jpeg",
          };
      }
      const row = await get(
        files
          ? "SELECT object_key FROM photos WHERE id=?"
          : "SELECT bytes FROM photos WHERE id=?",
        photo.id,
      );
      const bytes = files
        ? await files.read(row.object_key)
        : Buffer.from(row.bytes);
      if (!thumb || photo.mime === encryptedMime)
        return { bytes, mime: photo.mime };
      const small = await sharp(bytes, { limitInputPixels: 64000000 })
        .rotate()
        .resize({
          width: 320,
          height: 320,
          fit: "inside",
          withoutEnlargement: true,
        })
        .jpeg({ quality: 75 })
        .toBuffer();
      if (files) {
        const key = await files.upload(
          me.room,
          photo.id,
          "thumbnail",
          small,
          "image/jpeg",
        );
        await run(
          "INSERT INTO photo_thumbnails(photo,object_key) VALUES(?,?) ON CONFLICT DO NOTHING",
          photo.id,
          key,
        );
      } else
        await run(
          "INSERT INTO photo_thumbnails(photo,bytes) VALUES(?,?) ON CONFLICT DO NOTHING",
          photo.id,
          small,
        );
      return { bytes: small, mime: "image/jpeg" };
    }
    if (method === "POST" && path === "/photos") {
      const request = clean(body.request, 100),
        existing = await get(
          "SELECT id FROM photos WHERE author=? AND request=?",
          me.id,
          request,
        );
      if (existing) return existing;
      const kind = body.kind ?? "daily";
      if (!["daily", "food", "review", "letter"].includes(kind))
        fail(400, "사진 종류를 확인해 주세요.");
      // A daily record may be written for any past day, never a future one.
      const day = body.day ?? today;
      if (!validDay(day) || day > today)
        fail(400, "오늘이나 지난 날짜를 골라 주세요.");
      const post = clean(body.post, 100, false);
      const first =
        !post ||
        !(await get(
          "SELECT 1 FROM photos WHERE author=? AND post=?",
          me.id,
          post,
        ));
      const { bytes, mime } = sealedWrite
        ? {
            bytes: Buffer.from(
              envelope(body.image, 8 * 1024 * 1024).slice(4),
              "base64",
            ),
            mime: encryptedMime,
          }
        : imageData(body.image);
      const id = sealedWrite ? privateId(body.id, "bhp1") : randomUUID();
      const storageColumn = files ? "object_key" : "bytes";
      const stored = files
        ? await files.upload(me.room, me.id, request, bytes, mime)
        : bytes;
      await run(
        `INSERT INTO photos(id,room,author,day,createdAt,caption,place,${storageColumn},mime,request,kind,post) VALUES(?,?,?,?,?,?,?,?,?,?,?,?)`,
        id,
        me.room,
        me.id,
        day,
        stamp,
        sealedWrite
          ? envelope(body.caption, 800, true)
          : clean(body.caption, 200, false),
        sealedWrite
          ? envelope(body.place, 320, true)
          : clean(body.place, 80, false),
        stored,
        mime,
        request,
        kind,
        post,
      );
      if (kind === "daily" && first)
        await tell(
          day === today
            ? `${me.name}님이 오늘의 일상을 남겼어요`
            : `${me.name}님이 ${Number(day.slice(5, 7))}월 ${Number(day.slice(8))}일의 일상을 남겼어요`,
          (sealedWrite ? "" : clean(body.caption, 200, false)) ||
            "캘린더에서 확인해 보세요.",
          day === today ? "/" : "/calendar?day=" + day,
        );
      return { id };
    }
    // A daily record is every photo I shared together; old single photos use their own id.
    if (parts[1] === "posts" && parts.length === 3) {
      const mine =
        "room=? AND author=? AND kind='daily' AND (post=? OR (post='' AND id=?))";
      const args = [me.room, me.id, parts[2], parts[2]];
      if (method === "PUT") {
        const changed = (
          await run(
            `UPDATE photos SET caption=?,place=? WHERE ${mine}`,
            sealedWrite
              ? envelope(body.caption, 800, true)
              : clean(body.caption, 200, false),
            sealedWrite
              ? envelope(body.place, 320, true)
              : clean(body.place, 80, false),
            ...args,
          )
        ).changes;
        if (!changed) fail(404, "내가 남긴 기록만 고칠 수 있어요.");
        return { ok: true };
      }
      if (method === "DELETE") {
        await run(
          `UPDATE letters SET photo=NULL WHERE photo IN (SELECT id FROM photos WHERE ${mine})`,
          ...args,
        );
        if (!(await run(`DELETE FROM photos WHERE ${mine}`, ...args)).changes)
          fail(404, "내가 남긴 기록만 지울 수 있어요.");
        return { ok: true };
      }
    }
    if (
      method === "PUT" &&
      parts[1] === "photos" &&
      parts[3] === "saved" &&
      parts.length === 4
    ) {
      if (typeof body.saved !== "boolean")
        fail(400, "저장 여부를 확인해 주세요.");
      if (
        !(
          await run(
            "UPDATE photos SET saved=? WHERE id=? AND room=?",
            Number(body.saved),
            parts[2],
            me.room,
          )
        ).changes
      )
        fail(404, "사진을 찾지 못했어요.");
      return { ok: true };
    }
    if (method === "POST" && path === "/letters") {
      const request = clean(body.request, 100);
      // A sender may recover a draft after the original response was lost.
      // The opening date or attachment may no longer pass today's validation.
      if (
        await get(
          "SELECT id FROM letters WHERE author=? AND request=?",
          me.id,
          request,
        )
      )
        return { ok: true };
      // A handwritten letter may have no typed text.
      const strokes = sealedWrite
          ? envelope(body.strokes, 5 * 1024 * 1024, true)
          : cleanStrokes(body.strokes),
        text = sealedWrite
          ? envelope(body.body, 24000)
          : clean(body.body, 6000, !strokes),
        day = body.opensOn || today,
        lock = body.lock || "",
        place = lock === "place" ? clean(body.place, 60) : "",
        lat = lock === "place" ? Number(body.lat) : null,
        lng = lock === "place" ? Number(body.lng) : null;
      if (!validDay(day) || day < today)
        fail(400, "오늘 이후 날짜를 골라 주세요.");
      if (
        !["", "place", "hard"].includes(lock) ||
        (lock && day !== today) ||
        (lock === "place" && !(Math.abs(lat) <= 90 && Math.abs(lng) <= 180))
      )
        fail(400, "편지가 열릴 조건을 다시 골라 주세요.");
      // A reply hangs on a letter in this room that I can already read.
      const replyTo = clean(body.replyTo, 80, false) || null;
      if (
        replyTo &&
        !(await get(
          "SELECT id FROM letters WHERE id=? AND room=? AND (author=? OR (opensOn<=? AND (lock='' OR openedAt IS NOT NULL)))",
          replyTo,
          me.room,
          me.id,
          today,
        ))
      )
        fail(404, "답장할 편지를 찾지 못했어요.");
      // Sealed until a day or a condition: the title is all the reader sees.
      if (
        (day > today || lock) &&
        !(sealedWrite
          ? envelope(body.title, 160, true)
          : clean(body.title, 40, false))
      )
        fail(400, "봉투에 적을 제목을 써 주세요.");
      const photo = clean(body.photo, 80, false) || null;
      if (
        photo &&
        !(await get(
          "SELECT id FROM photos WHERE id=? AND room=? AND (kind<>'letter' OR author=?)",
          photo,
          me.room,
          me.id,
        ))
      )
        fail(404, "사진을 찾지 못했어요.");
      const saved = await run(
        "INSERT INTO letters(id,room,author,photo,body,opensOn,createdAt,request,title,lock,place,lat,lng,strokes,replyTo,paper,private_preview) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?) ON CONFLICT(author,request) DO NOTHING",
        sealedWrite ? privateId(body.id, "bhl1") : randomUUID(),
        me.room,
        me.id,
        photo,
        text,
        day,
        stamp,
        request,
        sealedWrite
          ? envelope(body.title, 160, true)
          : clean(body.title, 40, false),
        lock,
        place,
        lat,
        lng,
        strokes,
        replyTo,
        cleanPaper(body.paper),
        sealedWrite ? envelope(body.preview, 260) : "",
      );
      if (saved.changes && lock)
        await tell(
          lock === "place"
            ? `${me.name}님이 ${place}에서 열리는 편지를 남겼어요`
            : `${me.name}님이 힘든 날 열어 볼 편지를 남겼어요`,
          lock === "place"
            ? "그곳에 가면 열어 볼 수 있어요."
            : "마음이 지친 날 꺼내 보세요.",
          "/letters",
        );
      else if (saved.changes)
        await tell(
          day === today
            ? `${me.name}님의 ${replyTo ? "답장" : "편지"}가 도착했어요`
            : `${me.name}님이 ${day}에 열릴 편지를 남겼어요`,
          day === today
            ? "잠들기 전에 열어 보세요."
            : "그날이 오면 열어 볼 수 있어요.",
          "/letters",
        );
      return { ok: true };
    }
    if (method === "PUT" && path === "/meet") {
      const lat = Number(body.lat),
        lng = Number(body.lng);
      if (!(Math.abs(lat) <= 90 && Math.abs(lng) <= 180))
        fail(400, "위치를 확인해 주세요.");
      await run(
        "INSERT INTO meets VALUES(?,?,?,?,?) ON CONFLICT(member) DO UPDATE SET lat=excluded.lat,lng=excluded.lng,at=excluded.at",
        me.id,
        me.room,
        areaCoordinate(lat),
        areaCoordinate(lng),
        stamp,
      );
      const { mid } = await meetState();
      if (mid)
        await tell(
          "둘의 중간 지점을 찾았어요",
          "데이트 탭에서 중간에서 만날 코스를 확인해 보세요.",
          "/date",
        );
      else
        await tell(
          `${me.name}님이 지금 만나재요`,
          "위치를 보내면 둘의 중간에서 만날 곳을 찾아 드려요.",
          "/date",
        );
      return { mid };
    }
    // Only the partner opens a condition letter; a place letter checks they are there.
    if (
      parts[1] === "letters" &&
      parts[3] === "open" &&
      parts.length === 4 &&
      method === "POST"
    ) {
      const letter = await get(
        "SELECT lock,lat,lng FROM letters WHERE id=? AND room=? AND author<>? AND lock<>'' AND openedAt IS NULL",
        parts[2],
        me.room,
        me.id,
      );
      if (!letter) fail(404, "열 수 있는 편지를 찾지 못했어요.");
      if (
        letter.lock === "place" &&
        !(metersBetween(letter, body) <= OPEN_RADIUS)
      )
        fail(403, "아직 그곳이 아니에요. 가까이 가서 다시 열어 보세요.");
      await run("UPDATE letters SET openedAt=? WHERE id=?", stamp, parts[2]);
      await tell(
        `${me.name}님이 편지를 열었어요`,
        letter.lock === "place"
          ? "편지가 기다리던 곳에 도착했어요."
          : "오늘 안부를 먼저 물어봐 주세요.",
        "/letters",
      );
      return { ok: true };
    }
    // Strokes come on their own so /state stays light; sealed rules match the body.
    if (
      parts[1] === "letters" &&
      parts[3] === "strokes" &&
      parts.length === 4 &&
      method === "GET"
    ) {
      const letter = await get(
        "SELECT strokes FROM letters WHERE id=? AND room=? AND (author=? OR (opensOn<=? AND (lock='' OR openedAt IS NOT NULL)))",
        parts[2],
        me.room,
        me.id,
        today,
      );
      if (!letter) fail(404, "편지를 찾지 못했어요.");
      if (letter.strokes?.startsWith("bh1."))
        return { sealedStrokes: letter.strokes };
      return {
        strokes: letter.strokes ? JSON.parse(letter.strokes).map(asStroke) : [],
      };
    }
    // Only the reader marks a letter read, and only once it can be read.
    if (
      parts[1] === "letters" &&
      parts[3] === "read" &&
      parts.length === 4 &&
      method === "POST"
    ) {
      if (
        !(await get(
          "SELECT id FROM letters WHERE id=? AND room=? AND author<>? AND opensOn<=? AND (lock='' OR openedAt IS NOT NULL)",
          parts[2],
          me.room,
          me.id,
          today,
        ))
      )
        fail(404, "읽을 수 있는 편지를 찾지 못했어요.");
      await run(
        "UPDATE letters SET readAt=COALESCE(readAt,?) WHERE id=?",
        stamp,
        parts[2],
      );
      return { ok: true };
    }
    // Only the writer can rewrite or take back a letter.
    if (parts[1] === "letters" && parts.length === 3 && method === "PUT") {
      const letter = await get(
        "SELECT opensOn,strokes,paper FROM letters WHERE id=? AND room=? AND author=?",
        parts[2],
        me.room,
        me.id,
      );
      if (!letter) fail(404, "내가 쓴 편지만 고칠 수 있어요.");
      const day = body.opensOn ?? letter.opensOn;
      if (day !== letter.opensOn && (!validDay(day) || day < today))
        fail(400, "오늘 이후 날짜를 골라 주세요.");
      const photo =
        "photo" in body ? clean(body.photo, 80, false) || null : undefined;
      if (
        photo &&
        !(await get(
          "SELECT id FROM photos WHERE id=? AND room=? AND (kind<>'letter' OR author=?)",
          photo,
          me.room,
          me.id,
        ))
      )
        fail(404, "사진을 찾지 못했어요.");
      if (
        day > today &&
        !(sealedWrite
          ? envelope(body.title, 160, true)
          : clean(body.title, 40, false))
      )
        fail(400, "봉투에 적을 제목을 써 주세요.");
      const strokes =
        "strokes" in body
          ? sealedWrite
            ? envelope(body.strokes, 5 * 1024 * 1024, true)
            : cleanStrokes(body.strokes)
          : letter.strokes;
      await run(
        "UPDATE letters SET content_version=content_version+1,body=?,title=?,opensOn=?,photo=COALESCE(?,photo),strokes=?,paper=?,private_preview=? WHERE id=?",
        sealedWrite
          ? envelope(body.body, 24000)
          : clean(body.body, 6000, !strokes),
        sealedWrite
          ? envelope(body.title, 160, true)
          : clean(body.title, 40, false),
        day,
        photo ?? null,
        strokes,
        "paper" in body ? cleanPaper(body.paper) : letter.paper,
        sealedWrite ? envelope(body.preview, 260) : "",
        parts[2],
      );
      if (photo === null)
        await run("UPDATE letters SET photo=NULL WHERE id=?", parts[2]);
      return { ok: true };
    }
    if (parts[1] === "letters" && parts.length === 3 && method === "DELETE") {
      if (
        !(
          await run(
            "DELETE FROM letters WHERE id=? AND room=? AND author=?",
            parts[2],
            me.room,
            me.id,
          )
        ).changes
      )
        fail(404, "내가 쓴 편지만 지울 수 있어요.");
      return { ok: true };
    }
    if (method === "POST" && path === "/dates") {
      const request = clean(body.request, 100),
        first = clean(body.first, 80),
        second = clean(body.second, 80, false);
      await run(
        "INSERT INTO dates(id,room,author,day,first,second,request,area) VALUES(?,?,?,?,?,?,?,?) ON CONFLICT(author,request) DO NOTHING",
        randomUUID(),
        me.room,
        me.id,
        today,
        first,
        second,
        request,
        clean(body.area, 40, false),
      );
      return await get(
        "SELECT id FROM dates WHERE author=? AND request=?",
        me.id,
        request,
      );
    }
    if (parts[1] === "dates" && parts.length === 3 && method === "DELETE") {
      await run(
        "DELETE FROM reviews WHERE dateId=(SELECT id FROM dates WHERE id=? AND room=?)",
        parts[2],
        me.room,
      );
      await run("DELETE FROM dates WHERE id=? AND room=?", parts[2], me.room);
      return { ok: true };
    }
    if (parts[1] === "dates" && parts.length === 3 && method === "PUT") {
      if (!validDay(body.day) || body.day > today)
        fail(400, "다녀온 날짜를 확인해 주세요.");
      if (
        !(
          await run(
            "UPDATE dates SET first=?,second=?,area=?,day=? WHERE id=? AND room=?",
            clean(body.first, 80),
            clean(body.second, 80, false),
            clean(body.area, 40, false),
            body.day,
            parts[2],
            me.room,
          )
        ).changes
      )
        fail(404, "기록을 찾지 못했어요.");
      return { ok: true };
    }
    if (
      method === "PUT" &&
      parts[1] === "dates" &&
      parts[3] === "review" &&
      parts.length === 4
    ) {
      if (
        !(await get(
          "SELECT id FROM dates WHERE id=? AND room=?",
          parts[2],
          me.room,
        ))
      )
        fail(404, "기록을 찾지 못했어요.");
      if (typeof body.again !== "boolean")
        fail(400, "다시 가고 싶은지 선택해 주세요.");
      const stars = body.stars ?? 0;
      if (!Number.isInteger(stars) || stars < 0 || stars > 5)
        fail(400, "별점은 1점에서 5점까지 줄 수 있어요.");
      await run(
        "INSERT INTO reviews(dateId,author,again,note,stars,photo) VALUES(?,?,?,?,?,?) ON CONFLICT(dateId,author) DO UPDATE SET again=excluded.again,note=excluded.note,stars=excluded.stars,photo=excluded.photo",
        parts[2],
        me.id,
        Number(body.again),
        clean(body.note, 400, false),
        stars,
        await attachment("review"),
      );
      return { ok: true };
    }
    fail(404, "찾을 수 없는 요청이에요.");
  }
  return { handle, tick };
}
