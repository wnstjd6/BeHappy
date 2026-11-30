#!/usr/bin/env bash
# 운영 DB의 behappy 스키마를 맥북에 백업한다. 사진은 Storage에서 따로 보관한다.
set -euo pipefail
command -v pg_dump >/dev/null || { echo "pg_dump가 필요해요. libpq를 설치하고 bin 폴더를 PATH에 넣어 주세요." >&2; exit 1; }
if [[ -z "${MIGRATE_DATABASE_URL:-}" && -t 0 ]]; then
  read -r -s -p "BeHappy DB 소유자 연결 주소를 입력해 주세요: " MIGRATE_DATABASE_URL
  echo
fi
: "${MIGRATE_DATABASE_URL:?BeHappy DB 소유자 연결 주소가 필요해요.}"
export MIGRATE_DATABASE_URL
umask 077
dir="$HOME/BeHappy-backups"
mkdir -p "$dir"
chmod 700 "$dir"
tmp=$(mktemp "$dir/.behappy-XXXXXXXX")
trap 'rm -f "$tmp" "$tmp.pem"' EXIT
file="$dir/behappy-$(date +%Y%m%d-%H%M%S)-${tmp##*.behappy-}.dump"
# Pass the password only in the child's environment, never in a command argument.
node --input-type=module - "$tmp" "$(dirname "$0")/../server/supabase-ca.json" <<'JS'
import { spawnSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { getCACertificates } from "node:tls";
let db;
try {
  db = new URL(process.env.MIGRATE_DATABASE_URL);
  if (!["postgresql:", "postgres:"].includes(db.protocol)) throw Error();
} catch {
  console.error("postgresql로 시작하는 BeHappy 연결 주소를 확인해 주세요.");
  process.exit(1);
}
const env = { ...process.env };
delete env.MIGRATE_DATABASE_URL;
const password = db.searchParams.get("password") ?? decodeURIComponent(db.password);
if (password) env.PGPASSWORD = password;
db.password = "";
db.searchParams.delete("password");
const caFile = process.argv[2] + ".pem";
if (db.hostname.endsWith(".pooler.supabase.com") || db.hostname.endsWith(".supabase.co")) {
  const {pem} = JSON.parse(readFileSync(process.argv[3], "utf8"));
  writeFileSync(caFile, [...getCACertificates("default"), pem].join("\n"), {mode:0o600,flag:"wx"});
  db.searchParams.set("sslmode","verify-full");
  db.searchParams.set("sslrootcert",caFile);
}
const dump = spawnSync("pg_dump", ["--no-password", "--dbname", db.href,
  "--schema=behappy", "--format=custom", "--no-owner", "--file", process.argv[2]],
  { env, stdio: "inherit" });
process.exit(dump.status ?? 1);
JS
mv "$tmp" "$file"
echo "백업했어요: $file"
