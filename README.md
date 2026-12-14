<p align="center">
  <img src="./assets/bunny-piggy-letter.png" width="160" alt="편지 봉투 속 토끼와 돼지" />
</p>

<h1 align="center">BeHappy</h1>

<p align="center">
  두 사람만 쓰는 커플 앱.<br />
  사진, 편지, 데이트 코스, 하루 질문을 둘이 함께 쌓아 갑니다.
</p>

<p align="center">
  <a href="https://github.com/wnstjd6/BeHappy/releases/tag/v0.10.0">v0.10.0</a> ·
  iPhone · iPad · Android ·
  Expo(React Native) + NestJS
</p>

---

앱 아이콘 아래 이름은 BeHappy이고, 홈에 보이는 이름은 커플이 정합니다. 편지와 사진은 폰에서 암호화한 뒤 보내기 때문에 서버도 내용을 읽을 수 없습니다.

| 문서 | 내용 |
| --- | --- |
| [docs/DESIGN.md](./docs/DESIGN.md) | 화면 규칙 |
| [docs/배포-운영-보안.md](./docs/배포-운영-보안.md) | 운영 서버, 비밀 값, 보안 점검 |
| [docs/DB-변경과-백업.md](./docs/DB-변경과-백업.md) | DB 자동 적용, 백업과 복원 연습 |
| [docs/데이터베이스.md](./docs/데이터베이스.md) | 테이블 구조 |
| [docs/앞으로-할-일.md](./docs/앞으로-할-일.md) | 남은 일과 결정해 둔 것 |
| [앱 아이디어](./앱%20아이디어.md) | 처음 아이디어 |

## 무엇을 하나요

### 오늘
- **홈 꾸미기:** 보여 줄 블록, 순서, 표지 색을 고르면 상대 홈에도 같이 바뀝니다. 생일에는 홈이 케이크로 꾸며집니다.
- **일상 공유:** 사진을 한 번에 8장까지 올리고 설명과 장소를 붙입니다. 홈에서는 두 사람 칸이 나란히 보이고, 사진이 없을 때는 예시가 보입니다.
- **하루 마무리:** 안 읽은 편지가 오면 봉투가 뜹니다.
- **보고 싶어:** 하트를 연속으로 보냅니다. 상대가 잠잠하면 30초 뒤 알림이 한 번 갑니다.
- **오늘은 이렇게 위로해 줘:** 오늘 받고 싶은 위로 방식을 고르고, 상대 홈에 그날 챙길 문구가 뜹니다.
- **1년 전 오늘, 오늘의 질문:** 질문은 둘 다 답해야 서로의 답이 열립니다.

### 데이트
- **오늘 볼래?:** 지역별 코스 추천. "내 주변"과 "둘의 중간"은 카카오 장소 검색으로 실제 가게를 찾습니다. 상대의 정확한 위치는 보내지 않고, 위치는 1시간 뒤 사라집니다.
- **함께 짜는 코스:** 둘이 같은 코스를 동시에 고칩니다(SSE 실시간). 시간은 휠로 고르고, 장소마다 카카오맵과 전화 버튼이 있습니다.
- **우리 데이트 지도:** 카카오 지역 검색으로 전국 어디든 핀을 찍습니다.
  - **채운 정도:** 시·군·구 229곳 중 몇 곳을 채웠는지 %로 보여 줍니다.
  - **시·도 17칸:** 많이 간 곳일수록 진한 초록으로 칠합니다. 칸을 누르면 그 지역에서 다녀온 시·군·구와 데이트만 모입니다.
  - **기록 목록:** 월별로 접혀 있고, 장소나 동네로 검색합니다.
- **오늘 뭐 먹을까요?, 대화주제, 밸런스 게임, 퀴즈, 맛집 기록장, 버킷리스트**

### 기록
- **달력:** 날짜별 사진, 데이트, 편지, 질문 답을 다시 봅니다.
- **기념일:** 우리 날, 생일, 직접 넣은 날 탭이 있습니다. 처음 만난 날부터 10일, 50일, 100일 단위로 세고, 겹치는 날은 하나로 묶습니다.
- **우리 사전, 돌아보기**

### 편지함
- **편지 종류:**
  - 바로 읽는 편지
  - 정한 날에 열리는 편지
  - **그곳에 가면:** 그 장소 100m 안에서 열립니다.
  - **힘든 날에:** 받는 사람이 직접 꺼내 봅니다.
  - 열리기 전에는 서버가 본문을 내려주지 않습니다.
- **손글씨:** 펜, 지우개, 편지지 템플릿을 고르고 8장까지 씁니다. 받는 사람은 쓴 순서와 속도 그대로 다시 봅니다.
- **스티커 답장:** 받은 편지에 "덕분에 웃었어" 같은 스티커나 우리 사전 표현을 붙입니다.
- **그 밖에:** 답장 봉투, 사진 첨부, 임시저장, 편지갈피

