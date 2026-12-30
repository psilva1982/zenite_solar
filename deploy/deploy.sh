#!/usr/bin/env bash
# Changes the version of Zênite that runs on this server.
#
#   deploy.sh deploy <commit> <fingerprint>   what GitHub Actions calls over SSH
#   deploy.sh rollback [commit]               by hand, the previous version when there is no commit
#
# The key of GitHub Actions always runs this file, and can only deploy. The log of the workflow is public:
# show only the messages of say, and send the output of docker to deploy.log.
set -uo pipefail

readonly FAILED=1 REFUSED=2 OUT_OF_DATE=3
readonly VERSIONS_TO_KEEP=3
readonly SERVICES=(zenite-db zenite-api zenite-web)

dir=$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)
images=${ZENITE_IMAGES:-ghcr.io/psilva1982}

say() {
  echo "$*" 2>/dev/null
  echo "$(date -u +%FT%TZ) $*" >>"$dir/deploy.log"
}

is_commit() {
  [[ $1 =~ ^[0-9a-f]{40}$ ]]
}

# compose <commit> <arguments of docker compose>
compose() {
  local version=$1
  shift
  ZENITE_VERSION=$version docker compose --project-directory "$dir" --file "$dir/compose.yaml" "$@" \
    </dev/null >>"$dir/deploy.log" 2>&1 9>&-
}

start() {
  compose "$1" up --detach --wait --wait-timeout 120 "${SERVICES[@]}"
}

# The commits that ran here, oldest first. The last one is running now.
releases() {
  cat "$dir/releases" 2>/dev/null
}

last_release_except() {
  releases | grep -vx "$1" | tail -n 1
}

remember() {
  {
    releases | grep -vx "$1" | tail -n $((VERSIONS_TO_KEEP - 1))
    echo "$1"
  } >"$dir/releases.new" && mv "$dir/releases.new" "$dir/releases"
}

remove_old_images() {
  local app image
  for app in zenite-api zenite-web; do
    while read -r image; do
      is_commit "${image##*:}" || continue
      releases | grep -qx "${image##*:}" && continue
      docker image rm "$image" </dev/null >>"$dir/deploy.log" 2>&1
    done < <(docker image ls --format '{{.Repository}}:{{.Tag}}' "$images/$app" 2>>"$dir/deploy.log" </dev/null | grep -F "$images/$app:")
  done
}

# Starts a version, or goes back to the one that was running.
switch_to() {
  local version=$1 fallback
  if start "$version"; then
    remember "$version"
    say "Version ${version:0:7} is running."
    return 0
  fi
  fallback=$(last_release_except "$version")
  if [ -z "$fallback" ]; then
    compose "$version" stop zenite-api zenite-web
    say "Version ${version:0:7} did not become healthy, and there is no previous version. See deploy.log on the server."
  elif start "$fallback"; then
    remember "$fallback"
    say "Version ${version:0:7} did not become healthy. The site is back to ${fallback:0:7}. See deploy.log on the server."
  else
    say "Version ${version:0:7} did not become healthy, and neither did ${fallback:0:7}. The site is down. See deploy.log on the server."
  fi
  return "$FAILED"
}

deploy() {
  local version=$1 fingerprint=$2
  if [ "$(cat "$dir/compose.yaml" "$dir/deploy.sh" | sha256sum | cut -d' ' -f1)" != "$fingerprint" ]; then
    say "The files on the server are not the ones of this version. Copy deploy/compose.yaml and deploy/deploy.sh to it, and run this again."
    return "$OUT_OF_DATE"
  fi
  if ! [ -f "$dir/.env" ]; then
    say "The server has no .env."
    return "$OUT_OF_DATE"
  fi
  say "Deploying ${version:0:7}."
  if ! compose "$version" pull --quiet zenite-api zenite-web; then
    say "Cannot download the images. Are they public? Nothing changed."
    return "$FAILED"
  fi
  if ! compose "$version" run --rm --no-TTY zenite-migrate; then
    say "The migration failed. The version that was running still is. See deploy.log on the server."
    return "$FAILED"
  fi
  switch_to "$version" || return
  remove_old_images
  return 0
}

rollback() {
  local version=${1:-}
  if [ -z "$version" ]; then
    version=$(last_release_except "$(releases | tail -n 1)")
  fi
  if [ -z "$version" ]; then
    say "There is no previous version."
    return "$FAILED"
  fi
  # No migration: an old version refuses a database that is newer than itself.
  switch_to "$version"
}

# Held until the script ends.
lock() {
  exec 9>"$dir/lock"
  flock --nonblock 9 && return
  say "Another deploy is running."
  return "$FAILED"
}

main() {
  # The deploy must finish, or go back, even when the connection drops.
  trap '' HUP PIPE

  local words
  if [ -n "${SSH_ORIGINAL_COMMAND+set}" ]; then
    read -ra words <<<"$SSH_ORIGINAL_COMMAND"
    if [ "${words[0]:-}" != deploy ]; then
      say "This key can only deploy."
      return "$REFUSED"
    fi
  else
    words=("$@")
  fi

  case "${words[0]:-} ${#words[@]}" in
    "deploy 3")
      if is_commit "${words[1]}" && [[ ${words[2]} =~ ^[0-9a-f]{64}$ ]]; then
        lock && deploy "${words[1]}" "${words[2]}"
        return
      fi
      ;;
    "rollback 1")
      lock && rollback
      return
      ;;
    "rollback 2")
      if is_commit "${words[1]}"; then
        lock && rollback "${words[1]}"
        return
      fi
      ;;
  esac
  say "Usage: deploy.sh deploy <commit> <fingerprint> | rollback [commit]"
  return "$REFUSED"
}

main "$@"
exit $?
