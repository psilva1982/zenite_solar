#!/usr/bin/env bash
# Fails when the committed generated code differs from its sources. Must be called from apps/api.
set -euo pipefail

tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT

target=internal/adapter/httpapi/gen/api.gen.go
go tool -modfile=tools/go.mod oapi-codegen -config oapi-codegen.yaml -o "$tmp/api.gen.go" \
  ../../packages/api-contract/openapi.yaml
if ! diff -q "$target" "$tmp/api.gen.go" >/dev/null; then
  echo "$target is outdated. Run: pnpm generate" >&2
  exit 1
fi

if ! go tool -modfile=tools/go.mod sqlc diff >/dev/null; then
  echo "internal/adapter/postgres/gen is outdated. Run: pnpm generate" >&2
  exit 1
fi
