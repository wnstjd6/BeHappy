// Brings a PostgreSQL database up to postgres-schema.sql. Both SQL files only add
// what is missing, so running this again changes nothing.
// Usage: MIGRATE_DATABASE_URL=<owner connection> node server/migrate.mjs
import postgres from "postgres";
import { readFile } from "node:fs/promises";
import { databaseTLS } from "./store-postgres.mjs";

const url = process.env.MIGRATE_DATABASE_URL;
if (!url)
  throw Error(
    "MIGRATE_DATABASE_URL을 넣어 주세요(테이블을 만들 수 있는 계정).",
  );
const local = ["localhost", "127.0.0.1"].includes(new URL(url).hostname);
const sql = postgres(url, {
  max: 1,
  onnotice() {},
  ssl: local ? false : databaseTLS(url),
});
const file = (name) => readFile(new URL(name, import.meta.url), "utf8");
try {
  const schema = await file("./postgres-schema.sql");
  await sql.begin((tx) => tx.unsafe(schema));
  console.log("스키마를 맞췄어요.");
  // Supabase only: re-grant the runtime role on any new table.
  const [{ supabase }] =
    await sql`SELECT to_regclass('auth.users') IS NOT NULL AS supabase`;
  if (supabase) {
    await sql.unsafe(await file("./runtime-access.sql"));
    console.log("서버 계정 권한을 맞췄어요.");
  }
} finally {
  await sql.end();
}
