#!/usr/bin/env bash
# Wait until a URL answers with the expected HTTP status.
# Usage: expect_status.sh <url> <status>
set -euo pipefail

url="${1:?url}"
expected="${2:?status}"
status="none"

for ((attempt = 1; attempt <= ${POLL_LIMIT:-12}; attempt++)); do
  status="$(curl -s -o /dev/null -w '%{http_code}' --max-time 10 "$url" || true)"
  if [ "$status" = "$expected" ]; then
    echo "$url answers $status"
    exit 0
  fi
  sleep "${POLL_SECONDS:-10}"
done

echo "$url answers $status, expected $expected" >&2
exit 1
