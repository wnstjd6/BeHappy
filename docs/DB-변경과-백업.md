# DB 변경과 백업

## DB 변경은 main에 올라가면 자동으로 적용돼요

예전에는 새 칸이나 표가 생길 때마다 Supabase SQL Editor에서 SQL을 직접 실행했어요. 순서를 틀리면(SQL보다 배포가 먼저면) 운영 앱이 상태를 못 불러왔어요. 이제는 이렇게 돌아가요.

1. 코드에서 `server/postgres-schema.sql`에 새 칸이나 표를 적어요. 이 파일은 없는 것만 만드는 `IF NOT EXISTS` 문장이라 여러 번 실행해도 안전해요.
2. develop을 main에 합치면 GitHub Actions의 **DB** 작업(`.github/workflows/db.yml`)이 `node server/migrate.mjs`를 실행해요.
   - 스키마 파일을 운영 DB에 적용해요.
   - `server/runtime-access.sql`로 서버 계정(`behappy_runtime`)에 새 표 권한과 보안 규칙을 다시 줘요.
3. Render는 GitHub 검사가 모두 통과한 **뒤에** 배포해요(`render.yaml`의 `autoDeployTrigger: checksPass`). 그래서 DB가 먼저 준비돼요.

CI는 PR마다 같은 스크립트를 테스트용 PostgreSQL에 **두 번** 실행해서, 다시 실행해도 깨지지 않는지 확인해요.

### 처음 한 번 해야 할 설정

1. **GitHub Secret 넣기:** 저장소 → Settings → Secrets and variables → Actions → New repository secret
   - 이름: `MIGRATE_DATABASE_URL`
   - 값: Supabase → Connect → **Session pooler**의 연결 주소. 사용자는 `postgres.<프로젝트 ID>`(소유자)이고, 비밀번호는 DB 비밀번호예요. 서버용 `behappy_runtime` 주소가 아니라 표를 만들 수 있는 **소유자** 주소여야 해요.
2. **Render 자동 배포 조건 확인:** Render → behappy-api → Settings → Build & Deploy → Auto-Deploy가 **After CI Checks Pass**인지 봐요. Blueprint로 연결돼 있으면 `render.yaml`대로 바뀌어요.

Secret이 없으면 DB 작업이 실패하고, Render도 배포하지 않아요. 운영 서버는 예전 버전 그대로 안전하게 남아 있어요.

### 손으로 실행할 때

```sh
MIGRATE_DATABASE_URL='<소유자 연결 주소>' npm --prefix server run migrate
```

## 백업과 되살리기 연습

### 백업

```sh
brew install libpq && brew link --force libpq   # 처음 한 번, pg_dump 설치
MIGRATE_DATABASE_URL='<소유자 연결 주소>' bash scripts/backup.sh
```

`~/BeHappy-backups/behappy-날짜.dump`에 저장돼요. 폴더와 파일은 본인만 읽을 수 있게 권한을 막아 둬요. 편지·손글씨·사진은 기기에서 암호화된 채로 들어 있지만, 데이트 코스나 질문 답변처럼 읽을 수 있는 기록도 들어 있어요. 외부에 올리지 마세요.

**사진 원본**은 DB가 아니라 Supabase Storage의 `behappy-photos` 버킷에 있어요. Supabase 화면에서 버킷을 내려받아 같은 폴더에 함께 보관해요.

**암호화 열쇠 사본**도 따로 보관해야 해요. 백업이 있어도 열쇠가 없으면 편지와 사진을 열 수 없어요.

### 되살리기 연습 (한 달에 한 번 권장)

Docker Desktop을 켜고 실행해요. 운영 DB는 건드리지 않고 맥북의 임시 DB에만 되살려요.

```sh
bash scripts/restore-drill.sh ~/BeHappy-backups/behappy-20261128-0900.dump
```

표마다 행 수(예: `letters: 42`)가 나와요. 운영 앱에서 보이는 편지 수나 사진 수와 비슷한지 비교해요. 끝나면 임시 DB는 자동으로 지워져요.
