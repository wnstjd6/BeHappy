# BeHappy

React Native와 Expo로 만든 커플 앱입니다. 두 기기가 같은 서버에 연결하면 사진, 데이트, 캘린더, 편지와 하루 질문을 공유합니다. 앱 아이콘 아래 설치 이름은 BeHappy이고, 홈에 표시되는 이름은 커플이 정합니다. [앱 아이디어](./앱%20아이디어.md)

## iPhone 시뮬레이터에서 실행

Node.js 24 이상과 Xcode가 필요합니다. iOS 26 이상에서 시스템 Liquid Glass 탭 바를 확인할 수 있습니다. 처음에는 프로젝트 폴더에서 의존성을 설치합니다.

```sh
npm ci
npm ci --prefix server
```

VS Code에서 이 폴더를 열고 **F5**를 누르면 **BeHappy · iPhone 18 Pro** 구성이 NestJS API(4318)와 Expo Metro(8431)를 준비하고 iPhone 18 Pro에서 앱을 엽니다. 이미 실행 중인 BeHappy 서버는 재사용합니다. 처음 실행하거나 개발 빌드가 필요하면 앱을 빌드해 설치합니다. 앱을 사용하는 동안 실행 터미널을 열어 두세요. VS Code 터미널에서도 같은 명령을 실행할 수 있습니다.

```sh
npm run simulator
```

F5는 실행 중인 API와 현재 프로젝트의 빌드가 일치하는지도 확인합니다. 이 프로젝트의 로컬 SQLite를 사용하는 이전 API가 4318에 있으면 새 버전으로 교체한 뒤 시뮬레이터를 엽니다.

백엔드 코드 변경 시 자동 재시작이 필요하면 아래 명령을 먼저 실행한 뒤 F5를 누르세요. 사진과 편지는 같은 SQLite 파일에 보관됩니다.

```sh
npm run start:dev
```

터미널에서 Metro만 실행하려면 `npm start`, 설치형 iOS 앱을 다시 빌드하려면 `npm run ios`를 사용합니다. iPhone 18 Pro를 지정해 다시 빌드하는 명령은 다음과 같습니다.

```sh
npx expo run:ios --device "iPhone 18 Pro" --port 8431
```

Android 에뮬레이터에서는 아래 명령을 사용합니다.

```sh
EXPO_PUBLIC_API_URL=http://10.0.2.2:4318 npm run android
```

## 같은 Wi-Fi에서 두 기기 연결

개발용 API 서버가 같은 Wi-Fi에서 요청을 받을 수 있도록 실행합니다.

```sh
HOST=0.0.0.0 npm run server
```

아래 주소의 IP를 Mac의 Wi-Fi 주소로 바꿉니다. 같은 SDK 버전을 지원하는 Expo Go에서 QR 코드를 열거나, 기기에 설치한 개발 빌드에서 같은 Metro 서버를 엽니다. 실제 iPhone에서 카메라 촬영도 확인할 수 있습니다.

```sh
EXPO_PUBLIC_API_URL=http://192.168.0.10:4318 npx expo start --lan
```

첫 기기에서 이름과 시작일을 정해 공간을 만들고, 홈의 초대 코드를 두 번째 기기에 입력합니다. 연결하면 초대 코드는 만료됩니다. 앱은 다시 열거나 화면에 돌아올 때와 약 5초 간격으로 서버의 변경 사항을 받습니다. 데이터를 보관하는 기본 경로는 서버 프로젝트의 `.data/twocut.sqlite`입니다.

## 맥북 없이 두 사람이 쓰기

현재 배포의 환경 변수 5개, 두 아이폰 연결 순서, 백업 방법과 보안 점검 결과는 [BeHappy 배포 후 사용법과 보안 점검](./docs/배포-운영-보안.md)에 정리했습니다.

NestJS는 Render 무료 웹 서비스에서 실행하고 기록은 Supabase PostgreSQL의 전용 스키마, 사진 원본은 비공개 `behappy-photos` 버킷에 보관합니다. 사용자 앱은 HTTPS NestJS API로 연결합니다. Render에는 BeHappy 전용 DB 계정과 사진 저장소 전용 계정의 자격 증명을 설정합니다.

