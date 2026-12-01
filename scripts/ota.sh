#!/usr/bin/env bash
# 앱을 다시 설치하지 않고 화면·문구 같은 JS 변경을 두 폰에 보낸다(EAS Update).
# 네이티브 기능이 바뀐 빌드에는 가지 않는다(runtimeVersion: fingerprint).
# 사용: npm run ota -- "무엇을 고쳤는지 한 줄"
set -euo pipefail
cd "$(dirname "$0")/.."
message="${1:?무엇을 고쳤는지 한 줄을 적어 주세요. 예: npm run ota -- \"기념일 문구 수정\"}"
[[ "$(git branch --show-current)" == "main" ]] || { echo "main 브랜치에서만 보낼 수 있어요." >&2; exit 1; }
[[ -z "$(git status --porcelain --untracked-files=no)" ]] || { echo "커밋 안 된 변경이 있어요." >&2; exit 1; }
set -a; . ./.env.production; set +a
# A bundle pointing at the Mac's local server would cut every phone off.
[[ "${EXPO_PUBLIC_API_URL:-}" == https://* ]] || { echo ".env.production의 EXPO_PUBLIC_API_URL이 https 주소가 아니에요." >&2; exit 1; }
npx eas-cli@latest update --channel production --environment production --message "$message" --non-interactive
