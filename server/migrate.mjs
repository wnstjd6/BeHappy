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
const parsed = new URL(url);
// Describes the address without its password, so a wrong secret can be fixed from the log.
const shape = () => {
  const raw = parsed.password;
  const password = decodeURIComponent(raw);
  return [
    `사용자: ${decodeURIComponent(parsed.username)}`,
    `호스트: ${parsed.hostname}:${parsed.port || 5432}`,
    `DB: ${parsed.pathname.slice(1)}`,
    `비밀번호: ${password.length}자`,
    /[\[\]]/.test(password) && "비밀번호에 [ ] 대괄호가 남아 있어요",
    /\s/.test(password) && "비밀번호에 공백이 있어요",
    /[^A-Za-z0-9%._~-]/.test(raw) && "특수문자가 인코딩되지 않았어요",
  ]
    .filter(Boolean)
    .join("\n");
};
const local = ["localhost", "127.0.0.1"].includes(parsed.hostname);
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
} catch (error) {
  console.error("연결 정보\n" + shape());
  throw error;
} finally {
  await sql.end();
}
