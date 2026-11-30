# BeHappy

두 사람만 쓰는 커플 앱입니다. 사진, 편지, 데이트 코스, 하루 질문을 둘이 함께 쌓아 갑니다. React Native(Expo)로 만든 iPhone·iPad·Android 앱과 NestJS 서버로 이루어져 있습니다. 앱 아이콘 아래 이름은 BeHappy이고, 홈에 보이는 이름은 커플이 정합니다.

- 현재 버전: [v0.6.0](https://github.com/wnstjd6/BeHappy/releases/tag/v0.6.0)
- 처음 아이디어: [앱 아이디어](./앱%20아이디어.md)
- 화면 규칙: [docs/DESIGN.md](./docs/DESIGN.md)
- 운영과 보안: [docs/배포-운영-보안.md](./docs/배포-운영-보안.md)
- 앞으로 할 일: [docs/앞으로-할-일.md](./docs/앞으로-할-일.md)

## 주요 기능

### 오늘
- **홈 꾸미기:** 보여 줄 블록, 순서, 표지 색을 고릅니다. 바꾸면 상대 홈에도 같이 반영됩니다.
- **일상 공유:** 카메라나 앨범 사진을 한 번에 8장까지 올립니다. 사진마다 설명과 장소를 붙일 수 있고, 홈에서는 두 칸으로 보입니다.
- **하루 마무리:** 안 읽은 편지가 오면 봉투가 뜹니다.
- **1년 전 오늘:** 몇 년 전 같은 날의 사진과 편지가 나옵니다.
- **보고 싶어:** 하트를 연속으로 보냅니다. 상대가 잠잠하면 30초 뒤에 알림이 한 번 갑니다.
- **오늘은 이렇게 위로해 줘:** 오늘 받고 싶은 위로 방식을 고릅니다.

### 데이트
- **오늘 볼래?:** 지역별 코스를 추천합니다. "내 주변"은 지금 위치에서, "둘의 중간"은 두 사람 위치의 중간에서 카카오 장소 검색으로 실제 가게를 찾습니다. 상대의 정확한 위치는 내려주지 않고, 위치는 1시간 뒤 사라집니다.
- **함께 짜는 코스:** 둘이 같은 코스를 동시에 고칩니다(SSE 실시간 반영). 누가 보는 중인지 보여 주고, 고친 기록이 남고, 상대에게 알림이 갑니다. 장소마다 카카오맵 보기와 전화 버튼이 있습니다.
- **오늘 뭐 먹을까요?:** 안 당기는 음식을 빼고 메뉴 후보를 고른 다음, 룰렛이나 사다리로 정합니다.
- **우리 데이트 지도:** 다녀온 동네를 지도에 핀으로 모읍니다. iOS는 애플 지도, Android는 구글 지도를 씁니다.
- **대화주제 추천, 밸런스 게임, 퀴즈, 맛집 기록장, 버킷리스트**

### 기록
- 달력에서 날짜별 사진, 데이트, 편지, 질문 답을 다시 봅니다.
- **우리 사전:** 둘만의 유행어와 별명을 모읍니다.
- **돌아보기:** 월별로 모아서 봅니다.

### 편지함
- **편지:** 바로 읽는 편지, 정한 날에 열리는 편지, "그곳에 가면"(그 장소 100m 안에서 열림), "힘든 날에"(받는 사람이 직접 꺼내 봄)가 있습니다. 열리기 전에는 본문, 사진, 손글씨를 서버가 내려주지 않습니다.
- **손글씨 편지:** 펜 색과 굵기, 부분 지우개, 편지지 템플릿(무지, 줄, 격자, 점)을 고르고 최대 8장까지 씁니다. 받는 사람은 쓴 순서와 속도 그대로 다시 봅니다(2배속, 건너뛰기, 크게 보기).
- **그 밖에:** 답장 봉투, 편지에 사진 첨부, 임시저장, 편지갈피, 안 읽은 편지 표시가 있습니다.

### 설정
- **둘만의 암호화 열쇠:** 아래 [보안](#보안)에서 설명합니다.
- **그 밖에:** 내 복구 코드, 밤 편지 알림 시간, 앱 아이콘 바꾸기, 기념일, 데이터 내보내기가 있습니다.

### 오늘의 질문
공간마다 하루에 질문 하나가 정해집니다. 둘 다 답해야 서로의 답이 열립니다. 놓친 질문은 달력에서 나중에 답할 수 있습니다.

## 보안

- **기기 암호화:** 편지의 제목, 본문, 손글씨와 사진 원본, 설명, 장소는 폰에서 AES-256-GCM으로 잠근 뒤 서버로 보냅니다(iOS CryptoKit, Android JCA). 서버에는 열쇠가 맞는지 확인하는 SHA-256 값만 저장됩니다.
- **열쇠 연결:** 한 사람이 설정에서 열쇠를 만들고 QR 코드를 띄웁니다. 상대는 "카메라로 열쇠 찍기"로 찍어서 연결합니다. 두 폰과 열쇠 사본을 모두 잃으면 예전 편지와 사진은 아무도 열 수 없습니다. 열쇠 사본은 암호 관리자에 따로 보관하세요.
- **서버 권한:** 서버는 BeHappy 전용 DB 역할과 사진 전용 계정만 씁니다. 모든 테이블에 RLS가 켜져 있고, 사진 버킷은 비공개입니다.
- **알림 내용:** 푸시 알림에는 편지와 사진 내용을 넣지 않습니다.

## 구조

```
앱 (Expo Router)  ──HTTPS──▶  NestJS API  ──▶  SQLite (로컬 개발)
  app/  화면                   server/          PostgreSQL + Storage (Supabase, 운영)
  src/  부품·데이터·암호화                       카카오 로컬 API (장소 검색)
  modules/  네이티브 모듈                        Expo 푸시
```

| 경로 | 내용 |
| --- | --- |
| `app/(tabs)/` | 다섯 탭: 오늘(`index`), 데이트(`date`), 기록(`calendar`), 편지함(`letters`), 설정(`settings`) |
| `app/` | 탭 밖 화면: 코스 짜기, 데이트 지도, 사전, 퀴즈, 돌아보기 등 |
| `src/` | 화면 부품, 서버 연결(`data.tsx`), 기기 암호화(`private-content.ts`), 손글씨, 메뉴 게임 |
| `modules/behappy-privacy` | AES-GCM 암호화 네이티브 모듈(iOS, Android) |
| `modules/behappy-icons` | 앱 아이콘 바꾸기 네이티브 모듈 |
| `plugins/` | Expo 설정 플러그인(아이콘, Metro 포트) |
| `server/service.mjs` | 모든 API 규칙(`createService(dbPath, clock)`의 `handle`) |
| `server/store-sqlite.mjs`, `store-postgres.mjs` | 저장소. `DATABASE_URL`이 있으면 PostgreSQL을 씁니다 |
| `server/app.module.ts` | NestJS 라우트, 실시간 코스(`itinerary-live.ts`) |
| `server/nearby.mjs` | 카카오 장소, 지역 검색과 주변 코스 |
| `scripts/` | 시뮬레이터 실행, Cloudflare Tunnel, 두 네트워크 실시간 검사 |
| `render.yaml` | Render 배포 설정(값 없이 환경 변수 이름만) |

**기술 스택**
- **앱:** Expo SDK 57, React Native 0.86(New Architecture), Expo Router와 NativeTabs, react-native-svg, react-native-maps, expo-camera, expo-secure-store
- **서버:** Node.js 24, NestJS 11, node:sqlite, postgres, sharp(사진 축소본)

## 로컬에서 실행

Node.js 24 이상과 Xcode가 필요합니다.

```sh
npm ci
npm ci --prefix server
npm run simulator
```

`npm run simulator`는 아래 일을 한 번에 합니다.
- API(4318)를 개발 모드로 켭니다. 데이터는 `.data/twocut.sqlite`에 저장됩니다.
- Metro(8431)를 켭니다.
- iPhone 18 Pro 시뮬레이터를 열고, 필요하면 앱을 빌드해서 설치합니다.

VS Code에서는 **F5**로 같은 일을 할 수 있습니다.

- **API만 자동 재시작:** `npm run start:dev`
- **iOS 다시 빌드:** `npm run ios`
- **Android:** `EXPO_PUBLIC_API_URL=http://10.0.2.2:4318 npm run android`
- **카카오 장소 검색:** `server/.env`에 `KAKAO_REST_KEY`가 있어야 합니다. 이 파일은 git에 올리지 않습니다.
- **시뮬레이터 위치:** "내 주변"을 시험하려면 시뮬레이터 위치를 한국으로 바꿔야 합니다. 예: Features → Location → Custom Location → 37.5113, 127.0980.
- **개발용 계정 전환:** 개발 모드 API에서는 설정 탭 아래 "개발용" 카드로 상대 화면으로 바꿔 볼 수 있습니다. 운영 서버에서는 막혀 있습니다.

같은 Wi-Fi의 실제 폰으로 볼 때는 `HOST=0.0.0.0 npm run server`로 API를 켭니다. 그다음 `EXPO_PUBLIC_API_URL=http://<맥 IP>:4318 npx expo start --lan`으로 Metro를 엽니다.

## 운영 배포

운영 서버는 Render 무료 웹 서비스(`main` 브랜치)이고, 데이터는 Supabase에 있습니다. 맥북을 꺼도 두 폰이 서로 다른 네트워크에서 쓸 수 있습니다.

1. **Supabase 준비:** [스키마](./server/postgres-schema.sql)와 [운영 권한 SQL](./server/runtime-access.sql)을 실행하고, 비공개 `behappy-photos` 버킷을 만듭니다.
2. **Render 연결:** Render에서 `render.yaml`을 Blueprint로 열고 환경 변수를 넣습니다. 넣을 값은 `DATABASE_URL`, `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`, `BEHAPPY_STORAGE_EMAIL`, `BEHAPPY_STORAGE_PASSWORD`, `KAKAO_REST_KEY`입니다.
3. **기존 데이터 옮기기:** `node server/manage-cloud.mjs dry-run`으로 개수를 먼저 확인한 다음 `import`를 실행합니다.
4. **아침 예약 푸시:** Supabase에서 pg_cron을 켜고 [예약 SQL](./server/reminders-cron.sql)을 실행합니다.
5. **폰에 설치:** `.env.production`의 `EXPO_PUBLIC_API_URL`(운영 주소)로 Release 빌드를 설치합니다.

   ```sh
   npx expo run:ios --device --configuration Release
   ```

6. **처음 시작:** 첫 폰은 `BEHAPPY_SETUP_CODE`로 공간을 만들고, 두 번째 폰은 초대 코드로 들어옵니다. 그다음 둘 다 설정에서 암호화 열쇠를 연결합니다.

자세한 순서, 비밀 값을 다루는 방법, 백업, 보안 점검 결과는 [docs/배포-운영-보안.md](./docs/배포-운영-보안.md)에 있습니다. 맥북 서버를 그대로 밖에 열고 싶을 때는 [docs/cloudflare-tunnel.md](./docs/cloudflare-tunnel.md)를 보세요.

무료 Render 서버는 15분 동안 요청이 없으면 잠들고, 깨어나는 데 약 1분이 걸립니다.

## 앱 업데이트 (OTA)

화면·문구·계산처럼 JavaScript만 바뀐 수정은 앱을 다시 설치하지 않고 보낼 수 있어요(EAS Update).

```sh
git switch main && git pull
npm run ota -- "기념일 문구 수정"
```

- 폰은 앱을 열 때 새 업데이트를 받고, 다음에 열 때 적용해요.
- 네이티브 기능(카메라, 날짜 선택, Face ID 같은 모듈)이 바뀐 버전은 OTA로 가지 않아요. `runtimeVersion: fingerprint`라서 네이티브가 같은 빌드에만 적용돼요. 이때는 새 Release 빌드를 설치해요.
- 스크립트는 main 브랜치, 커밋 안 된 변경 없음, `.env.production`의 https 서버 주소를 확인한 뒤에만 보내요.
- 처음 한 번 `npx eas-cli@latest login`과 `npx eas-cli@latest init`, `npx eas-cli@latest update:configure`가 필요해요.

## 푸시 알림

상대가 사진을 올리거나, 편지를 보내거나, 질문에 답하면 Expo 푸시로 알립니다. 알림을 누르면 해당 탭이 열립니다. 푸시를 쓰려면 아래가 필요합니다.
- 처음 한 번 `npx eas init`으로 EAS 프로젝트 ID를 넣습니다.
- `npx eas credentials`로 iOS APNs 키와 Android FCM 키를 등록합니다. APNs 키는 유료 Apple 개발자 계정이 있어야 받을 수 있습니다.

## 개발 규칙

- **작업 흐름:** GitHub 이슈를 만들고 → `<type>/<이슈번호>-<설명>` 브랜치에서 작업하고 → `develop`으로 PR을 올립니다. 릴리스할 때는 `develop`을 `main`으로 합치고 태그(`vX.Y.Z`)를 답니다.
- **커밋 메시지:** `type(scope): 한국어 설명` 형식입니다. 예: `feat(date): 장소에 전화와 카카오맵 보기 추가`
- **비밀 값:** 키와 비밀번호(카카오 키, DB 주소, 사진 계정)는 커밋하지 않습니다. `server/.env`, `.env.production`, Render 환경 변수에만 둡니다.
- **화면:** [docs/DESIGN.md](./docs/DESIGN.md)를 따릅니다.

## 검사

```sh
npm run check   # 타입 검사
npm test        # 서버 테스트 (SQLite)
npm run test:ui # 화면 흐름 4개 (Maestro, 시뮬레이터가 켜져 있고 공간에 연결된 상태)
```

화면 테스트는 `.maestro/`에 있어요. 처음 한 번 `brew install openjdk@17`과 Maestro(https://get.maestro.mobile.dev)를 설치해요. 시뮬레이터가 여러 대 켜져 있으면 `maestro --device <UDID> test .maestro`로 하나를 골라요.

CI(GitHub Actions)는 PR과 `develop`, `main`에 올라온 변경마다 아래를 실행합니다.
- 타입 검사
- iOS 번들
- 서버 테스트(PostgreSQL 16 포함)
- 두 네트워크 실시간 코스 편집 검사
- 의존성 보안 검사
