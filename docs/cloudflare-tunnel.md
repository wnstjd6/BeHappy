# Cloudflare Tunnel로 맥북 서버를 밖에서 쓰기

운영은 Render를 쓰고, 이 방법은 맥북 서버를 그대로 밖에 열고 싶을 때만 씁니다.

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
