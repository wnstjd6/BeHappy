import { readFile } from "node:fs/promises";
import { DatabaseSync } from "node:sqlite";
import postgres from "postgres";
import { databaseTLS, supabasePhotos } from "./store-postgres.mjs";

const tables = [
  "rooms",
  "members",
  "photos",
  "letters",
  "dates",
  "reviews",
  "daily",
  "answers",
  "meal_preferences",
  "home_layouts",
  "foods",
  "wishes",
  "expressions",
  "marks",
  "likes",
  "cycles",
  "cycle_summaries",
  "quiz",
  "plans",
  "itineraries",
  "itinerary_logs",
  "meets",
  "nudges",
  "comforts",
  "letter_bookmarks",
  "place_picks",
  "shared_drafts",
  "push_outbox",
];
const [mode, source] = process.argv.slice(2);
if (!["init", "dry-run", "import"].includes(mode))
  throw Error("init, dry-run, import 중 하나를 지정해 주세요.");
const existing =
  mode === "init"
    ? null
    : new DatabaseSync(
        source || new URL("../.data/twocut.sqlite", import.meta.url),
        { readOnly: true },
      );
let sql;
try {
  existing?.exec("BEGIN");
  const present = existing
    ? new Set(
        existing
          .prepare("SELECT name FROM sqlite_master WHERE type='table'")
          .all()
          .map((r) => r.name),
      )
    : new Set();
  const cutoff = new Date(Date.now() - 3600000).toISOString();
  const sourceRows = (t) =>
    t === "meets" ? " FROM meets WHERE at>=?" : " FROM " + t;
  const sourceArgs = (t) => (t === "meets" ? [cutoff] : []);
  const counts = Object.fromEntries(
    tables
      .filter((t) => present.has(t))
      .map((t) => [
        t,
        existing
          .prepare("SELECT COUNT(*) AS n" + sourceRows(t))
          .get(...sourceArgs(t)).n,
      ]),
  );
  if (existing) console.table(counts);
  if (mode !== "dry-run") {
    const { DATABASE_URL, SUPABASE_URL, SUPABASE_SECRET_KEY } = process.env;
    if (!DATABASE_URL) throw Error("DATABASE_URL을 설정해 주세요.");
    const files = supabasePhotos(SUPABASE_URL, SUPABASE_SECRET_KEY);
    sql = postgres(DATABASE_URL, {
      ssl: databaseTLS(DATABASE_URL),
      max: 1,
      prepare: false,
      onnotice() {},
    });
    if (mode === "init") {
      const schema = await readFile(
        new URL("./postgres-schema.sql", import.meta.url),
        "utf8",
      );
      await sql.begin((tx) => tx.unsafe(schema).simple());
      const endpoint = new URL("/storage/v1/bucket", SUPABASE_URL);
      const headers = {
        apikey: SUPABASE_SECRET_KEY,
        ...(SUPABASE_SECRET_KEY.startsWith("eyJ") && {
          Authorization: "Bearer " + SUPABASE_SECRET_KEY,
        }),
        "Content-Type": "application/json",
      };
      const result = await fetch(endpoint, { headers });
      if (!result.ok) throw Error("사진 저장소 확인 실패 " + result.status);
      const bucket = (await result.json()).find(
        (b) => b.id === "behappy-photos",
      );
      if (bucket?.public)
        throw Error("behappy-photos 저장소를 비공개로 설정해 주세요.");
      if (!bucket) {
        const created = await fetch(endpoint, {
          method: "POST",
          headers,
          body: JSON.stringify({
            id: "behappy-photos",
            name: "behappy-photos",
            public: false,
          }),
        });
        if (!created.ok)
          throw Error("비공개 저장소 생성 실패 " + created.status);
      }
      console.log("BeHappy 스키마와 비공개 사진 저장소를 확인했어요.");
    } else {
      await sql.begin(async (tx) => {
        await tx.unsafe("SET LOCAL search_path TO behappy");
        await tx.unsafe("SELECT pg_advisory_xact_lock(4318,1)");
        const [room] = await tx.unsafe("SELECT 1 FROM rooms LIMIT 1");
        if (room) throw Error("기존 공간이 있는 서버에는 가져올 수 없어요.");
        for (const table of tables.filter((t) => present.has(t))) {
          const columns =
            await tx`SELECT column_name FROM information_schema.columns WHERE table_schema='behappy' AND table_name=${table}`;
          const target = new Set(columns.map((r) => r.column_name));
          for (const row of existing
            .prepare(
              "SELECT rowid AS rowid,*" + sourceRows(table) + " ORDER BY rowid",
            )
            .iterate(...sourceArgs(table))) {
            if (table === "cycles") row.share = 0;
            if (table === "photos") {
              row.object_key = await files.upload(
                row.room,
                row.author,
                row.request,
                Buffer.from(row.bytes),
                row.mime,
              );
              delete row.bytes;
            }
            const fields = Object.keys(row).filter((k) =>
              target.has(k.toLowerCase()),
            );
            const params = fields.map((k) => row[k]);
            await tx.unsafe(
              "INSERT INTO " +
                table +
                " (" +
                fields.join(",") +
                ") VALUES (" +
                fields.map((_, i) => "$" + (i + 1)).join(",") +
                ")",
              params,
            );
          }
          if (counts[table] && target.has("rowid"))
            await tx.unsafe(
              "SELECT setval(pg_get_serial_sequence($1,'rowid'),(SELECT MAX(rowid) FROM " +
                table +
                "))",
              [table],
            );
          const [migrated] = await tx.unsafe(
            "SELECT COUNT(*) AS n FROM " + table,
          );
          if (Number(migrated.n) !== counts[table])
            throw Error(table + " 개수 불일치");
        }
      });
      console.log("이전한 각 테이블의 개수가 원본과 일치해요.");
    }
  }
} finally {
  existing?.close();
  await sql?.end();
}
