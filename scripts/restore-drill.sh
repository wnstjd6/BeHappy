#!/usr/bin/env bash
# 백업 파일을 맥북의 임시 PostgreSQL(Docker)에 되살려 표마다 행 수를 보여 준다.
# 운영 DB는 건드리지 않는다. 사용: bash scripts/restore-drill.sh ~/BeHappy-backups/behappy-….dump
set -euo pipefail
dump="${1:?백업 파일 경로를 넣어 주세요.}"
docker info >/dev/null 2>&1 || { echo "Docker Desktop을 켜 주세요." >&2; exit 1; }
[[ -f "$dump" ]] || { echo "백업 파일을 찾을 수 없어요." >&2; exit 1; }
# Match the dump writer when available: newer dumps can contain newer SQL settings.
pg_major=16
if command -v pg_restore >/dev/null && listed=$(LC_ALL=C pg_restore --list "$dump" 2>/dev/null); then
  writer=$(awk -F 'version: ' '/Dumped by pg_dump version:/ {print $2; exit}' <<< "$listed")
  if [[ "$writer" =~ ^([0-9]+)([.]|$) ]] && (( BASH_REMATCH[1] >= 16 )); then
    pg_major=${BASH_REMATCH[1]}
  fi
fi
# All access goes through docker exec and the container's Unix socket.
name=$(docker run -d --network none -e POSTGRES_PASSWORD="$(openssl rand -hex 32)" "postgres:$pg_major" -c listen_addresses='')
trap 'docker rm -fv "$name" >/dev/null' EXIT
for ((attempt=0; attempt<60; attempt++)); do
  if docker exec "$name" sh -c 'test "$(cat /proc/1/comm)" = postgres && pg_isready -U postgres' >/dev/null 2>&1; then break; fi
  sleep 1
done
docker exec "$name" pg_isready -U postgres >/dev/null
docker cp "$dump" "$name:/tmp/backup.dump"
# Row-level policies name the runtime role, so it has to exist before restoring.
docker exec "$name" psql -U postgres -q -c "CREATE ROLE behappy_runtime"
docker exec "$name" pg_restore --exit-on-error -U postgres -d postgres --no-owner --no-privileges /tmp/backup.dump
docker exec -i "$name" psql -X -v ON_ERROR_STOP=1 -U postgres -d postgres -At <<'SQL'
SELECT format('SELECT %L || '': '' || count(*) FROM behappy.%I', tablename, tablename)
FROM pg_tables WHERE schemaname = 'behappy' ORDER BY tablename
\gexec
SQL

if [[ -n "${2:-}" ]]; then
  verifier="$(dirname "$0")/../server/verify-restored-content.mjs"
  if [[ -t 0 ]]; then
    read -r -s -p "둘만의 암호화 열쇠를 입력해 주세요: " room_key
    echo
    printf '%s' "$room_key" | node "$verifier" "$name" "$2"
    unset room_key
  else
    node "$verifier" "$name" "$2"
  fi
fi
echo "되살리기 연습을 마쳤어요. 운영 화면의 개수와 비교해 보세요."
