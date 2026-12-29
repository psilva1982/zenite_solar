#!/usr/bin/env bash
# Fails when the committed generated code differs from the contract. Must be called from packages/api-client.
set -euo pipefail

mkdir -p node_modules/.cache
tmp=$(mktemp -d node_modules/.cache/orval-XXXXXX)
trap 'rm -rf "$tmp"' EXIT

mkdir "$tmp/src"
cp src/http-client.ts "$tmp/src/"
if ! log=$(ORVAL_ROOT="./$tmp" pnpm exec orval --config orval.config.mjs 2>&1); then
  echo "$log" >&2
  exit 1
fi

if ! diff -qr src/generated "$tmp/src/generated" >&2; then
  echo "src/generated is outdated. Run: pnpm generate" >&2
  exit 1
fi
