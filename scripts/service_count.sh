#!/usr/bin/env bash
# Start (1) or stop (0) the service. A stopped service has no Fargate charge.
# Usage: CLUSTER=... SERVICE=... service_count.sh 0|1
set -euo pipefail

count="${1:-}"
case "$count" in
  0 | 1) ;;
  *) echo "Usage: service_count.sh 0|1" >&2; exit 1 ;;
esac
: "${CLUSTER:?}" "${SERVICE:?}"

aws ecs update-service --cluster "$CLUSTER" --service "$SERVICE" \
  --desired-count "$count" --query 'service.status' --output text > /dev/null

"$(dirname "$0")/wait_rollout.sh" "" "$count"
