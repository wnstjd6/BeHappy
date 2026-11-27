#!/usr/bin/env bash
# 운영 DB(behappy 스키마)를 맥북에 백업한다. 사진은 Supabase Storage에서 따로 받는다.
# 준비: brew install libpq && brew link --force libpq
# 사용: MIGRATE_DATABASE_URL='<소유자 연결 주소>' bash scripts/backup.sh
set -euo pipefail
: "${MIGRATE_DATABASE_URL:?MIGRATE_DATABASE_URL을 넣어 주세요.}"
command -v pg_dump >/dev/null || { echo "pg_dump가 없어요. brew install libpq 후 다시 실행해 주세요." >&2; exit 1; }
dir="$HOME/BeHappy-backups"
mkdir -p "$dir"
chmod 700 "$dir"
file="$dir/behappy-$(date +%Y%m%d-%H%M).dump"
pg_dump "$MIGRATE_DATABASE_URL" --schema=behappy --format=custom --no-owner --file="$file"
chmod 600 "$file"
echo "백업했어요: $file"
