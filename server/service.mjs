import { quizItems } from "./questions.mjs";
import dailyQuestions from "./daily-questions.json" with { type: "json" };
import homeCatalog from "./home-catalog.json" with { type: "json" };
import { DatabaseSync } from "node:sqlite";
import { createHash, randomBytes, randomUUID } from "node:crypto";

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
const OPEN_RADIUS = 200;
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
export function calendarDay(now, zone) {
  const parts = new Intl.DateTimeFormat("en", {
    timeZone: zone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(now);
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
function itineraryFields(body, today) {
  if (!validDay(body.day) || body.day < today)
    fail(400, "오늘이나 그 뒤의 날짜를 골라 주세요.");
  if (
    !Array.isArray(body.stops) ||
    !body.stops.length ||
    body.stops.length > 10
  )
    fail(400, "장소를 1곳에서 10곳까지 넣어 주세요.");
  const stops = body.stops.map((stop) => {
    const time = typeof stop?.time === "string" ? stop.time : "";
    if (time && !/^([01]\d|2[0-3]):[0-5]\d$/.test(time))
      fail(400, "시간은 14:30처럼 적어 주세요.");
    return {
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
) {
  const db = new DatabaseSync(path);
  db.exec(`
    PRAGMA foreign_keys = ON; PRAGMA journal_mode = WAL;
    CREATE TABLE IF NOT EXISTS rooms (id TEXT PRIMARY KEY, invite TEXT UNIQUE, since TEXT NOT NULL, zone TEXT NOT NULL, title TEXT NOT NULL DEFAULT '우리 오늘');
    CREATE TABLE IF NOT EXISTS members (id TEXT PRIMARY KEY, room TEXT NOT NULL REFERENCES rooms, name TEXT NOT NULL, token TEXT UNIQUE NOT NULL);
    CREATE TABLE IF NOT EXISTS photos (id TEXT PRIMARY KEY, room TEXT NOT NULL, author TEXT NOT NULL, day TEXT NOT NULL, createdAt TEXT NOT NULL, caption TEXT NOT NULL, place TEXT NOT NULL, saved INTEGER NOT NULL DEFAULT 0, bytes BLOB NOT NULL, mime TEXT NOT NULL, request TEXT NOT NULL, UNIQUE(author, request));
    CREATE TABLE IF NOT EXISTS letters (id TEXT PRIMARY KEY, room TEXT NOT NULL, author TEXT NOT NULL, photo TEXT, body TEXT NOT NULL, opensOn TEXT NOT NULL, createdAt TEXT NOT NULL, request TEXT NOT NULL, UNIQUE(author, request));
    CREATE TABLE IF NOT EXISTS dates (id TEXT PRIMARY KEY, room TEXT NOT NULL, author TEXT NOT NULL, day TEXT NOT NULL, first TEXT NOT NULL, second TEXT NOT NULL, request TEXT NOT NULL, UNIQUE(author,request));
    CREATE TABLE IF NOT EXISTS reviews (dateId TEXT NOT NULL REFERENCES dates(id), author TEXT NOT NULL, again INTEGER NOT NULL, note TEXT NOT NULL, PRIMARY KEY(dateId,author));
    CREATE TABLE IF NOT EXISTS daily (room TEXT NOT NULL, day TEXT NOT NULL, prompt TEXT NOT NULL, PRIMARY KEY(room,day));
    CREATE TABLE IF NOT EXISTS answers (room TEXT NOT NULL, day TEXT NOT NULL, author TEXT NOT NULL, body TEXT NOT NULL, PRIMARY KEY(room,day,author));
    CREATE TABLE IF NOT EXISTS meal_preferences (room TEXT NOT NULL REFERENCES rooms, author TEXT NOT NULL REFERENCES members, day TEXT NOT NULL, avoid TEXT NOT NULL, PRIMARY KEY(room,author));
    CREATE TABLE IF NOT EXISTS home_layouts (room TEXT PRIMARY KEY REFERENCES rooms, settings TEXT NOT NULL, revision INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS foods (id TEXT PRIMARY KEY, room TEXT NOT NULL REFERENCES rooms, author TEXT NOT NULL REFERENCES members, name TEXT NOT NULL, note TEXT NOT NULL, stars INTEGER NOT NULL, day TEXT NOT NULL, request TEXT NOT NULL, UNIQUE(author,request));
    CREATE TABLE IF NOT EXISTS wishes (id TEXT PRIMARY KEY, room TEXT NOT NULL REFERENCES rooms, author TEXT NOT NULL REFERENCES members, title TEXT NOT NULL, done INTEGER NOT NULL DEFAULT 0, request TEXT NOT NULL, UNIQUE(author,request));
    CREATE TABLE IF NOT EXISTS expressions (id TEXT PRIMARY KEY, room TEXT NOT NULL REFERENCES rooms, author TEXT NOT NULL REFERENCES members, term TEXT NOT NULL, meaning TEXT NOT NULL, origin TEXT NOT NULL, example TEXT NOT NULL, day TEXT NOT NULL, revision INTEGER NOT NULL DEFAULT 0, request TEXT NOT NULL, UNIQUE(author,request));
    CREATE TABLE IF NOT EXISTS marks (id TEXT PRIMARY KEY, room TEXT NOT NULL REFERENCES rooms, author TEXT NOT NULL REFERENCES members, title TEXT NOT NULL, day TEXT NOT NULL, yearly INTEGER NOT NULL, request TEXT NOT NULL, UNIQUE(author,request));
    CREATE TABLE IF NOT EXISTS quiz (room TEXT NOT NULL REFERENCES rooms, item INTEGER NOT NULL, author TEXT NOT NULL REFERENCES members, self INTEGER NOT NULL, guess INTEGER NOT NULL, PRIMARY KEY(room,item,author));
    CREATE TABLE IF NOT EXISTS plans (id TEXT PRIMARY KEY, room TEXT NOT NULL REFERENCES rooms, author TEXT NOT NULL REFERENCES members, day TEXT NOT NULL, first TEXT NOT NULL, second TEXT NOT NULL, area TEXT NOT NULL, status TEXT NOT NULL, request TEXT NOT NULL, UNIQUE(author,request));
    CREATE TABLE IF NOT EXISTS itinerary_logs (itinerary TEXT NOT NULL, room TEXT NOT NULL REFERENCES rooms, author TEXT NOT NULL REFERENCES members, at TEXT NOT NULL, note TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS itineraries (id TEXT PRIMARY KEY, room TEXT NOT NULL REFERENCES rooms, author TEXT NOT NULL REFERENCES members, title TEXT NOT NULL, day TEXT NOT NULL, area TEXT NOT NULL, stops TEXT NOT NULL, revision INTEGER NOT NULL DEFAULT 0, request TEXT NOT NULL, UNIQUE(author,request));
    CREATE TABLE IF NOT EXISTS meets (member TEXT PRIMARY KEY REFERENCES members, room TEXT NOT NULL REFERENCES rooms, lat REAL NOT NULL, lng REAL NOT NULL, at TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS nudges (room TEXT NOT NULL REFERENCES rooms, author TEXT NOT NULL REFERENCES members, at TEXT NOT NULL);
    CREATE INDEX IF NOT EXISTS expressions_room ON expressions(room);
    CREATE INDEX IF NOT EXISTS photo_room_day ON photos(room,day);
  `);
  function addColumn(table, column, definition) {
    if (
      !db
        .prepare(`PRAGMA table_info(${table})`)
        .all()
        .some((c) => c.name === column)
    )
      db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`);
  }
  addColumn("rooms", "title", "TEXT NOT NULL DEFAULT '우리 오늘'");
  addColumn("rooms", "notified", "TEXT");
  addColumn("members", "push", "TEXT");
  addColumn("dates", "area", "TEXT NOT NULL DEFAULT ''");
  addColumn("reviews", "stars", "INTEGER NOT NULL DEFAULT 0");
  addColumn("reviews", "photo", "TEXT");
  addColumn("foods", "photo", "TEXT");
  // Food and review photos are attachments, not part of the daily feed.
  addColumn("photos", "kind", "TEXT NOT NULL DEFAULT 'daily'");
  // Photos shared together form one daily record; older rows stand alone.
  addColumn("photos", "post", "TEXT NOT NULL DEFAULT ''");
  addColumn("letters", "title", "TEXT NOT NULL DEFAULT ''");
  // '' opens by date; 'place' near (lat,lng); 'hard' when the partner chooses.
  addColumn("letters", "lock", "TEXT NOT NULL DEFAULT ''");
  addColumn("letters", "place", "TEXT NOT NULL DEFAULT ''");
  addColumn("letters", "lat", "REAL");
  addColumn("letters", "lng", "REAL");
  addColumn("letters", "openedAt", "TEXT");
  addColumn("letters", "strokes", "TEXT NOT NULL DEFAULT ''");
  addColumn("letters", "replyTo", "TEXT");
  // The paper a handwritten letter was written on: plain, lined, grid or dots.
  addColumn("letters", "paper", "TEXT NOT NULL DEFAULT 'plain'");
  // When the partner first read it; letters from before this column count as read.
  if (
    !db
      .prepare("PRAGMA table_info(letters)")
      .all()
      .some((c) => c.name === "readAt")
  ) {
    addColumn("letters", "readAt", "TEXT");
    db.exec("UPDATE letters SET readAt=createdAt");
  }
  const get = (sql, ...args) => db.prepare(sql).get(...args);
  const all = (sql, ...args) => db.prepare(sql).all(...args);
  const run = (sql, ...args) => db.prepare(sql).run(...args);
  function readHome(roomId) {
    const row = get(
      "SELECT settings,revision FROM home_layouts WHERE room=?",
      roomId,
    );
    return row
      ? { ...JSON.parse(row.settings), revision: row.revision }
      : { theme: "sprout", blocks: homeCatalog.defaultBlocks, revision: 0 };
  }
  function transaction(fn) {
    db.exec("BEGIN IMMEDIATE");
    try {
      const value = fn();
      db.exec("COMMIT");
      return value;
    } catch (error) {
      db.exec("ROLLBACK");
      throw error;
    }
  }
  // Push failures must never fail the write that triggered them.
  function pushTo(room, except, title, body, path) {
    const to = all(
      "SELECT push FROM members WHERE room=? AND id IS NOT ? AND push IS NOT NULL",
      room,
      except,
    ).map((m) => m.push);
    if (!to.length) return;
    try {
      notify(
        to.map((t) => ({
          to: t,
          title,
          body,
          sound: "default",
          data: { path },
        })),
      );
    } catch {}
  }
  const marksOf = (room) =>
    all(
      "SELECT id,author,title,day,yearly FROM marks WHERE room=? ORDER BY day",
      room,
    );
  // Morning reminders: once per room-local day, from 9 a.m.
  function tick() {
    const now = clock();
    for (const room of all("SELECT id,zone,since,notified FROM rooms")) {
      const today = calendarDay(now, room.zone);
      const hour = Number(
        new Intl.DateTimeFormat("en", {
          timeZone: room.zone,
          hour: "numeric",
          hourCycle: "h23",
        }).format(now),
      );
      if (room.notified === today || hour < 9) continue;
      run("UPDATE rooms SET notified=? WHERE id=?", today, room.id);
      const tomorrow = shiftDay(today, 1);
      if (today.endsWith("-01"))
        pushTo(
          room.id,
          null,
          "지난달 돌아보기가 준비됐어요",
          "한 달 동안 함께 남긴 것들을 모아 봤어요.",
          "/recap",
        );
      for (const e of upcoming(room.since, today, marksOf(room.id))) {
        if (e.date === today)
          pushTo(
            room.id,
            null,
            `오늘은 ${e.title}${copula(e.title)}`,
            "서로에게 한마디 남겨 볼까요?",
            "/anniversaries",
          );
        else if (e.date === tomorrow)
          pushTo(
            room.id,
            null,
            `내일은 ${e.title}${copula(e.title)}`,
            "오늘 편지를 써 두면 내일 열어 볼 수 있어요.",
            "/anniversaries",
          );
      }
      if (
        get(
          "SELECT 1 FROM plans WHERE room=? AND day=? AND status='accepted'",
          room.id,
          shiftDay(today, -1),
        )
      )
        pushTo(
          room.id,
          null,
          "어제 데이트는 어땠어요?",
          "다녀왔다면 '다녀왔어요'를 눌러 기록하고 별점을 남겨 주세요.",
          "/date",
        );
      for (const letter of all(
        "SELECT l.author,l.createdAt,m.name FROM letters l JOIN members m ON m.id=l.author WHERE l.room=? AND l.opensOn=?",
        room.id,
        today,
      )) {
        const written = calendarDay(new Date(letter.createdAt), room.zone);
        if (written < today)
          pushTo(
            room.id,
            letter.author,
            "기다리던 편지가 열렸어요",
            `${letter.name}님이 ${written}에 쓴 편지예요.`,
            "/letters",
          );
      }
    }
  }
  function insertMember(room, name) {
    const token = randomBytes(32).toString("base64url");
    run(
      "INSERT INTO members(id,room,name,token) VALUES(?,?,?,?)",
      randomUUID(),
      room,
      name,
      digest(token),
    );
    return { token };
  }
  function handle(method, path, token, body = {}) {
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
      return transaction(() => {
        const room = randomUUID();
        run(
          "INSERT INTO rooms(id,invite,since,zone,title) VALUES(?,?,?,?,?)",
          room,
          randomBytes(6).toString("hex").toUpperCase(),
          body.since,
          zone,
          clean(body.title || "우리 오늘", 30),
        );
        if (body.home !== undefined) {
          run(
            "INSERT INTO home_layouts VALUES(?,?,1)",
            room,
            JSON.stringify(homeSettings(body.home)),
          );
        }
        return insertMember(room, name);
      });
    }
    if (method === "POST" && path === "/join") {
      const name = clean(body.name, 24),
        invite = clean(body.invite, 24).toUpperCase();
      return transaction(() => {
        const room = get("SELECT id FROM rooms WHERE invite=?", invite);
        if (!room) fail(404, "사용할 수 없는 초대 코드예요.");
        run("UPDATE rooms SET invite=NULL WHERE id=?", room.id);
        return insertMember(room.id, name);
      });
    }
    const me =
      typeof token === "string" &&
      token &&
      get("SELECT id,room,name FROM members WHERE token=?", digest(token));
    if (!me) fail(401, "연결 정보를 다시 확인해 주세요.");
    const room = get("SELECT * FROM rooms WHERE id=?", me.room),
      today = calendarDay(now, room.zone);
    const tell = (title, body, path) =>
      pushTo(me.room, me.id, title, body, path);
    // Shared positions last an hour; only the straight-line midpoint leaves the server.
    // shortcut: midpoint by distance, not travel time; upgrade with a routing API.
    function meetState() {
      const fresh = all(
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
                lat: (mine.lat + theirs.lat) / 2,
                lng: (mine.lng + theirs.lng) / 2,
              }
            : null,
        // Only a request still waiting on me; once I share, it is answered.
        partnerAsked: !!theirs && !mine,
      };
    }
    function ensureQuestion() {
      const ordinal = Math.floor(Date.parse(today + "T12:00:00Z") / 86400000);
      const offset = parseInt(digest(me.room).slice(0, 8), 16);
      run(
        "INSERT OR IGNORE INTO daily VALUES(?,?,?)",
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
      const result = transaction(() => {
        const fresh = !get(
          "SELECT 1 FROM answers WHERE room=? AND day=? AND author=?",
          me.room,
          day,
          me.id,
        );
        if (day === today) ensureQuestion();
        else {
          if (!get("SELECT 1 FROM daily WHERE room=? AND day=?", me.room, day))
            fail(404, "이날의 질문을 찾을 수 없어요.");
          if (
            get(
              "SELECT 1 FROM answers WHERE room=? AND day=? AND author=?",
              me.room,
              day,
              me.id,
            )
          )
            fail(409, "지난 날짜에 남긴 답은 기록으로 보관돼요.");
        }
        run(
          "INSERT INTO answers VALUES(?,?,?,?) ON CONFLICT(room,day,author) DO UPDATE SET body=excluded.body",
          me.room,
          day,
          me.id,
          answer,
        );
        const { n } = get(
          "SELECT COUNT(*) AS n FROM answers WHERE room=? AND day=?",
          me.room,
          day,
        );
        return { fresh, count: n };
      });
      if (result.fresh) {
        if (result.count === 2)
          tell(
            "두 사람의 답이 열렸어요",
            get("SELECT prompt FROM daily WHERE room=? AND day=?", me.room, day)
              .prompt,
            "/",
          );
        else
          tell(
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
        run(
          "INSERT INTO meal_preferences(room,author,day,avoid) VALUES(?,?,?,?) ON CONFLICT(room,author) DO UPDATE SET day=excluded.day,avoid=excluded.avoid",
          me.room,
          me.id,
          today,
          avoid,
        );
      } else {
        run(
          "DELETE FROM meal_preferences WHERE room=? AND author=?",
          me.room,
          me.id,
        );
      }
      return { ok: true };
    }
    if (method === "GET" && path === "/me") return { id: me.id };
    if (method === "GET" && path === "/state") {
      ensureQuestion();
      const responses = all(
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
      const questions = all(
        "SELECT day,prompt FROM daily WHERE room=? ORDER BY day DESC",
        me.room,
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
      const picks = all(
        "SELECT item,author,self,guess FROM quiz WHERE room=?",
        me.room,
      );
      return {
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
          get(
            "SELECT at FROM nudges WHERE room=? AND author<>? ORDER BY at DESC LIMIT 1",
            me.room,
            me.id,
          )?.at ?? null,
        mealPreferences: all(
          "SELECT author,avoid FROM meal_preferences WHERE room=? AND day=? ORDER BY author",
          me.room,
          today,
        ),
        home: readHome(me.room),
        expressions: all(
          "SELECT id,author,term,meaning,origin,example,day,revision FROM expressions WHERE room=? ORDER BY rowid DESC",
          me.room,
        ),
        plans: all(
          "SELECT id,author,day,first,second,area,status FROM plans WHERE room=? AND (day=? OR status='accepted') ORDER BY day DESC,rowid DESC",
          me.room,
          today,
        ),
        itineraries: all(
          "SELECT id,author,title,day,area,stops,revision FROM itineraries WHERE room=? ORDER BY day,rowid",
          me.room,
        ).map((i) => ({
          ...i,
          stops: JSON.parse(i.stops),
          // The last few saves, newest first.
          log: all(
            "SELECT author,at,note FROM itinerary_logs WHERE itinerary=? ORDER BY at DESC,rowid DESC LIMIT 5",
            i.id,
          ),
        })),
        marks: marksOf(me.room),
        upcoming: upcoming(room.since, today, marksOf(me.room)),
        foods: all(
          "SELECT id,author,name,note,stars,day,photo FROM foods WHERE room=? ORDER BY day DESC,rowid DESC",
          me.room,
        ),
        wishes: all(
          "SELECT id,title,done FROM wishes WHERE room=? ORDER BY done,rowid DESC",
          me.room,
        ),
        me: me.id,
        today,
        title: room.title,
        zone: room.zone,
        since: room.since,
        invite: room.invite,
        members: all(
          "SELECT id,name FROM members WHERE room=? ORDER BY rowid",
          me.room,
        ),
        photos: all(
          "SELECT id,author,day,createdAt,caption,place,saved,CASE post WHEN '' THEN id ELSE post END AS post FROM photos WHERE room=? AND kind='daily' ORDER BY createdAt DESC,rowid DESC",
          me.room,
        ),
        dates: all(
          "SELECT id,author,day,first,second,area FROM dates WHERE room=? ORDER BY day DESC,rowid DESC",
          me.room,
        ),
        reviews: all(
          "SELECT r.* FROM reviews r JOIN dates d ON r.dateId=d.id WHERE d.room=?",
          me.room,
        ),
        meet: meetState(),
        letters: all(
          "SELECT id,author,CASE WHEN author=? OR (opensOn<=? AND (lock='' OR openedAt IS NOT NULL)) THEN photo ELSE NULL END AS photo,opensOn,createdAt,title,lock,place,openedAt,readAt,replyTo,paper,strokes<>'' AS hand,CASE WHEN author=? OR (opensOn<=? AND (lock='' OR openedAt IS NOT NULL)) THEN body ELSE NULL END AS body FROM letters WHERE room=? ORDER BY createdAt DESC,rowid DESC",
          me.id,
          today,
          me.id,
          today,
          me.room,
        ),
      };
    }
    if (method === "PUT" && path === "/push-token") {
      const push = body.token === null ? null : clean(body.token, 200);
      if (push !== null && !pushToken.test(push))
        fail(400, "알림 토큰을 확인해 주세요.");
      // A device signed into a new space stops getting the old space's alerts.
      if (push)
        run("UPDATE members SET push=NULL WHERE push=? AND id<>?", push, me.id);
      run("UPDATE members SET push=? WHERE id=?", push, me.id);
      return { ok: true };
    }
    // Development only: lets one simulator act as the partner too.
    if (method === "POST" && path === "/dev/partner-token") {
      if (!dev) fail(404, "찾을 수 없는 요청이에요.");
      const other = get(
        "SELECT id FROM members WHERE room=? AND id<>?",
        me.room,
        me.id,
      );
      if (!other) fail(404, "아직 상대가 들어오지 않았어요.");
      const next = randomBytes(32).toString("base64url");
      run("UPDATE members SET token=? WHERE id=?", digest(next), other.id);
      return { token: next };
    }
    if (method === "PUT" && path === "/me/name") {
      run("UPDATE members SET name=? WHERE id=?", clean(body.name, 24), me.id);
      return { ok: true };
    }
    if (method === "PUT" && path === "/room/since") {
      if (!validDay(body.since) || body.since > today)
        fail(400, "처음 만난 날짜를 확인해 주세요.");
      run("UPDATE rooms SET since=? WHERE id=?", body.since, me.room);
      return { ok: true };
    }
    if (method === "PUT" && path === "/room/title") {
      run(
        "UPDATE rooms SET title=? WHERE id=?",
        clean(body.title, 30),
        me.room,
      );
      return { ok: true };
    }
    if (method === "PUT" && path === "/room/home") {
      const settings = homeSettings(body);
      return transaction(() => {
        const current = readHome(me.room);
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
        run(
          "INSERT INTO home_layouts VALUES(?,?,?) ON CONFLICT(room) DO UPDATE SET settings=excluded.settings,revision=excluded.revision",
          me.room,
          JSON.stringify(settings),
          current.revision + 1,
        );
        return { ok: true };
      });
    }
    if (method === "PUT" && path === "/quiz") {
      const q = Number.isInteger(body.item) && quizItems[body.item];
      const pick = (v) => Number.isInteger(v) && v >= 0 && v < q.options.length;
      if (!q || !pick(body.self) || !pick(body.guess))
        fail(400, "고른 답을 확인해 주세요.");
      const saved = run(
        "INSERT INTO quiz VALUES(?,?,?,?,?) ON CONFLICT DO NOTHING",
        me.room,
        body.item,
        me.id,
        body.self,
        body.guess,
      );
      if (!saved.changes) fail(409, "이미 답한 문항이에요.");
      if (
        get(
          "SELECT COUNT(*) AS n FROM quiz WHERE room=? AND item=?",
          me.room,
          body.item,
        ).n === 2
      )
        tell(
          `${me.name}님도 답했어요`,
          `‘${q.prompt}’ 서로 맞혔는지 확인해 보세요.`,
          "/quiz",
        );
      return { ok: true };
    }
    if (method === "POST" && path === "/plans") {
      const first = clean(body.first, 80),
        second = clean(body.second, 80, false);
      const saved = transaction(() => {
        run(
          "UPDATE plans SET status='replaced' WHERE room=? AND author=? AND status='pending'",
          me.room,
          me.id,
        );
        return run(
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
      });
      if (saved.changes)
        tell(
          `${me.name}님이 오늘 보자고 해요`,
          second ? `${first} → ${second}` : first,
          "/date",
        );
      return { ok: true };
    }
    // A date counts only after the two actually went.
    if (method === "PUT" && /^\/plans\/[^/]+\/done$/.test(path)) {
      if (typeof body.went !== "boolean") fail(400, "다녀왔는지 골라 주세요.");
      const plan = get(
        "SELECT * FROM plans WHERE id=? AND room=?",
        path.split("/")[2],
        me.room,
      );
      if (!plan) fail(404, "약속을 찾지 못했어요.");
      if (plan.status !== "accepted") fail(409, "이미 정리한 약속이에요.");
      const dateId = randomUUID();
      transaction(() => {
        run(
          "UPDATE plans SET status=? WHERE id=?",
          body.went ? "done" : "missed",
          plan.id,
        );
        if (body.went)
          run(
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
      });
      if (body.went)
        tell(
          `${me.name}님이 데이트를 기록했어요`,
          "별점과 한 줄 평을 남겨 볼까요?",
          "/calendar",
        );
      return body.went ? { dateId, day: plan.day } : { ok: true };
    }
    if (method === "PUT" && /^\/plans\/[^/]+$/.test(path)) {
      if (typeof body.accept !== "boolean")
        fail(400, "좋아 또는 다음에를 골라 주세요.");
      const plan = get(
        "SELECT * FROM plans WHERE id=? AND room=?",
        path.slice("/plans/".length),
        me.room,
      );
      if (!plan) fail(404, "제안을 찾지 못했어요.");
      if (plan.author === me.id)
        fail(403, "내가 보낸 제안에는 답할 수 없어요.");
      if (plan.status !== "pending" || plan.day !== today)
        fail(409, "이미 지나간 제안이에요.");
      run(
        "UPDATE plans SET status=? WHERE id=?",
        body.accept ? "accepted" : "declined",
        plan.id,
      );
      pushTo(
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
      const result = transaction(() => {
        const last = get(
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
          run("INSERT INTO nudges VALUES(?,?,?)", me.room, me.id, stamp);
        else run("UPDATE nudges SET at=? WHERE rowid=?", stamp, last.rowid);
        return { sent: true, notify, retryAfterMs: NUDGE_INTERVAL_MS };
      });
      if (result.notify)
        tell(
          `${me.name}님이 보고 싶대요`,
          "하트를 눌러 마음을 돌려주세요.",
          "/",
        );
      return { ok: true, sent: result.sent, retryAfterMs: result.retryAfterMs };
    }
    if (method === "POST" && path === "/marks") {
      const day = body.day;
      if (!validDay(day)) fail(400, "기념일 날짜를 확인해 주세요.");
      if (typeof body.yearly !== "boolean")
        fail(400, "매년 반복할지 선택해 주세요.");
      if (!body.yearly && day < today)
        fail(400, "지난 날짜는 매년 반복으로 남겨 주세요.");
      run(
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
    const attachment = (kind) => {
      const photo = clean(body.photo, 80, false) || null;
      if (
        photo &&
        !get(
          "SELECT id FROM photos WHERE id=? AND room=? AND kind=?",
          photo,
          me.room,
          kind,
        )
      )
        fail(404, "사진을 찾지 못했어요.");
      return photo;
    };
    if (method === "POST" && path === "/foods") {
      if (!validDay(body.day) || body.day > today)
        fail(400, "다녀온 날짜를 확인해 주세요.");
      if (!Number.isInteger(body.stars) || body.stars < 1 || body.stars > 5)
        fail(400, "별점을 1개에서 5개까지 골라 주세요.");
      run(
        "INSERT INTO foods(id,room,author,name,note,stars,day,request,photo) VALUES(?,?,?,?,?,?,?,?,?) ON CONFLICT(author,request) DO NOTHING",
        randomUUID(),
        me.room,
        me.id,
        clean(body.name, 40),
        clean(body.note, 100, false),
        body.stars,
        body.day,
        clean(body.request, 100),
        attachment("food"),
      );
      return { ok: true };
    }
    if (method === "POST" && path === "/wishes") {
      run(
        "INSERT INTO wishes(id,room,author,title,request) VALUES(?,?,?,?,?) ON CONFLICT(author,request) DO NOTHING",
        randomUUID(),
        me.room,
        me.id,
        clean(body.title, 100),
        clean(body.request, 100),
      );
      return { ok: true };
    }
    const parts = path.split("/");
    if (path === "/itineraries" && method === "POST") {
      const f = itineraryFields(body, today),
        id = randomUUID();
      const saved = run(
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
        run(
          "INSERT INTO itinerary_logs VALUES(?,?,?,?,?)",
          id,
          me.room,
          me.id,
          stamp,
          "코스를 만들었어요",
        );
      if (saved.changes)
        tell(
          `${me.name}님이 데이트 코스를 짰어요`,
          `${f.day} ${f.title}`,
          "/date",
        );
      return { ok: true };
    }
    if (
      parts[1] === "itineraries" &&
      parts.length === 3 &&
      (method === "PUT" || method === "DELETE")
    ) {
      return transaction(() => {
        const entry = get(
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
          run(
            "DELETE FROM itineraries WHERE id=? AND room=?",
            parts[2],
            me.room,
          );
          run("DELETE FROM itinerary_logs WHERE itinerary=?", parts[2]);
        } else {
          const f = itineraryFields(body, today);
          run(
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
            run(
              "INSERT INTO itinerary_logs VALUES(?,?,?,?,?)",
              parts[2],
              me.room,
              me.id,
              stamp,
              note,
            );
            tell(`${me.name}님이 데이트 코스를 고쳤어요`, note, "/date");
          }
        }
        return { ok: true };
      });
    }
    if (path === "/expressions" && method === "POST") {
      const input = expressionFields(body);
      run(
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
      return transaction(() => {
        const entry = get(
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
          run(
            "UPDATE expressions SET term=?,meaning=?,origin=?,example=?,revision=revision+1 WHERE id=? AND room=?",
            ...input,
            parts[2],
            me.room,
          );
        else
          run(
            "DELETE FROM expressions WHERE id=? AND room=?",
            parts[2],
            me.room,
          );
        return { ok: true };
      });
    }
    if (method === "DELETE" && parts[1] === "foods" && parts.length === 3) {
      const food = get(
        "SELECT photo FROM foods WHERE id=? AND room=?",
        parts[2],
        me.room,
      );
      if (!food) fail(404, "맛집 기록을 찾지 못했어요.");
      transaction(() => {
        run("DELETE FROM foods WHERE id=?", parts[2]);
        if (food.photo)
          run("DELETE FROM photos WHERE id=? AND kind='food'", food.photo);
      });
      return { ok: true };
    }
    if (method === "DELETE" && parts[1] === "marks" && parts.length === 3) {
      run("DELETE FROM marks WHERE id=? AND room=?", parts[2], me.room);
      return { ok: true };
    }
    if (method === "PUT" && parts[1] === "wishes" && parts.length === 3) {
      if (typeof body.done !== "boolean")
        fail(400, "완료 여부를 확인해 주세요.");
      if (
        !run(
          "UPDATE wishes SET done=? WHERE room=? AND id=?",
          Number(body.done),
          me.room,
          parts[2],
        ).changes
      )
        fail(404, "버킷리스트 항목을 찾지 못했어요.");
      return { ok: true };
    }
    if (parts[1] === "photos" && parts.length === 3 && method === "GET") {
      const photo = get(
        "SELECT mime,bytes FROM photos WHERE id=? AND room=?",
        parts[2],
        me.room,
      );
      if (!photo) fail(404, "사진을 찾지 못했어요.");
      return photo;
    }
    if (method === "POST" && path === "/photos") {
      const request = clean(body.request, 100),
        existing = get(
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
        !get("SELECT 1 FROM photos WHERE author=? AND post=?", me.id, post);
      const { bytes, mime } = imageData(body.image),
        id = randomUUID();
      run(
        "INSERT INTO photos(id,room,author,day,createdAt,caption,place,bytes,mime,request,kind,post) VALUES(?,?,?,?,?,?,?,?,?,?,?,?)",
        id,
        me.room,
        me.id,
        day,
        stamp,
        clean(body.caption, 200, false),
        clean(body.place, 80, false),
        bytes,
        mime,
        request,
        kind,
        post,
      );
      if (kind === "daily" && first)
        tell(
          day === today
            ? `${me.name}님이 오늘의 일상을 남겼어요`
            : `${me.name}님이 ${Number(day.slice(5, 7))}월 ${Number(day.slice(8))}일의 일상을 남겼어요`,
          clean(body.caption, 200, false) || "캘린더에서 확인해 보세요.",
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
        const changed = run(
          `UPDATE photos SET caption=?,place=? WHERE ${mine}`,
          clean(body.caption, 200, false),
          clean(body.place, 80, false),
          ...args,
        ).changes;
        if (!changed) fail(404, "내가 남긴 기록만 고칠 수 있어요.");
        return { ok: true };
      }
      if (method === "DELETE") {
        transaction(() => {
          run(
            `UPDATE letters SET photo=NULL WHERE photo IN (SELECT id FROM photos WHERE ${mine})`,
            ...args,
          );
          if (!run(`DELETE FROM photos WHERE ${mine}`, ...args).changes)
            fail(404, "내가 남긴 기록만 지울 수 있어요.");
        });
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
        !run(
          "UPDATE photos SET saved=? WHERE id=? AND room=?",
          Number(body.saved),
          parts[2],
          me.room,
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
        get(
          "SELECT id FROM letters WHERE author=? AND request=?",
          me.id,
          request,
        )
      )
        return { ok: true };
      // A handwritten letter may have no typed text.
      const strokes = cleanStrokes(body.strokes),
        text = clean(body.body, 6000, !strokes),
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
        !get(
          "SELECT id FROM letters WHERE id=? AND room=? AND (author=? OR (opensOn<=? AND (lock='' OR openedAt IS NOT NULL)))",
          replyTo,
          me.room,
          me.id,
          today,
        )
      )
        fail(404, "답장할 편지를 찾지 못했어요.");
      // Sealed until a day or a condition: the title is all the reader sees.
      if ((day > today || lock) && !clean(body.title, 40, false))
        fail(400, "봉투에 적을 제목을 써 주세요.");
      const photo = clean(body.photo, 80, false) || null;
      if (
        photo &&
        !get("SELECT id FROM photos WHERE id=? AND room=?", photo, me.room)
      )
        fail(404, "사진을 찾지 못했어요.");
      const saved = run(
        "INSERT INTO letters(id,room,author,photo,body,opensOn,createdAt,request,title,lock,place,lat,lng,strokes,replyTo,paper) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?) ON CONFLICT(author,request) DO NOTHING",
        randomUUID(),
        me.room,
        me.id,
        photo,
        text,
        day,
        stamp,
        request,
        clean(body.title, 40, false),
        lock,
        place,
        lat,
        lng,
        strokes,
        replyTo,
        cleanPaper(body.paper),
      );
      if (saved.changes && lock)
        tell(
          lock === "place"
            ? `${me.name}님이 ${place}에서 열리는 편지를 남겼어요`
            : `${me.name}님이 힘든 날 열어 볼 편지를 남겼어요`,
          lock === "place"
            ? "그곳에 가면 열어 볼 수 있어요."
            : "마음이 지친 날 꺼내 보세요.",
          "/letters",
        );
      else if (saved.changes)
        tell(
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
      run(
        "INSERT INTO meets VALUES(?,?,?,?,?) ON CONFLICT(member) DO UPDATE SET lat=excluded.lat,lng=excluded.lng,at=excluded.at",
        me.id,
        me.room,
        lat,
        lng,
        stamp,
      );
      const { mid } = meetState();
      if (mid)
        tell(
          "둘의 중간 지점을 찾았어요",
          "데이트 탭에서 중간에서 만날 코스를 확인해 보세요.",
          "/date",
        );
      else
        tell(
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
      const letter = get(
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
      run("UPDATE letters SET openedAt=? WHERE id=?", stamp, parts[2]);
      tell(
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
      const letter = get(
        "SELECT strokes FROM letters WHERE id=? AND room=? AND (author=? OR (opensOn<=? AND (lock='' OR openedAt IS NOT NULL)))",
        parts[2],
        me.room,
        me.id,
        today,
      );
      if (!letter) fail(404, "편지를 찾지 못했어요.");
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
        !get(
          "SELECT id FROM letters WHERE id=? AND room=? AND author<>? AND opensOn<=? AND (lock='' OR openedAt IS NOT NULL)",
          parts[2],
          me.room,
          me.id,
          today,
        )
      )
        fail(404, "읽을 수 있는 편지를 찾지 못했어요.");
      run(
        "UPDATE letters SET readAt=COALESCE(readAt,?) WHERE id=?",
        stamp,
        parts[2],
      );
      return { ok: true };
    }
    // Only the writer can rewrite or take back a letter.
    if (parts[1] === "letters" && parts.length === 3 && method === "PUT") {
      const letter = get(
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
        !get("SELECT id FROM photos WHERE id=? AND room=?", photo, me.room)
      )
        fail(404, "사진을 찾지 못했어요.");
      if (day > today && !clean(body.title, 40, false))
        fail(400, "봉투에 적을 제목을 써 주세요.");
      const strokes =
        "strokes" in body ? cleanStrokes(body.strokes) : letter.strokes;
      run(
        "UPDATE letters SET body=?,title=?,opensOn=?,photo=COALESCE(?,photo),strokes=?,paper=? WHERE id=?",
        clean(body.body, 6000, !strokes),
        clean(body.title, 40, false),
        day,
        photo ?? null,
        strokes,
        "paper" in body ? cleanPaper(body.paper) : letter.paper,
        parts[2],
      );
      if (photo === null)
        run("UPDATE letters SET photo=NULL WHERE id=?", parts[2]);
      return { ok: true };
    }
    if (parts[1] === "letters" && parts.length === 3 && method === "DELETE") {
      if (
        !run(
          "DELETE FROM letters WHERE id=? AND room=? AND author=?",
          parts[2],
          me.room,
          me.id,
        ).changes
      )
        fail(404, "내가 쓴 편지만 지울 수 있어요.");
      return { ok: true };
    }
    if (method === "POST" && path === "/dates") {
      const request = clean(body.request, 100),
        first = clean(body.first, 80),
        second = clean(body.second, 80, false);
      run(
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
      return get(
        "SELECT id FROM dates WHERE author=? AND request=?",
        me.id,
        request,
      );
    }
    if (parts[1] === "dates" && parts.length === 3 && method === "DELETE") {
      transaction(() => {
        run(
          "DELETE FROM reviews WHERE dateId=(SELECT id FROM dates WHERE id=? AND room=?)",
          parts[2],
          me.room,
        );
        run("DELETE FROM dates WHERE id=? AND room=?", parts[2], me.room);
      });
      return { ok: true };
    }
    if (parts[1] === "dates" && parts.length === 3 && method === "PUT") {
      if (!validDay(body.day) || body.day > today)
        fail(400, "다녀온 날짜를 확인해 주세요.");
      if (
        !run(
          "UPDATE dates SET first=?,second=?,area=?,day=? WHERE id=? AND room=?",
          clean(body.first, 80),
          clean(body.second, 80, false),
          clean(body.area, 40, false),
          body.day,
          parts[2],
          me.room,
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
      if (!get("SELECT id FROM dates WHERE id=? AND room=?", parts[2], me.room))
        fail(404, "기록을 찾지 못했어요.");
      if (typeof body.again !== "boolean")
        fail(400, "다시 가고 싶은지 선택해 주세요.");
      const stars = body.stars ?? 0;
      if (!Number.isInteger(stars) || stars < 0 || stars > 5)
        fail(400, "별점은 1점에서 5점까지 줄 수 있어요.");
      run(
        "INSERT INTO reviews(dateId,author,again,note,stars,photo) VALUES(?,?,?,?,?,?) ON CONFLICT(dateId,author) DO UPDATE SET again=excluded.again,note=excluded.note,stars=excluded.stars,photo=excluded.photo",
        parts[2],
        me.id,
        Number(body.again),
        clean(body.note, 400, false),
        stars,
        attachment("review"),
      );
      return { ok: true };
    }
    fail(404, "찾을 수 없는 요청이에요.");
  }
  return { handle, tick, close: () => db.close() };
}