1. 무료 Supabase 프로젝트의 SQL Editor에서 [BeHappy 스키마](./server/postgres-schema.sql)를 `BEGIN;`과 `COMMIT;`으로 감싸 실행합니다. 이 SQL은 모든 BeHappy 테이블에서 RLS를 켭니다. Storage에서 `behappy-photos` 버킷을 만들고 Public 옵션을 끕니다.
2. 기존 데이터를 옮길 때는 `node server/manage-cloud.mjs dry-run`으로 로컬 개수를 먼저 확인합니다. 원본 서버 쓰기를 중지하고 백업을 확보한 뒤 로컬 마이그레이션 프로세스에만 관리자용 `DATABASE_URL`, `SUPABASE_URL`, `SUPABASE_SECRET_KEY`를 설정하고 빈 대상에 `node server/manage-cloud.mjs import`를 실행합니다. 두 명령의 마지막 인자로 SQLite 파일 경로를 지정할 수 있습니다. 기존 회원 ID와 토큰 해시는 보존됩니다.
3. Supabase Authentication에서 이메일 `storage-bot@behappy.invalid`로 확인 완료된 서버 전용 사용자를 만들고 [운영 권한 SQL](./server/runtime-access.sql)을 실행합니다. DB 관리자 화면에서 `behappy_runtime`에 별도로 생성한 비밀번호를 설정합니다. Render에서 이 저장소의 `render.yaml`을 Blueprint로 엽니다. `DATABASE_URL`에는 이 운영 역할의 Session pooler 연결 URI(사용자명 `behappy_runtime.<프로젝트 ID>`)를 사용합니다. `SUPABASE_URL`과 `SUPABASE_PUBLISHABLE_KEY`, 서버 전용 사용자의 `BEHAPPY_STORAGE_EMAIL`과 `BEHAPPY_STORAGE_PASSWORD`를 환경 변수에 입력합니다. 카카오 장소 검색을 사용하려면 기존 `KAKAO_REST_KEY`도 서버에 설정합니다. Health 경로는 `/health`입니다. 발급된 HTTPS 주소를 배포 앱의 `EXPO_PUBLIC_API_URL`로 지정하고 Release로 다시 빌드합니다. 처음에는 Render가 제공하는 HTTPS 주소를 사용할 수 있습니다. 15분간 접속이 없으면 무료 서버가 잠들고 다음 연결에서 깨어나는 데 약 1분이 걸릴 수 있습니다. [Render 무료 서비스 동작](https://render.com/docs/free)
4. 새 공간은 첫 기기에서 Render가 생성한 `BEHAPPY_SETUP_CODE`를 입력해 만듭니다. 두 번째 기기는 기존 일회용 초대 코드를 사용합니다. 설정의 **내 복구 코드 발급**으로 각자 코드를 받아 보관합니다.
5. 한국 시간 아침 예약 푸시는 Supabase에서 pg_cron과 pg_net을 켜고, Vault에 `behappy_api_url`과 Render의 `BEHAPPY_CRON_SECRET` 값인 `behappy_cron_secret`을 저장한 뒤 [예약 SQL](./server/reminders-cron.sql)을 실행합니다. 예약 실행이 잠든 API를 깨우고 발송 대기열을 확인합니다. Expo 프로젝트와 기기별 푸시 자격 증명은 아래 푸시 알림 절을 따릅니다. 설정의 **내 밤편지 시간**은 기기 자체에 요일별로 예약됩니다.

같은 코스를 연 두 기기에서 저장·충돌·보는 중 표시를 검증하고, 네트워크를 끊었다 다시 연결해 최신 코스를 확인합니다. 배포는 한 개의 NestJS 인스턴스를 기준으로 합니다. 재시작 뒤 기존 사진과 편지를 열고, 기기를 잠근 뒤 상대가 남긴 사진 알림도 확인합니다.

## 두 기기의 편지·사진 암호화

배포 앱에서 첫 사람이 설정의 **둘만의 암호화 열쇠 → 우리 열쇠 만들기**를 누릅니다. 상대는 같은 커플 공간에서 44자리 열쇠를 직접 입력합니다. 열쇠는 두 사람이 직접 만나 전달하거나 이미 신뢰하는 종단간 암호화 경로로 전달합니다. 각 기기의 보안 저장소에 보관하며 서버에는 SHA-256 확인값만 등록합니다. 새 휴대폰에서는 기존 기기 설정에 표시되는 열쇠 또는 별도 암호 관리자에 보관한 사본이 필요합니다. 두 기기와 사본을 모두 잃으면 해당 콘텐츠를 복구할 수 없습니다. 일반 로그인 복구 코드는 별개입니다.

연결한 뒤 보내는 편지의 제목·본문·미리보기·손글씨, 새 편지갈피 문장과 사진 원본·설명·표시 장소는 iOS CryptoKit 또는 Android JCA의 AES-256-GCM으로 암호화합니다. 각 필드에 새로운 96비트 nonce를 사용하고 방·필드·기록 식별자를 인증합니다. 예약 날짜·열기 조건 및 위치 확인 좌표, 작성자·시각, 데이트 코스·질문 답변은 서버가 처리합니다. 예약 공개는 서버의 접근 검사에 의존합니다. 이전 버전의 평문 기록과 기존 백업은 자동 변환되지 않습니다. Render 배포에서 평문 편지·사진 전송은 거절됩니다. 네이티브 기능이 추가되었으므로 두 기기 모두 새로 빌드한 앱을 설치합니다.

## Cloudflare Tunnel로 밖에서 연결

Cloudflare에서 DNS를 관리하는 도메인이 있으면 고정 주소를 연결할 수 있습니다. 아래의 `api.example.com`은 보유한 도메인의 호스트명으로 바꾸세요. 처음 한 번 맥북에서 실행합니다. [Cloudflare 설정 안내](https://developers.cloudflare.com/tunnel/features/locally-managed-tunnels/create-local-tunnel/)

```sh
brew install cloudflared
cloudflared tunnel login
cloudflared tunnel create behappy
cloudflared tunnel route dns behappy api.example.com
```

`~/.cloudflared/behappy.yml`에 다음을 저장합니다. UUID와 자격 증명 파일의 절대 경로는 `create`가 출력한 값으로 바꿉니다.

```yaml
tunnel: <UUID>
credentials-file: /Users/jun/.cloudflared/<UUID>.json
ingress:
  - hostname: api.example.com
    path: '(?i)^/dev(/|$)'
    service: http_status:404
  - hostname: api.example.com
    service: http://127.0.0.1:4318
  - service: http_status:404
```

4318에서 개발용 API를 실행 중이라면 해당 터미널에서 종료합니다. 아래 두 명령은 각각 별도 터미널에서 실행합니다. 밖에서 쓰는 동안 맥북을 켜 두고 잠자기 모드를 해제해 주세요.

```sh
NODE_ENV=production BEHAPPY_DEV=0 HOST=127.0.0.1 PORT=4318 npm run server
npm run tunnel
```

휴대폰의 Wi-Fi를 끄고 Safari에서 `https://api.example.com/health`를 열면 `behappy-api`가 표시됩니다. 두 사람용 공간은 처음 한 번 로컬 연결에서 만듭니다. 공개 주소에서는 일회용 초대 코드로 참여할 수 있고, 사진·편지·코스 등 개인 데이터는 멤버의 Bearer 토큰이 필요합니다. 개발자 계정 전환은 공개 주소에서 차단됩니다. JSON 요청 한도는 12 MiB입니다.

**배포용 앱 주소**는 프로젝트 루트의 `.env.production`에 지정한 뒤 Release 앱을 다시 빌드해 설치합니다. 시뮬레이터의 `npm run simulator`는 로컬 4318을 사용합니다. [Expo 환경 변수](https://docs.expo.dev/guides/environment-variables/)

```dotenv
EXPO_PUBLIC_API_URL=https://api.example.com
```

```sh
npx expo run:ios --device --configuration Release
```

## 사용 흐름

오늘 탭의 **홈 꾸미기**에서 커플이 사용할 블록, 배치 순서, 표지 색을 고릅니다. 공간 생성 시에도 미리 고를 수 있고, 변경하면 상대의 홈에 함께 반영됩니다. 맛집 기록장에서는 데이트별 평가를 모아 보고, 버킷리스트에서는 두 사람이 하고 싶은 일을 추가하고 완료 표시할 수 있습니다.

- **오늘**에서 카메라 또는 앨범으로 사진을 올리면 공간의 시간대에 맞춰 오늘 날짜로 기록됩니다. ‘일상 공유’에서 한 번에 최대 8장씩 하루에 여러 번 올릴 수 있습니다. 사진마다 설명·장소를 적을 수 있고, 두 사람의 사진이 최신순으로 보입니다.
- **데이트**에서는 저장한 장소를 우선으로 코스 아이디어를 조합합니다. 장소가 없으면 기본 활동을 제시합니다. 장소명을 수정해 실제 방문 기록과 각자의 평가를 남길 수 있습니다.
- **식사 추천**에서는 오늘 안 당기는 맛, 재료, 음식 종류를 적으면 메뉴 후보가 바로 바뀝니다. 내 선택을 공유하면 커플 공간의 오늘 날짜 동안 상대의 추천에도 반영됩니다.
- **대화주제 추천**에서는 한 대의 휴대폰으로 두 사람이 번갈아 선택합니다. 두 번째 선택 뒤에 서로의 답과 그 주제의 꼬리 질문이 열립니다.
- **우리 사전**에는 둘만의 유행어와 별명을 담습니다. 표현과 뜻을 필수로 적고 유래와 예문을 덧붙일 수 있습니다. 두 사람 모두 검색·수정·삭제할 수 있습니다. 오늘 탭의 블록이나 기록 탭의 ‘우리 사전’으로 엽니다.
- **기록**에서는 월을 넘겨 날짜별 사진, 데이트, 편지, 질문과 답변을 다시 볼 수 있습니다.
- **편지함**에서는 바로 읽을 편지와 지정한 날짜부터 공개할 편지를 쓸 수 있습니다. 예약 편지 본문은 공개 전까지 수신자에게 전달되지 않습니다.
- **앱 아이콘 변경**에서 갤러리 사진을 정사각형으로 골라 이 기기의 시작 화면과 오늘 탭에 표시할 수 있습니다. iPhone 홈 화면의 사진 바로가기는 단축어를 통해 추가하고, Android는 지원되는 홈 화면 앱에 사진 바로가기를 고정합니다. 설치 아이콘에는 연두 편지, 달빛, 두 컷 중 하나를 적용할 수 있습니다.
- **오늘의 질문**은 공간마다 하루에 하나씩 정해집니다. 각자 답하기 전까지는 상대방 답이 전달되지 않습니다. 40개 질문을 순환하며, 놓친 답은 캘린더에서 뒤늦게 남길 수 있습니다.

## 푸시 알림

상대가 사진을 올리거나 편지를 보내거나 오늘의 질문에 답하면 Expo 푸시로 알립니다. 알림을 누르면 해당 탭이 열립니다. 편지 알림에는 본문을 넣지 않습니다.

푸시 토큰은 EAS 프로젝트 ID가 있어야 발급됩니다. 처음 한 번 `npx eas init`으로 `app.json`에 프로젝트 ID를 넣고, `npx eas credentials`로 iOS APNs 키(Apple 개발자 계정 필요)와 Android FCM 키를 등록합니다. 배포 전에는 두 실기기에서 잠금 화면 수신과 알림을 눌렀을 때의 이동을 확인합니다.

## 개발용 계정 전환

`npm run simulator`로 띄운 API는 개발 모드(`BEHAPPY_DEV=1`)로 켜져요. 개발 빌드의 설정 탭 아래 **개발용** 카드에서 상대 화면으로 전환하고 다시 돌아올 수 있어요. 처음 전환할 때 상대 계정의 로그인 토큰을 새로 발급하므로, 상대가 실제 다른 기기에 연결돼 있었다면 그 기기는 다시 연결해야 해요. 운영 서버에서는 `BEHAPPY_DEV`를 켜지 않아요.

## 검증

```sh
npm run check
npm test
npx expo export --platform ios --platform android
```

하단 탭에는 Expo Router의 NativeTabs를 사용합니다. iOS의 시스템 탭 바가 선택 상태와 유리 효과를 렌더링합니다. [Expo Native Tabs](https://docs.expo.dev/router/advanced/native-tabs/)
