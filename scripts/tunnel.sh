#!/usr/bin/env bash
set -euo pipefail

config="${BEHAPPY_TUNNEL_CONFIG:-$HOME/.cloudflared/behappy.yml}"
if ! command -v cloudflared >/dev/null; then
  echo "cloudflared가 필요해요. README의 Cloudflare Tunnel 설정을 확인해 주세요." >&2
  exit 1
fi
if [[ ! -r "$config" ]]; then
  echo "터널 설정을 읽을 수 없어요: $config" >&2
  exit 1
fi

health=$(curl --noproxy '*' -fsSi --max-time 3 http://127.0.0.1:4318/health | tr -d '\r') || {
  echo "먼저 BeHappy 운영 API를 127.0.0.1:4318에서 실행해 주세요." >&2
  exit 1
}
if [[ "$health" != *$'\n\nbehappy-api' ]] || ! grep -iqx 'X-BeHappy-Mode: public' <<< "$health"; then
  echo "4318의 API를 확인해 주세요. 터널에는 개발 모드가 꺼진 BeHappy API가 필요해요." >&2
  exit 1
fi

cloudflared tunnel --config "$config" ingress validate
exec cloudflared tunnel --config "$config" run behappy
