#!/usr/bin/env bash
# Runs every static check of the API. Must be called from apps/api.
set -euo pipefail

unformatted=$(gofmt -l .)
if [ -n "$unformatted" ]; then
  echo "gofmt needed:" >&2
  echo "$unformatted" >&2
  exit 1
fi

./scripts/check-generated.sh
go vet ./...
go run github.com/golangci/golangci-lint/v2/cmd/golangci-lint@v2.16.0 run ./...
