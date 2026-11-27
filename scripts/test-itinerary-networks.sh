#!/usr/bin/env bash
# Run after the server build on a Linux CI runner with iproute2, jq, curl and sudo.
set -euo pipefail
scratch=$(mktemp -d)
prefix="bh-$$"
server_ns="$prefix-server"
api="http://198.18.0.1:4318"
namespaces=()
cleanup() {
  for ns in "${namespaces[@]}"; do
    sudo ip netns pids "$ns" | xargs -r sudo kill 2>/dev/null || true
    sudo ip netns del "$ns"
  done
  rm -rf "$scratch"
}
trap cleanup EXIT
for ns in "$server_ns" "$prefix-a" "$prefix-b"; do
  sudo ip netns add "$ns"
  namespaces+=("$ns")
  sudo ip -n "$ns" link set lo up
done
sudo ip -n "$server_ns" addr add 198.18.0.1/32 dev lo
for side in a b; do
  subnet=1
  if [[ "$side" == b ]]; then subnet=2; fi
  ns="$prefix-$side"
  sudo ip -n "$server_ns" link add "gw-$side" type veth peer name client netns "$ns"
  sudo ip -n "$server_ns" addr add "10.214.$subnet.1/30" dev "gw-$side"
  sudo ip -n "$server_ns" link set "gw-$side" up
  sudo ip -n "$ns" addr add "10.214.$subnet.2/30" dev client
  sudo ip -n "$ns" link set client up
  sudo ip -n "$ns" route add 198.18.0.1/32 via "10.214.$subnet.1"
done

# Use a temporary SQLite database and bypass main.ts, which loads the developer's .env.
sudo ip netns exec "$server_ns" sudo -u "$(id -un)" env -i PATH="$PATH" \
  TWOCUT_DATA_DIR="$scratch" NODE_ENV=production "$(command -v node)" --input-type=module \
  -e 'import {createApi} from "./server/dist/bootstrap.js"; const app = await createApi(); app.enableShutdownHooks(); await app.listen(4318,"198.18.0.1");' &
server_pid=$!
http() {
  local side=$1
  shift
  sudo ip netns exec "$prefix-$side" curl --noproxy '*' -sS --max-time 4 "$@"
}
for _ in {1..60}; do
  if http a --fail "$api/health" >/dev/null 2>&1; then break; fi
  kill -0 "$server_pid"
  sleep 0.15
done
for side in a b; do
  address=$(http "$side" --fail -o /dev/null -w '%{local_ip}' "$api/health")
  [[ "$side:$address" == a:10.214.1.2 || "$side:$address" == b:10.214.2.2 ]]
done

declare -A token
call() {
  local side=$1 method=$2 path=$3
  shift 3
  local args=(--fail-with-body -X "$method")
  if [[ -n "${token[$side]:-}" ]]; then args+=(-H "Authorization: Bearer ${token[$side]}"); fi
  if [[ $# -gt 0 ]]; then args+=(--json "$1"); fi
  http "$side" "${args[@]}" "$api$path"
}
token[a]=$(call a POST /rooms '{"name":"Network A","since":"2025-01-01"}' | jq -er .token)
state=$(call a GET /state)
day=$(jq -er .today <<<"$state")
me_a=$(jq -er .me <<<"$state")
token[b]=$(call b POST /join "$(jq -c '{name:"Network B",invite}' <<<"$state")" | jq -er .token)
me_b=$(call b GET /state | jq -er .me)
id=$(call a GET /itineraries/draft | jq -er .id)
[[ "$(call b GET /itineraries/draft | jq -er .id)" == "$id" ]]
path="/itineraries/$id"

open_stream() {
  local side=$1
  : > "$scratch/$side.sse"
  sudo ip netns exec "$prefix-$side" curl --noproxy '*' --fail --silent --no-buffer \
    --max-time 45 -H "Authorization: Bearer ${token[$side]}" -H 'Accept: text/event-stream' \
    "$api$path/events" > "$scratch/$side.sse" &
}
both_present() {
  grep -F "$me_a" "$scratch/$1.sse" | grep -F "$me_b" >/dev/null
}
sync_count() {
  awk '/^event: sync$/ {n++} END {print n+0}' "$scratch/$1.sse"
}
until_ready() {
  local deadline=$((SECONDS + 5))
  until "$@"; do
    if (( SECONDS >= deadline )); then echo "Timed out waiting for $*" >&2; return 1; fi
    sleep .02
  done
}
open_stream a
open_stream b
until_ready both_present a
until_ready both_present b
echo 'Both clients see both members on separate subnets.'

course() {
  jq -nc --arg id "$id" --arg day "$day" --arg title "$1" --argjson revision "$2" \
    '{draft:$id,request:"network-qa",day:$day,title:$title,revision:$revision,area:"",stops:[{place:"공원",time:"",note:""}]}'
}
received_sync() { (( $(sync_count "$1") > $2 )); }
read_course() {
  call "$1" GET "$path" | jq -e --arg title "$2" --argjson rev "$3" \
    '.course.title == $title and .course.revision == $rev' >/dev/null
}
save_and_check() {
  local writer=$1 reader=$2 method=$3 endpoint=$4 title=$5 revision=$6 saved_revision=$7 count start elapsed body
  body=$(course "$title" "$revision")
  count=$(sync_count "$reader")
  start=$(date +%s%3N)
  call "$writer" "$method" "$endpoint" "$body" >/dev/null
  until_ready received_sync "$reader" "$count"
  read_course "$reader" "$title" "$saved_revision"
  elapsed=$(( $(date +%s%3N) - start ))
  echo "$writer → $reader: saved course read back in ${elapsed} ms."
  (( elapsed < 1000 ))
}
save_and_check a b POST /itineraries '저녁 산책' 0 0
save_and_check b a PUT "$path" '함께 가는 카페' 0 1
status=$(http a -o /dev/null -w '%{http_code}' -X PUT -H "Authorization: Bearer ${token[a]}" \
  --json "$(course '오래된 수정' 0)" "$api$path")
[[ "$status" == 409 ]]
read_course a '함께 가는 카페' 1
echo 'Stale edit rejected with HTTP 409. The other edit is intact.'

# Terminate only B's persistent curl inside its namespace, then wait for A's presence update.
sudo ip netns pids "$prefix-b" | xargs -r sudo kill
only_a_present() {
  local last
  last=$(awk '/^event: presence$/ {getline; result=$0} END{print result}' "$scratch/a.sse")
  [[ "$last" == *"$me_a"* && "$last" != *"$me_b"* ]]
}
until_ready only_a_present
call a PUT "$path" "$(course '재접속 후 산책' 1)" >/dev/null
open_stream b
until_ready received_sync b 0
read_course b '재접속 후 산책' 2
until_ready both_present b
echo 'Reconnected client recovered the latest revision and presence.'
