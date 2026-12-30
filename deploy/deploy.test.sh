#!/usr/bin/env bash
# Tests deploy.sh with a fake docker. Nothing here touches the real one.
set -uo pipefail

source_dir=$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)
root=$(mktemp -d)
trap 'rm -rf "$root"' EXIT
passed=0 failed=0

A=$(printf 'a%.0s' {1..40}) B=$(printf 'b%.0s' {1..40}) C=$(printf 'c%.0s' {1..40}) D=$(printf 'd%.0s' {1..40})
wrong_fingerprint=$(printf '0%.0s' {1..64})

# Writes down each call. FAIL_ON is a pattern of the calls that must fail.
mkdir "$root/bin"
cat >"$root/bin/docker" <<'FAKE'
#!/usr/bin/env bash
line="${ZENITE_VERSION:0:1} $*"
echo "$line" >>"$CALLS"
echo docker-noise
echo docker-noise >&2
if [ "$1 $2" = "image ls" ]; then
  for tag in a b c d; do printf "%s:$(printf "$tag%.0s" {1..40})\n" "${@: -1}"; done
fi
[[ -n ${FAIL_ON:-} && $line =~ $FAIL_ON ]] && exit 1
exit 0
FAKE
chmod +x "$root/bin/docker"

# A server with the given versions already deployed, oldest first.
new_server() {
  dir=$(mktemp -d -p "$root")
  cp "$source_dir/deploy.sh" "$dir/"
  echo "services: {}" >"$dir/compose.yaml"
  touch "$dir/.env"
  if [ $# -gt 0 ]; then printf '%s\n' "$@" >"$dir/releases"; fi
  fingerprint=$(cat "$dir/compose.yaml" "$dir/deploy.sh" | sha256sum | cut -d' ' -f1)
  export CALLS="$dir/calls"
  : >"$CALLS"
  unset FAIL_ON SSH_ORIGINAL_COMMAND
}

run() {
  output=$(PATH="$root/bin:$PATH" "$dir/deploy.sh" "$@" 2>&1)
  code=$?
}

# The calls of compose, without the options that come before the subcommand.
steps() {
  sed -nE 's/^(.) compose .*(pull|run|up|stop)( .*)?$/\1 \2/p' "$CALLS" | paste -sd,
}

releases() {
  cut -c1 "$dir/releases" 2>/dev/null | paste -sd,
}

expect() {
  [ "$2" = "$3" ] || problems+="    $1 is '$2', not '$3'"$'\n'
}

expect_output() {
  [[ $output == *"$1"* ]] || problems+="    the output does not say '$1': $output"$'\n'
}

check() {
  problems=""
  "$1"
  if [ -z "$problems" ]; then
    passed=$((passed + 1))
  else
    failed=$((failed + 1))
    printf 'FAIL %s\n%s' "$1" "$problems"
  fi
}

deploys_in_order() {
  new_server
  run deploy "$A" "$fingerprint"
  expect code "$code" 0
  expect steps "$(steps)" "a pull,a run,a up"
  expect releases "$(releases)" a
  grep -q 'run --rm.* zenite-migrate$' "$CALLS" || problems+="    does not run zenite-migrate"$'\n'
  grep -q 'up .*--wait .*zenite-db zenite-api zenite-web$' "$CALLS" || problems+="    does not wait for the services"$'\n'
}

stops_when_the_images_do_not_come() {
  new_server "$A"
  export FAIL_ON=' pull'
  run deploy "$B" "$fingerprint"
  expect code "$code" 1
  expect steps "$(steps)" "b pull"
  expect releases "$(releases)" a
  expect_output "Are they public?"
}

leaves_the_site_alone_when_the_migration_fails() {
  new_server "$A"
  export FAIL_ON=' run '
  run deploy "$B" "$fingerprint"
  expect code "$code" 1
  expect steps "$(steps)" "b pull,b run"
  expect releases "$(releases)" a
}

goes_back_when_the_new_version_is_not_healthy() {
  new_server "$A"
  export FAIL_ON='^b .* up '
  run deploy "$B" "$fingerprint"
  expect code "$code" 1
  expect steps "$(steps)" "b pull,b run,b up,a up"
  expect releases "$(releases)" a
  expect_output "back to aaaaaaa"
}

stops_the_first_version_when_it_is_not_healthy() {
  new_server
  export FAIL_ON=' up '
  run deploy "$A" "$fingerprint"
  expect code "$code" 1
  expect steps "$(steps)" "a pull,a run,a up,a stop"
  expect releases "$(releases)" ""
  grep -q 'stop zenite-api zenite-web$' "$CALLS" || problems+="    does not stop only the API and the web app"$'\n'
}

says_when_going_back_also_fails() {
  new_server "$A"
  export FAIL_ON=' up '
  run deploy "$B" "$fingerprint"
  expect code "$code" 1
  expect steps "$(steps)" "b pull,b run,b up,a up"
  expect_output "The site is down"
}

refuses_when_the_server_is_out_of_date() {
  new_server "$A"
  run deploy "$B" "$wrong_fingerprint"
  expect code "$code" 3
  expect calls "$(cat "$CALLS")" ""
  expect_output "Copy deploy/compose.yaml and deploy/deploy.sh"
  new_server "$A"
  rm "$dir/.env"
  run deploy "$B" "$fingerprint"
  expect "code without .env" "$code" 3
  expect "calls without .env" "$(cat "$CALLS")" ""
}

refuses_malformed_commands() {
  new_server "$A"
  local command
  for command in "deploy abc $fingerprint" "deploy $B" "deploy $B $fingerprint; id" "deploy \$(id) $fingerprint" "deploy $B $fingerprint extra" ""; do
    # shellcheck disable=SC2086 # the words must arrive apart, as from a terminal
    run $command
    expect "code of '$command'" "$code" 2
    export SSH_ORIGINAL_COMMAND=$command
    run
    expect "code of '$command' over SSH" "$code" 2
    unset SSH_ORIGINAL_COMMAND
  done
  expect calls "$(cat "$CALLS")" ""
}

accepts_only_deploy_over_ssh() {
  new_server "$A" "$B"
  local command
  for command in rollback "rollback $A" bash "cat .env"; do
    export SSH_ORIGINAL_COMMAND=$command
    run
    expect "code of '$command'" "$code" 2
  done
  expect calls "$(cat "$CALLS")" ""
  export SSH_ORIGINAL_COMMAND="deploy $C $fingerprint"
  run
  expect "code of deploy" "$code" 0
  expect releases "$(releases)" a,b,c
}

keeps_three_versions() {
  new_server "$A" "$B" "$C"
  export FAIL_ON='image rm'
  run deploy "$D" "$fingerprint"
  expect code "$code" 0
  expect releases "$(releases)" b,c,d
  expect "removed images" "$(sed -n 's/^.* image rm //p' "$CALLS" | paste -sd' ')" \
    "ghcr.io/psilva1982/zenite-api:$A ghcr.io/psilva1982/zenite-web:$A"
}

deploys_the_same_version_again() {
  new_server "$A" "$B"
  run deploy "$B" "$fingerprint"
  expect code "$code" 0
  expect releases "$(releases)" a,b
  export FAIL_ON='^b .* up '
  run deploy "$B" "$fingerprint"
  expect "code when it fails" "$code" 1
  expect "last step" "$(steps | grep -oE '[^,]+$')" "a up"
}

goes_back_by_hand() {
  new_server "$A" "$B" "$C"
  run rollback
  expect code "$code" 0
  expect steps "$(steps)" "b up"
  expect releases "$(releases)" a,c,b
  run rollback "$A"
  expect "code with a commit" "$code" 0
  expect "releases with a commit" "$(releases)" c,b,a
  expect "steps with a commit" "$(steps)" "b up,a up"
  new_server "$A"
  run rollback
  expect "code without a previous version" "$code" 1
  expect "calls without a previous version" "$(cat "$CALLS")" ""
}

runs_one_at_a_time() {
  new_server "$A"
  exec 8>"$dir/lock"
  flock 8
  run deploy "$B" "$fingerprint"
  exec 8>&-
  expect code "$code" 1
  expect calls "$(cat "$CALLS")" ""
  expect_output "Another deploy"
}

keeps_the_output_of_docker_to_the_server() {
  new_server
  run deploy "$A" "$fingerprint"
  [[ $output != *docker-noise* ]] || problems+="    shows the output of docker, which becomes public"$'\n'
  grep -q docker-noise "$dir/deploy.log" || problems+="    deploy.log does not have the output of docker"$'\n'
}

finishes_when_the_connection_drops() {
  new_server "$A"
  export FAIL_ON='^b .* up '
  PATH="$root/bin:$PATH" "$dir/deploy.sh" deploy "$B" "$fingerprint" 2>&1 | head -c 0
  expect steps "$(steps)" "b pull,b run,b up,a up"
  expect releases "$(releases)" a
}

check deploys_in_order
check stops_when_the_images_do_not_come
check leaves_the_site_alone_when_the_migration_fails
check goes_back_when_the_new_version_is_not_healthy
check stops_the_first_version_when_it_is_not_healthy
check says_when_going_back_also_fails
check refuses_when_the_server_is_out_of_date
check refuses_malformed_commands
check accepts_only_deploy_over_ssh
check keeps_three_versions
check deploys_the_same_version_again
check goes_back_by_hand
check runs_one_at_a_time
check keeps_the_output_of_docker_to_the_server
check finishes_when_the_connection_drops

echo "$passed passed, $failed failed"
[ "$failed" -eq 0 ]
