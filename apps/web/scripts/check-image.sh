#!/usr/bin/env bash
# Runs the image of the web app and checks what it serves.
# Usage: check-image.sh <image> <version> <dist-dir>
set -euo pipefail

image=$1 version=$2 dist=$3
headers=$(mktemp) body=$(mktemp)
problems=0

container=$(docker run --rm --detach --publish 127.0.0.1::8080 "$image")
trap 'docker stop --time 1 "$container" >/dev/null; rm -f "$headers" "$body"' EXIT
address="http://$(docker port "$container" 8080/tcp)"

problem() {
  echo "- $*"
  problems=$((problems + 1))
}

# Leaves the answer in $status, $headers and $body.
get() {
  status=$(curl --silent --max-time 5 --path-as-is --dump-header "$headers" --output "$body" --write-out '%{http_code}' "$address$1") || true
}

expect_status() {
  [ "$status" = "$2" ] || problem "$1 answers $status, not $2"
}

expect_header() {
  tr -d '\r' <"$headers" | grep -qi "^$2: .*$3" || problem "$1 has no header $2: $3"
}

expect_common_headers() {
  expect_header "$1" X-Robots-Tag noindex
  expect_header "$1" Strict-Transport-Security max-age=31536000
  expect_header "$1" X-Content-Type-Options nosniff
  expect_header "$1" Content-Security-Policy "frame-ancestors 'none'"
}

health=none
for _ in {1..30}; do
  health=$(docker inspect --format '{{if .State.Health}}{{.State.Health.Status}}{{else}}none{{end}}' "$container")
  [ "$health" = starting ] || break
  sleep 1
done
[ "$health" = healthy ] || problem "the health of the container is $health"
[ "$(docker exec "$container" id -u)" != 0 ] || problem "the server runs as root"

for path in / /history; do
  get "$path"
  expect_status "$path" 200
  expect_header "$path" Content-Type text/html
  expect_header "$path" Cache-Control no-cache
  expect_common_headers "$path"
  cmp --silent "$body" "$dist/index.html" || problem "$path is not index.html"
done

for path in /_expo/static/js/web/missing.js /assets/missing.png; do
  get "$path"
  expect_status "$path" 404
  expect_common_headers "$path"
done

files=0
while IFS= read -r file; do
  path=/${file#"$dist"/}
  get "$path"
  expect_status "$path" 200
  cmp --silent "$body" "$file" || problem "$path is not the file of the build"
  case $path in
    /_expo/static/* | /assets/*)
      expect_header "$path" Cache-Control max-age=31536000
      expect_header "$path" Cache-Control immutable
      expect_common_headers "$path"
      ;;
  esac
  files=$((files + 1))
done < <(find "$dist" -type f)
[ "$files" -gt 0 ] || problem "$dist has no files"

get /version.txt
expect_status /version.txt 200
expect_header /version.txt Cache-Control no-store
[ "$(cat "$body")" = "$version" ] || problem "/version.txt is not $version"

# Docker asks for the version every 5 seconds, and it would hide everything else.
log=$(docker logs "$container" 2>&1)
[[ $log == *"GET /history "* ]] || problem "the log does not have the requests"
[[ $log != *"/version.txt"* ]] || problem "the log has the health checks"

if [ "$problems" -gt 0 ]; then
  echo "$problems problems in $image"
  exit 1
fi
echo "$image serves $files files"
