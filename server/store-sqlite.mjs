import { DatabaseSync } from "node:sqlite";

export function sqliteStore(path) {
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
    CREATE TABLE IF NOT EXISTS cycles (member TEXT PRIMARY KEY REFERENCES members, room TEXT NOT NULL REFERENCES rooms, data TEXT NOT NULL, share INTEGER NOT NULL DEFAULT 0);
    CREATE TABLE IF NOT EXISTS likes (id TEXT PRIMARY KEY, room TEXT NOT NULL REFERENCES rooms, author TEXT NOT NULL REFERENCES members, text TEXT NOT NULL, createdAt TEXT NOT NULL, request TEXT NOT NULL, UNIQUE(author,request));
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
  addColumn("rooms", "room_key_hash", "TEXT");
  addColumn("letters", "private_preview", "TEXT NOT NULL DEFAULT ''");
  addColumn("rooms", "notified", "TEXT");
  addColumn("rooms", "invite_expires", "TEXT");
  db.exec(`UPDATE cycles SET share=0 WHERE share<>0;
    CREATE TABLE IF NOT EXISTS cycle_summaries (
      member TEXT PRIMARY KEY REFERENCES cycles(member) ON DELETE CASCADE,
      room TEXT NOT NULL REFERENCES rooms, summary TEXT NOT NULL CHECK(length(summary) BETWEEN 1 AND 1024)
    );`);
  addColumn("members", "push", "TEXT");
  addColumn("members", "birthday", "TEXT NOT NULL DEFAULT ''");
  addColumn("members", "blood", "TEXT NOT NULL DEFAULT ''");
  addColumn("members", "note_key_hash", "TEXT");
  addColumn("members", "private_revision", "INTEGER NOT NULL DEFAULT 0");
  addColumn("rooms", "summary_revision", "INTEGER NOT NULL DEFAULT 0");
  addColumn(
    "likes",
    "sealed",
    "INTEGER NOT NULL DEFAULT 0 CHECK (sealed=0 OR (sealed=1 AND substr(text,1,4)='bh1.' AND length(text)>40))",
  );
  addColumn("likes", "revision", "INTEGER NOT NULL DEFAULT 0");
  addColumn("letters", "sticker", "TEXT NOT NULL DEFAULT ''");
  addColumn("likes", "kind", "TEXT NOT NULL DEFAULT 'food'");
  addColumn("likes", "done", "INTEGER NOT NULL DEFAULT 0");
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
  addColumn("letters", "content_version", "INTEGER NOT NULL DEFAULT 0");
  addColumn("members", "recovery", "TEXT");
  db.exec(`CREATE UNIQUE INDEX IF NOT EXISTS member_recovery ON members(recovery);
CREATE TABLE IF NOT EXISTS push_outbox (id TEXT PRIMARY KEY,payload TEXT NOT NULL,attempts INTEGER NOT NULL DEFAULT 0,retry_at BIGINT NOT NULL DEFAULT 0);
CREATE TABLE IF NOT EXISTS comforts (member TEXT PRIMARY KEY REFERENCES members, day TEXT NOT NULL, choice TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS letter_bookmarks (member TEXT NOT NULL REFERENCES members, letter TEXT NOT NULL REFERENCES letters ON DELETE CASCADE, quote TEXT NOT NULL, PRIMARY KEY(member,letter,quote));
CREATE TABLE IF NOT EXISTS place_picks (room TEXT NOT NULL REFERENCES rooms, member TEXT PRIMARY KEY REFERENCES members, place TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS shared_drafts (room TEXT PRIMARY KEY REFERENCES rooms, id TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS photo_thumbnails (photo TEXT PRIMARY KEY REFERENCES photos ON DELETE CASCADE, bytes BLOB NOT NULL);
`);
  const get = (sql, ...args) => db.prepare(sql).get(...args);
  const all = (sql, ...args) => db.prepare(sql).all(...args);
  const run = (sql, ...args) => db.prepare(sql).run(...args);
  // One SQLite connection owns the transaction until every awaited operation finishes.
  let pending = Promise.resolve();
  function transaction(action) {
    const result = pending.then(async () => {
      db.exec("BEGIN IMMEDIATE");
      try {
        const value = await action({ get, all, run });
        db.exec("COMMIT");
        return value;
      } catch (error) {
        db.exec("ROLLBACK");
        throw error;
      }
    });
    pending = result.catch(() => {});
    return result;
  }
  return { transaction, close: () => pending.then(() => db.close()) };
}
