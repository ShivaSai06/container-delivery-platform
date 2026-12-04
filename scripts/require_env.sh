#!/usr/bin/env bash
# Fail with a readable message when required configuration is missing.
# Usage: require_env.sh NAME [NAME...]
set -euo pipefail

missing=()
for name in "$@"; do
  [ -n "${!name:-}" ] || missing+=("$name")
done

if [ "${#missing[@]}" -gt 0 ]; then
  echo "::error::Missing configuration: ${missing[*]}. See docs/deployment.md."
  exit 1
fi