### 나와 상대
- **생일과 혈액형:** Rh까지 넣을 수 있습니다. 생일은 기념일에 매년 뜨고, 일주일 전에 상대에게 알려 줍니다.
- **좋아하는 것 메모:** 먹는 것, 갖고 싶은 것, 가고 싶은 곳, 취향, 싫어하는 것으로 나눠 적습니다. 나만 보고, 내 메모 열쇠로 암호화합니다.
- **생리 주기 (원하는 사람만):** 최근 기록으로 다음 시작일을 범위로 예측합니다. 기록은 폰에서 암호화하고, 공유를 켜면 상대에게는 예상 범위만 보입니다. 의료 판단이 아닌 참고용입니다.

## 보안

- **기기 암호화:** 편지(제목, 본문, 손글씨)와 사진(원본, 설명, 장소)은 폰에서 AES-256-GCM으로 잠근 뒤 보냅니다(iOS CryptoKit, Android JCA). 서버에는 열쇠 확인용 SHA-256 값만 남습니다.
- **열쇠 두 개:**
  - **둘만의 열쇠:** 편지, 사진, 생리 주기를 엽니다. 한 사람이 만들고 상대가 QR로 찍어 연결합니다.
  - **내 메모 열쇠:** 좋아하는 것 메모를 엽니다. 나만 갖는 열쇠입니다.
- **열쇠 사본:** 폰과 사본을 모두 잃으면 아무도 열 수 없습니다. 복구 코드와 두 열쇠는 암호 관리자에 따로 보관하세요.
- **서버 권한:** 서버는 전용 DB 역할과 사진 전용 계정만 씁니다. 모든 테이블에 RLS가 켜져 있고, 사진 버킷은 비공개입니다.
- **알림:** 푸시 알림에는 편지와 사진 내용을 넣지 않습니다.
- **공간 개설 코드:** 운영 서버에서 새 공간은 `BEHAPPY_SETUP_CODE`가 있어야 만들 수 있습니다. 상대는 초대 코드로, 폰을 바꿀 때는 복구 코드로 들어옵니다.

## 구조

```
앱 (Expo Router)  ──HTTPS──▶  NestJS API  ──▶  SQLite (로컬 개발)
  app/  화면                   server/          PostgreSQL + Storage (Supabase, 운영)
  src/  부품·데이터·암호화                       카카오 로컬 API (장소, 지역 검색)
  modules/  네이티브 모듈                        Expo 푸시, EAS Update (OTA)
```

| 경로 | 내용 |
| --- | --- |
| `app/(tabs)/` | 다섯 탭: 오늘(`index`), 데이트(`date`), 기록(`calendar`), 편지함(`letters`), 설정(`settings`) |
| `app/` | 탭 밖 화면: 코스 짜기, 데이트 지도, 기념일, 좋아하는 것, 생리 주기, 사전, 퀴즈 등 |
| `src/` | 화면 부품, 서버 연결(`data.tsx`), 기기 암호화(`private-content.ts`), 주기 예측(`cycle.ts`), 지역 분류(`provinces.ts`) |
| `modules/` | 네이티브 모듈: 암호화와 Face ID(`behappy-privacy`), 앱 아이콘 바꾸기(`behappy-icons`) |
| `server/service.mjs` | 모든 API 규칙(`createService`의 `handle`) |
| `server/store-*.mjs` | 저장소. `DATABASE_URL`이 있으면 PostgreSQL, 없으면 SQLite |
| `server/postgres-schema.sql`, `runtime-access.sql` | 운영 DB 구조와 권한. 여러 번 실행해도 안전합니다 |
| `scripts/` | 시뮬레이터 실행, OTA, 백업과 복원 연습, Cloudflare Tunnel |
| `.maestro/` | 화면 자동 테스트 |

**기술 스택**
- **앱:** Expo SDK 57, React Native 0.86(New Architecture), Expo Router, react-native-maps, expo-camera, expo-secure-store, expo-updates
- **서버:** Node.js 24, NestJS 11, node:sqlite, postgres, sharp

## 로컬에서 실행

Node.js 24 이상과 Xcode가 필요합니다.

```sh
npm ci
npm ci --prefix server
npm run simulator
```

`npm run simulator` 하나로 아래가 모두 켜집니다.
- **API(4318):** 개발 모드로 켜지고, 데이터는 `.data/twocut.sqlite`에 저장됩니다.
- **Metro(8431)**
- **iPhone 시뮬레이터:** 필요하면 앱을 빌드해서 설치합니다.

VS Code에서는 **F5**로 같은 일을 합니다.

