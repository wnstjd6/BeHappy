#!/usr/bin/env bash
# 백업 파일을 맥북의 임시 PostgreSQL(Docker)에 되살려 표마다 행 수를 보여 준다.
# 운영 DB는 건드리지 않는다. 사용: bash scripts/restore-drill.sh ~/BeHappy-backups/behappy-….dump
set -euo pipefail
dump="${1:?백업 파일 경로를 넣어 주세요.}"
docker info >/dev/null 2>&1 || { echo "Docker Desktop을 켜 주세요." >&2; exit 1; }
name="behappy-restore-drill"
docker rm -f "$name" >/dev/null 2>&1 || true
docker run -d --name "$name" -e POSTGRES_PASSWORD=drill -p 55432:5432 postgres:16 >/dev/null
trap 'docker rm -f "$name" >/dev/null' EXIT
until docker exec "$name" pg_isready -U postgres >/dev/null 2>&1; do sleep 1; done
docker cp "$dump" "$name:/tmp/backup.dump"
# Row-level policies name the runtime role, so it has to exist before restoring.
docker exec "$name" psql -U postgres -q -c "CREATE ROLE behappy_runtime"
docker exec "$name" pg_restore -U postgres -d postgres --no-owner --no-privileges /tmp/backup.dump
docker exec -i "$name" psql -U postgres -d postgres -At <<'SQL'
SELECT format('SELECT %L || '': '' || count(*) FROM behappy.%I', tablename, tablename)
FROM pg_tables WHERE schemaname = 'behappy' ORDER BY tablename
\gexec
SQL
echo "되살리기 연습을 마쳤어요. 운영 화면의 개수와 비교해 보세요."