| 하고 싶은 것 | 방법 |
| --- | --- |
| API만 자동 재시작 | `npm run start:dev` |
| iOS 다시 빌드 | `npm run ios` |
| Android | `EXPO_PUBLIC_API_URL=http://10.0.2.2:4318 npm run android` |
| 카카오 검색 쓰기 | `server/.env`에 `KAKAO_REST_KEY` (git에 올리지 않음) |
| "내 주변" 시험 | 시뮬레이터 Features → Location → Custom Location → `37.5113, 127.0980` |
| 상대 화면 보기 | 개발 모드에서 설정 탭 아래 "개발용" 카드 (운영 서버에서는 막힘) |

## 운영

운영 서버는 Render 무료 웹 서비스(`main` 브랜치)이고, 데이터는 Supabase(서울)에 있습니다. 맥북을 꺼도 두 폰이 각자의 네트워크에서 씁니다. 처음 설정 순서는 [docs/배포-운영-보안.md](./docs/배포-운영-보안.md)에 있습니다.

**main에 합치면 자동으로 일어나는 일**
1. **DB 적용:** GitHub Actions가 `server/migrate.mjs`로 운영 DB에 구조 변경을 먼저 적용합니다.
2. **서버 배포:** Render는 CI가 통과한 뒤에 배포합니다(`autoDeployTrigger: checksPass`).

**백업:** `scripts/backup.sh`로 운영 DB를 받아 두고, `scripts/restore-drill.sh`로 되살리기 연습을 합니다. 자세한 건 [docs/DB-변경과-백업.md](./docs/DB-변경과-백업.md)에 있습니다.

무료 Render 서버는 15분 동안 요청이 없으면 잠들고, 처음 요청에서 깨어나는 데 30초~1분이 걸립니다.

## 폰에 설치와 업데이트

**처음 설치 (Release 빌드)**

```sh
npx expo run:ios --device --configuration Release
```

- `.env.production`의 운영 주소(`EXPO_PUBLIC_API_URL`)로 빌드됩니다.
- **무료 Apple 계정이면:**
  - 7일 뒤 만료되니 다시 설치해야 합니다. 앱 데이터와 열쇠는 남습니다.
  - 원격 푸시는 쓸 수 없으니 `ios/BeHappy/BeHappy.entitlements`에서 `aps-environment`를 빼고 빌드합니다.
  - 유료 계정과 TestFlight를 쓰면 두 제한이 모두 없어집니다.

**업데이트 (OTA)**

화면, 문구, 계산처럼 JavaScript만 바뀐 수정은 다시 설치하지 않고 보냅니다.

```sh
git switch main && git pull
npm run ota -- "기념일 문구 수정"
```

- **받는 방식:** 폰은 앱을 열 때 뒤에서 받고, 홈 화면에서 "새 버전이 준비됐어요"라고 묻습니다. "나중에"를 누르면 다음에 새로 켤 때 적용됩니다.
- **안 가는 경우:** 네이티브 기능이 바뀐 버전에는 가지 않습니다(`runtimeVersion: fingerprint`). 이때는 새로 빌드해서 설치합니다.
- **보내기 전 확인:** 스크립트는 main 브랜치, 커밋 안 된 변경 없음, https 운영 주소를 확인한 뒤에만 보냅니다.

## 개발 규칙

- **작업 흐름:** 이슈 → `<type>/<이슈번호>-<설명>` 브랜치 → `develop`으로 PR. 릴리스는 `develop`을 `main`으로 합치고 `vX.Y.Z` 태그를 답니다.
- **커밋:** `type(scope): 한국어 설명`. 예: `feat(date): 장소에 전화와 카카오맵 보기 추가`
- **비밀 값:** 키와 비밀번호는 커밋하지 않습니다. `server/.env`, `.env.production`, Render 환경 변수, GitHub Secrets에만 둡니다.
- **두 AI가 함께 작업할 때:** 한 번에 하나만 일하고, 넘기기 전에 커밋과 PR까지 올립니다. 동시에 해야 하면 `git worktree`로 폴더를 나눕니다.

## 검사

```sh
npm run check   # 타입 검사
npm test        # 서버 테스트 (SQLite)
npm run test:ui # 화면 흐름 (Maestro, 시뮬레이터가 켜져 있고 공간에 연결된 상태)
```

- **Maestro:** 처음 한 번 `brew install openjdk@17`과 Maestro(https://get.maestro.mobile.dev)를 설치합니다.
- **CI:** GitHub Actions가 PR과 `develop`, `main`마다 아래를 실행합니다.
  - 타입 검사, iOS 번들
  - 서버 테스트(PostgreSQL 16 포함), DB 구조 두 번 적용
  - 두 네트워크 실시간 코스 편집 검사
  - 의존성 보안 검사
